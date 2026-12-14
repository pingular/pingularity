package notify

import (
	"context"
	"crypto/tls"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"
)

// silentConn is a connection whose path can die without a word: once silent is
// set, writes still "succeed" locally but nothing reaches the peer, so with no
// request to answer the server stays open and the client's reads just block -
// no FIN, no RST, no GOAWAY. It records Close so a test can see that the
// heartbeat let go of the connection rather than leaving it in the pool.
type silentConn struct {
	net.Conn
	silent atomic.Bool
	closed atomic.Bool
}

func (c *silentConn) Write(p []byte) (int, error) {
	if c.silent.Load() {
		return len(p), nil
	}
	return c.Conn.Write(p)
}

func (c *silentConn) Close() error {
	err := c.Conn.Close()
	c.closed.Store(true)
	return err
}

// A heartbeat connection whose path died silently could go on being reused for
// ping after ping (issue #31): a request timeout resets only its own HTTP/2
// stream, the dead connection stayed in the pool, and each ping a minute later
// was handed it again and timed out - sixteen missed pings in a row in the
// report, and a false "down" from the watchdog. Pin that a connection which has
// carried a ping is closed once that ping is done and never carries the next
// one, even when the caller keeps the same client: the next ping must dial again
// and check in. Three cases: HTTP/2 after a good reply, HTTP/2 with the first
// request lost in flight (that ping must time out at 10 s and the next one must
// still get through), and HTTP/1.1 after a good reply.
//
// The connection goes silent rather than closing, because a close is exactly
// the signal the real failure never sends. Real TLS and HTTP run over httptest's
// in-memory network inside a synctest bubble, so the minute between pings and
// the 10 s timeout are virtual: they cost nothing, and nothing depends on how
// fast the machine is.
func TestHeartbeatDoesNotReuseASilentConnection(t *testing.T) {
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
			synctest.Test(t, func(t *testing.T) {
				var hits, dials atomic.Int32
				srv := httptest.NewTestServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					if r.ProtoMajor != tc.major {
						t.Errorf("got %s, want HTTP/%d", r.Proto, tc.major)
					}
					hits.Add(1)
					io.WriteString(w, "OK")
				}))
				srv.EnableHTTP2 = tc.major == 2
				fixture := srv.Client().Transport.(*http.Transport)

				client := NewHeartbeatClient()
				defer client.CloseIdleConnections()
				tr := client.Transport.(*http.Transport)
				tr.TLSClientConfig = &tls.Config{RootCAs: fixture.TLSClientConfig.RootCAs}
				first := new(silentConn)
				tr.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
					// Borrow only the wire to the TLS listener. Let the heartbeat
					// transport do the handshake and protocol negotiation.
					c, err := fixture.DialTLSContext(ctx, network, addr)
					if err != nil {
						return nil, err
					}
					wire := c.(*tls.Conn).NetConn()
					if dials.Add(1) == 1 {
						first.Conn = wire
						return first, nil
					}
					return wire, nil
				}

				const url = "https://example.com/ping"
				log := slog.New(slog.DiscardHandler)
				ctx := t.Context()
				if tc.inFlight {
					// Lose the very first GET after TLS, before its bytes arrive.
					ctx = httptrace.WithClientTrace(ctx, &httptrace.ClientTrace{
						GotConn: func(httptrace.GotConnInfo) { first.silent.Store(true) },
					})
				}
				start := time.Now()
				err := Heartbeat(ctx, client, url, log)
				wantHits := int32(2)
				if tc.inFlight {
					wantHits = 1
					if !errors.Is(err, context.DeadlineExceeded) || time.Since(start) != 10*time.Second {
						t.Fatalf("first ping took %v, err %v, want a 10s timeout", time.Since(start), err)
					}
				} else if err != nil {
					t.Fatalf("first ping: %v", err)
				}
				synctest.Wait()
				if !first.closed.Load() {
					t.Error("first connection still open after stream cleanup")
				}
				first.silent.Store(true)
				time.Sleep(time.Until(start.Add(time.Minute)))
				if err := Heartbeat(t.Context(), client, url, log); err != nil {
					t.Fatalf("next ping: %v (dials=%d, check-ins=%d)", err, dials.Load(), hits.Load())
				}
				if dials.Load() != 2 || hits.Load() != wantHits {
					t.Fatalf("got %d dials, %d check-ins, want 2 and %d", dials.Load(), hits.Load(), wantHits)
				}
			})
		})
	}
}

// The test above swaps the dialer for an in-memory wire, so on its own it cannot
// show that the client the heartbeat really ships behaves the same way. This one
// runs NewHeartbeatClient as built - the guarded dialer, ALPN choosing HTTP/2 -
// against a real TLS server on loopback sockets, with only the trusted roots
// changed so the test certificate verifies. Three pings must arrive over HTTP/2
// on three accepted connections: one connection per ping (issue #31), not one
// kept and reused. It also pins what the fix must not move: the 10 s timeout, no
// proxy from the environment (dialGuard has to vet the real destination), and
// keep-alives off.
//
// Real sockets because the production dialer and ALPN are the point here; the
// path is healthy, so there are no sleeps and no shortened timeout for a slow
// machine to miss.
func TestHeartbeatOpensAConnectionPerPing(t *testing.T) {
	var accepted, hits atomic.Int32
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.ProtoMajor != 2 {
			t.Errorf("got %s, want HTTP/2", r.Proto)
		}
		hits.Add(1)
	}))
	srv.EnableHTTP2 = true
	srv.Config.ConnState = func(_ net.Conn, state http.ConnState) {
		if state == http.StateNew {
			accepted.Add(1)
		}
	}
	srv.StartTLS()
	defer srv.Close()

	client := NewHeartbeatClient()
	defer client.CloseIdleConnections()
	tr := client.Transport.(*http.Transport)
	if client.Timeout != 10*time.Second || tr.Proxy != nil || !tr.DisableKeepAlives {
		t.Errorf("heartbeat timeout=%v proxy=%t DisableKeepAlives=%t, want 10s, false, true",
			client.Timeout, tr.Proxy != nil, tr.DisableKeepAlives)
	}
	tr.TLSClientConfig = &tls.Config{RootCAs: srv.Client().Transport.(*http.Transport).TLSClientConfig.RootCAs}
	log := slog.New(slog.DiscardHandler)
	for i := int32(1); i <= 3; i++ {
		if err := Heartbeat(t.Context(), client, srv.URL, log); err != nil {
			t.Fatalf("ping %d: %v", i, err)
		}
		if accepted.Load() != i || hits.Load() != i {
			t.Fatalf("after %d pings: %d connections, %d check-ins", i, accepted.Load(), hits.Load())
		}
	}
}
