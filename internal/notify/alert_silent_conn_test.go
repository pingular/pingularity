package notify

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"github.com/pingular/pingularity/internal/stats"
)

// alertLog records every alert that reaches the test webhook, by the downtime_s
// it carries: each alert in a test is sent with its own value, so a lost alert
// and a duplicate are both plain to see. It records a POST whatever becomes of
// its reply, and checks on the way that it was a POST with a body that parses.
type alertLog struct {
	mu  sync.Mutex
	got []int
}

// record notes one request and returns how many the webhook has seen so far.
func (a *alertLog) record(t *testing.T, r *http.Request) int {
	t.Helper()
	if r.Method != http.MethodPost {
		t.Errorf("got %s, want POST", r.Method)
	}
	var body struct {
		DowntimeS int `json:"downtime_s"`
	}
	b, err := io.ReadAll(r.Body)
	if err != nil {
		t.Errorf("read alert: %v", err)
	} else if err := json.Unmarshal(b, &body); err != nil {
		t.Errorf("decode alert: %v", err)
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	a.got = append(a.got, body.DowntimeS)
	return len(a.got)
}

func (a *alertLog) list() []int {
	a.mu.Lock()
	defer a.mu.Unlock()
	return slices.Clone(a.got)
}

// alertOutcomes reports how many delivery attempts the notifier has counted as
// delivered and as failed since the last stats.ResetForTest. The counters are
// process-wide, so the tests that read them must not run in parallel.
func alertOutcomes() (ok, fail int64) {
	c := stats.Lifetime().Counters
	return c["notify.generic.ok"], c["notify.generic.fail"]
}

// alertNotifier builds a notifier the way the program does and keeps the client
// factory New installed: the tests wrap that factory, they do not replace it,
// so a New that handed every attempt the same client could not pass them. It
// checks that first - two clients from the factory must not share a transport,
// because the connection pool lives in the transport - and only then lets each
// client trust the test server's certificate.
func alertNotifier(t *testing.T, url string, fixture *http.Transport) *Notifier {
	t.Helper()
	n := New(func() string { return url }, slog.New(slog.DiscardHandler))
	build := n.newClient
	if build().Transport == build().Transport {
		t.Fatal("New gave two attempts the same transport")
	}
	n.newClient = func() *http.Client {
		client := build()
		tr := client.Transport.(*http.Transport)
		if tr.TLSClientConfig == nil {
			tr.TLSClientConfig = new(tls.Config)
		}
		tr.TLSClientConfig.RootCAs = fixture.TLSClientConfig.RootCAs
		return client
	}
	return n
}

// alertNetwork puts a notifier on httptest's in-memory network. Real TLS and
// HTTP run over it inside a synctest bubble, so the 10 s timeout and the 2 s
// and 5 s retry waits are the production ones on a virtual clock: they cost
// nothing, and nothing depends on how fast the machine is. Only the wire and
// the trusted roots are changed. The first connection dialed can be made to go
// silent (silentConn, in heartbeat_silent_conn_test.go) rather than closed,
// because a close is exactly the signal the real failure never sends. It counts
// the clients built and the connections dialed.
type alertNetwork struct {
	first   silentConn
	dials   atomic.Int32
	clients atomic.Int32
}

func (a *alertNetwork) notifier(t *testing.T, major int, handle http.HandlerFunc) *Notifier {
	t.Helper()
	srv := httptest.NewTestServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.ProtoMajor != major {
			t.Errorf("got %s, want HTTP/%d", r.Proto, major)
		}
		handle(w, r)
	}))
	srv.EnableHTTP2 = major == 2
	fixture := srv.Client().Transport.(*http.Transport)
	n := alertNotifier(t, "https://example.com/hook", fixture)
	build := n.newClient
	n.newClient = func() *http.Client {
		a.clients.Add(1)
		client := build()
		tr := client.Transport.(*http.Transport)
		tr.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
			// Borrow only the wire. Let the alert transport do the TLS
			// handshake and protocol negotiation.
			c, err := fixture.DialTLSContext(ctx, network, addr)
			if err != nil {
				return nil, err
			}
			wire := c.(*tls.Conn).NetConn()
			if a.dials.Add(1) == 1 {
				a.first.Conn = wire
				return &a.first, nil
			}
			return wire, nil
		}
		return client
	}
	return n
}

