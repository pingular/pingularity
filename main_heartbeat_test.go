package main

import (
	"context"
	"crypto/tls"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"github.com/pingular/pingularity/internal/notify"
	"github.com/pingular/pingularity/internal/settings"
	"github.com/pingular/pingularity/internal/store"
)

// runHeartbeat used to build one client and keep it for every ping, so the
// connections one ping left behind could carry the next (issue #31). Turning
// keep-alives off closes a connection that has carried a ping, but not one that
// never got to: a dial can finish its TLS handshake after the ping that asked
// for it has timed out, and the unused HTTP/2 connection it becomes is still
// eligible for its FIRST request - over a dead path, the next ping would time
// out on it too. Pin that every tick gets its own client: the first tick's dial
// is held past the 10 s timeout and past any cleanup done when that ping
// returns, and the second tick must build a second client, dial again and
// check in.
//
// It counts dials rather than asking the transport whether a connection was
// reused, because a reuse flag says false for that never-used connection too.
// The loop runs with its real one-minute ticker in a synctest bubble over
// httptest's in-memory network, so two minutes and a 10 s timeout are virtual
// and the late handshake lands exactly where it is put, however fast or slow the
// machine is.
func TestRunHeartbeatGivesEachPingItsOwnClient(t *testing.T) {
	st, err := store.Open(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	set, err := settings.New(t.Context(), st, settings.Values{Monitoring: true, HeartbeatURL: "https://example.com/ping"})
	if err != nil {
		t.Fatal(err)
	}

	synctest.Test(t, func(t *testing.T) {
		var clients, dials, hits atomic.Int32
		srv := httptest.NewTestServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.ProtoMajor != 2 {
				t.Errorf("got %s, want HTTP/2", r.Proto)
			}
			hits.Add(1)
		}))
		srv.EnableHTTP2 = true
		fixture := srv.Client().Transport.(*http.Transport)
		fixture.TLSClientConfig.NextProtos = []string{"h2"}
		newClient := func() *http.Client {
			clients.Add(1)
			c := notify.NewHeartbeatClient()
			c.Transport.(*http.Transport).DialTLSContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
				if dials.Add(1) == 1 {
					time.Sleep(9 * time.Second)
				}
				return fixture.DialTLSContext(ctx, network, addr)
			}
			return c
		}

		ctx, cancel := context.WithCancel(t.Context())
		defer cancel()
		// TLS completes at 9s. Hold the result until 11s, past the 10s
		// timeout and any cleanup done when the first ping returns.
		ctx = httptrace.WithClientTrace(ctx, &httptrace.ClientTrace{
			TLSHandshakeDone: func(state tls.ConnectionState, err error) {
				if err != nil || state.NegotiatedProtocol != "h2" {
					t.Errorf("wanted a successful HTTP/2 handshake, got protocol %q, err %v", state.NegotiatedProtocol, err)
				}
				if dials.Load() == 1 {
					time.Sleep(2 * time.Second)
				}
			},
		})
		p := &program{log: slog.New(slog.DiscardHandler)}
		go p.runHeartbeat(ctx, set, newClient)
		synctest.Wait()
		synctest.Sleep(time.Minute + 11*time.Second)
		if dials.Load() != 1 || hits.Load() != 0 {
			t.Fatalf("first tick: got %d dials and %d check-ins, want one late dial and no check-in", dials.Load(), hits.Load())
		}
		synctest.Sleep(time.Minute - 11*time.Second)
		if clients.Load() != 2 || dials.Load() != 2 || hits.Load() != 1 {
			t.Fatalf("got %d clients, %d dials and %d check-ins, want 2, 2 and 1", clients.Load(), dials.Load(), hits.Load())
		}
	})
}
