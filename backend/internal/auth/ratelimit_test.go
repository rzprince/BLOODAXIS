package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestRateLimiterAllowsUpToLimit(t *testing.T) {
	l := NewRateLimiter(5, time.Minute)
	for i := 0; i < 5; i++ {
		if !l.Allow("192.0.2.1") {
			t.Fatalf("request %d should be allowed", i+1)
		}
	}
	if l.Allow("192.0.2.1") {
		t.Fatal("6th request within the window should be denied")
	}
}

func TestRateLimiterIsPerKey(t *testing.T) {
	l := NewRateLimiter(2, time.Minute)
	if !l.Allow("192.0.2.1") || !l.Allow("192.0.2.1") {
		t.Fatal("first two requests should be allowed")
	}
	if l.Allow("192.0.2.1") {
		t.Fatal("third request from the same IP should be denied")
	}
	if !l.Allow("192.0.2.2") {
		t.Fatal("a different IP should have its own budget")
	}
}

func TestRateLimiterWindowResets(t *testing.T) {
	l := NewRateLimiter(1, 50*time.Millisecond)
	if !l.Allow("192.0.2.1") {
		t.Fatal("first request should be allowed")
	}
	if l.Allow("192.0.2.1") {
		t.Fatal("second request inside the window should be denied")
	}
	time.Sleep(60 * time.Millisecond)
	if !l.Allow("192.0.2.1") {
		t.Fatal("request after the window should be allowed again")
	}
}

func TestRateLimiterMiddlewareReturns429(t *testing.T) {
	l := NewRateLimiter(1, time.Minute)
	ok := l.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	req.RemoteAddr = "192.0.2.9:1234"
	rec := httptest.NewRecorder()
	ok.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("first request: got %d, want 200", rec.Code)
	}

	rec2 := httptest.NewRecorder()
	ok.ServeHTTP(rec2, req)
	if rec2.Code != http.StatusTooManyRequests {
		t.Fatalf("second request: got %d, want 429", rec2.Code)
	}
	if rec2.Header().Get("Retry-After") == "" {
		t.Fatal("429 response should carry a Retry-After header")
	}
}

func TestClientIPPrefersForwardedFor(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = "10.0.0.1:1234"
	if got := ClientIP(req); got != "10.0.0.1" {
		t.Fatalf("ClientIP = %q, want 10.0.0.1", got)
	}
	req.Header.Set("X-Forwarded-For", "203.0.113.5, 10.0.0.2")
	if got := ClientIP(req); got != "203.0.113.5" {
		t.Fatalf("ClientIP with XFF = %q, want 203.0.113.5", got)
	}
}