// An alert whose connection had died silently could be lost although the
// webhook was reachable all along - the same failure as the heartbeat's (issue
// #31). A request timeout resets only its own HTTP/2 stream, the dead
// connection stayed in the pool, and both retries of the alert could be handed
// it again and time out, while a new connection would have delivered at once.
// Pin that an attempt never goes out on a connection an earlier attempt left
// behind, and that a connection which has carried an attempt is closed once
// that request is over. Three cases: HTTP/2 after a good reply (the next alert
// must dial again and arrive at once), HTTP/2 with the first attempt's request
// lost in flight (that attempt must time out at 10 s and the retry 2 s later
// must dial again and deliver), and HTTP/1.1 after a good reply.
//
// The in-flight case also pins what turning keep-alives off is for. Its first
// request is held in the transport's writer until 11 s, so when the attempt
// times out at 10 s and Send sweeps for idle connections, the stream is still
// active and the sweep has to leave the connection alone. With keep-alives off
// the transport closes the connection once that stream is finished; with them
// on it would stay open, in a pool nothing uses, until the idle timeout.
func TestAlertDoesNotReuseASilentConnection(t *testing.T) {
	for _, tc := range []struct {
		name     string
		major    int
		inFlight bool
	}{
		{"HTTP2-after-reply", 2, false},
		{"HTTP2-in-flight", 2, true},
		{"HTTP1-after-reply", 1, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			stats.ResetForTest()
			synctest.Test(t, func(t *testing.T) {
				var alerts alertLog
				var wire alertNetwork
				n := wire.notifier(t, tc.major, func(w http.ResponseWriter, r *http.Request) {
					alerts.record(t, r)
					io.WriteString(w, "OK")
				})
				ctx := t.Context()
				var delayed atomic.Bool
				var wantTime time.Duration
				wantAlerts := []int{1, 2}
				wantOK, wantFail := int64(2), int64(0)
				if tc.inFlight {
					// Drop the POST. Hold the HTTP/2 writer after its local write
					// until 11 s so the idle sweep at 10 s misses the stream.
					ctx = httptrace.WithClientTrace(ctx, &httptrace.ClientTrace{
						GotConn: func(httptrace.GotConnInfo) { wire.first.silent.Store(true) },
						WroteRequest: func(info httptrace.WroteRequestInfo) {
							if !delayed.Swap(true) {
								if info.Err != nil {
									t.Errorf("write failed: %v", info.Err)
								}
								time.Sleep(11 * time.Second)
							}
						},
					})
					wantTime, wantAlerts = 12*time.Second, []int{2}
					wantOK, wantFail = 1, 1
				} else {
					n.Outage(ctx, true, 1)
					synctest.Wait()
					if !wire.first.closed.Load() {
						t.Error("first connection still open after a good reply")
					}
					wire.first.silent.Store(true)
					time.Sleep(30 * time.Second)
				}
				start := time.Now()
				n.Outage(ctx, true, 2)
				synctest.Wait()
				ok, fail := alertOutcomes()
				if took := time.Since(start); took != wantTime || ok != wantOK || fail != wantFail {
					t.Errorf("last alert took %v, total %d ok and %d failed, want %v, %d and %d",
						took, ok, fail, wantTime, wantOK, wantFail)
				}
				if got := alerts.list(); !slices.Equal(got, wantAlerts) || wire.dials.Load() != 2 {
					t.Errorf("webhook received %v over %d dials, want %v over 2", got, wire.dials.Load(), wantAlerts)
				}
				if tc.inFlight && !delayed.Load() {
					t.Error("first write was never held past the timeout")
				}
				if tc.inFlight && !wire.first.closed.Load() {
					t.Error("first connection still open after the timed-out stream finished")
				}
			})
		})
	}
}

// Turning keep-alives off closes a connection that has carried an attempt, but
// not one that never got to: a dial can become ready after the attempt that
// asked for it has timed out, and the unused HTTP/2 connection it becomes is
// still eligible for its FIRST request. Over a dead path the retry could be
// lost on it too. Pin that every attempt gets its own client: the first
// attempt's TLS handshake succeeds at 9 s and its result is held until 11 s,
// past the 10 s timeout and the cleanup done when that attempt returns; that
// connection then loses whatever is sent on it; and the retry at 12 s must
// build a second client, dial again and deliver.
//
// It counts dials rather than asking the transport whether a connection was
// reused, because a reuse flag says false for that never-used connection too.
// The connection goes silent only once the transport hands a connection to a
// request, so its HTTP/2 preface still gets through and the server does not
// close it for a missing one: with one shared client the retry would be lost
// on it for the full 10 s. The retries run on their real schedule on a virtual
// clock, so the late handshake lands exactly where it is put, however fast or
// slow the machine is.
func TestAlertGivesEachAttemptItsOwnClient(t *testing.T) {
	stats.ResetForTest()
	synctest.Test(t, func(t *testing.T) {
		var alerts alertLog
		var wire alertNetwork
		n := wire.notifier(t, 2, func(w http.ResponseWriter, r *http.Request) {
			alerts.record(t, r)
		})
		// TLS succeeds at 9 s. Hold its result until 11 s, past the timeout
		// and idle sweep at 10 s. Let the HTTP/2 preface through, but lose
		// any POST the retry at 12 s tries to send on that first connection.
		ctx := httptrace.WithClientTrace(t.Context(), &httptrace.ClientTrace{
			TLSHandshakeStart: func() {
				if wire.dials.Load() == 1 {
					time.Sleep(9 * time.Second)
				}
			},
			TLSHandshakeDone: func(state tls.ConnectionState, err error) {
				if err != nil || state.NegotiatedProtocol != "h2" {
					t.Errorf("wanted HTTP/2, got protocol %q, err %v", state.NegotiatedProtocol, err)
				}
				if wire.dials.Load() == 1 {
					time.Sleep(2 * time.Second)
				}
			},
			GotConn: func(httptrace.GotConnInfo) { wire.first.silent.Store(true) },
		})
		start := time.Now()
		n.Outage(ctx, true, 1)
		ok, fail := alertOutcomes()
		if took := time.Since(start); took != 12*time.Second || ok != 1 || fail != 1 {
			t.Errorf("alert took %v, %d ok and %d failed, want 12s, 1 and 1", took, ok, fail)
		}
		if got := alerts.list(); !slices.Equal(got, []int{1}) || wire.dials.Load() != 2 || wire.clients.Load() != 2 {
			t.Errorf("webhook received %v over %d dials with %d clients, want [1], 2 and 2",
				got, wire.dials.Load(), wire.clients.Load())
		}
	})
}

// A retry cannot tell a lost alert from a lost reply. Here the webhook takes
// the first POST in and never answers, and the connection goes silent. The
// attempt times out at 10 s and the retry 2 s later gets through on a new
// connection, so the webhook receives the same alert twice. That is the price
// of retrying a POST, and since the fix it is also paid when the connection
// has died: before, both retries could go down the dead connection and never
// arrive. Pin it, so that the note on outageRetries stays true and a change to
// the retry policy has to look at it.
func TestAlertRetryCanDeliverTwiceAfterALostReply(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		var alerts alertLog
		var wire alertNetwork
		release := make(chan struct{})
		defer close(release)
		n := wire.notifier(t, 2, func(w http.ResponseWriter, r *http.Request) {
			if alerts.record(t, r) == 1 {
				wire.first.silent.Store(true)
				<-release
			}
		})
		start := time.Now()
		n.Outage(t.Context(), true, 1)
		got := alerts.list()
		if took := time.Since(start); took != 12*time.Second || wire.dials.Load() != 2 || !slices.Equal(got, []int{1, 1}) {
			t.Fatalf("took %v, webhook received %v over %d dials, want 12s, [1 1] over 2", took, got, wire.dials.Load())
		}
	})
}

// The tests above swap the dialer for an in-memory wire, so on their own they
// cannot show that the client the notifier really ships behaves the same way.
// This one runs the client New's factory builds - the production dialer, ALPN
// choosing HTTP/2 - against a real TLS server on loopback sockets, with only
// the trusted roots changed so the test certificate verifies. Three alerts
// must arrive over HTTP/2 on three accepted connections, and an alert answered
// 500, 500, 200 must open a connection for each of its three attempts and
// carry the same alert each time: a connection per attempt, not one kept and
// reused. It also checks the settings the fix must not move, straight off the
// client: the 10 s timeout, no proxy from the environment (dialGuard has to vet
// the real destination), and keep-alives off.
//
// Real sockets because the production dialer and ALPN are the point here; the
// path is healthy and the retry waits are shortened, so there are no sleeps for
// a slow machine to miss.
func TestAlertOpensAConnectionPerAttempt(t *testing.T) {
	stats.ResetForTest()
	var alerts alertLog
	var accepted atomic.Int32
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.ProtoMajor != 2 {
			t.Errorf("got %s, want HTTP/2", r.Proto)
		}
		if i := alerts.record(t, r); i == 4 || i == 5 {
			w.WriteHeader(http.StatusInternalServerError)
		}
	}))
	srv.EnableHTTP2 = true
	srv.Config.ConnState = func(_ net.Conn, state http.ConnState) {
		if state == http.StateNew {
			accepted.Add(1)
		}
	}
	srv.StartTLS()
	defer srv.Close()

	n := alertNotifier(t, srv.URL, srv.Client().Transport.(*http.Transport))
	client := n.newClient()
	tr := client.Transport.(*http.Transport)
	if client.Timeout != 10*time.Second || tr.Proxy != nil || !tr.DisableKeepAlives {
		t.Errorf("alert client timeout=%v proxy=%t DisableKeepAlives=%t, want 10s, false, true",
			client.Timeout, tr.Proxy != nil, tr.DisableKeepAlives)
	}
	for i := 1; i <= 3; i++ {
		n.Outage(t.Context(), true, i)
		if got := alerts.list(); int(accepted.Load()) != i || len(got) != i {
			t.Fatalf("after %d alerts: %d connections, webhook received %v", i, accepted.Load(), got)
		}
	}

	old := outageRetries
	outageRetries = []time.Duration{time.Millisecond, time.Millisecond}
	defer func() { outageRetries = old }()
	n.Outage(t.Context(), true, 4)
	ok, fail := alertOutcomes()
	if accepted.Load() != 6 || ok != 4 || fail != 2 {
		t.Errorf("after the retried alert: %d connections, %d ok and %d failed, want 6, 4 and 2",
			accepted.Load(), ok, fail)
	}
	if got := alerts.list(); !slices.Equal(got, []int{1, 2, 3, 4, 4, 4}) {
		t.Fatalf("webhook received %v, want [1 2 3 4 4 4]", got)
	}
}
