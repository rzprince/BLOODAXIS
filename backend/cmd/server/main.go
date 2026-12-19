package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/rzprince/bloodaxis/backend/internal/auth"
	"github.com/rzprince/bloodaxis/backend/internal/config"
	"github.com/rzprince/bloodaxis/backend/internal/db"
	"github.com/rzprince/bloodaxis/backend/internal/handlers"
)

func corsMiddleware(allowedOrigin string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin == allowedOrigin || origin == "http://localhost:3000" || origin == "http://127.0.0.1:3000" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
		} else {
			w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
		}
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// securityHeadersMiddleware sets the baseline security headers. HSTS is
// only sent off-localhost (it is meaningless — and harmful — on plain
// http://localhost during development).
func securityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", "frame-ancestors 'self'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		host := r.Host
		if !strings.HasPrefix(host, "localhost") && !strings.HasPrefix(host, "127.0.0.1") && !strings.HasPrefix(host, "[::1]") {
			w.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		}
		next.ServeHTTP(w, r)
	})
}

// bodyLimitMiddleware caps request bodies at 1 MiB.
func bodyLimitMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		next.ServeHTTP(w, r)
	})
}

type loggingResponseWriter struct {
	http.ResponseWriter
	status int
}

func (l *loggingResponseWriter) WriteHeader(code int) {
	l.status = code
	l.ResponseWriter.WriteHeader(code)
}

// loggingMiddleware logs method, path, status and duration per request.
func loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		lw := &loggingResponseWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(lw, r)
		log.Printf("%s %s %d %s", r.Method, r.URL.Path, lw.status, time.Since(start).Round(time.Millisecond))
	})
}

// startExpirySweeper expires stale open requests every 2 minutes, plus once
// immediately at boot.
func startExpirySweeper(ctx context.Context, api *handlers.API) {
	expireOnce := func() {
		n, err := api.ExpireStaleRequests(ctx)
		if err != nil {
			log.Printf("expiry sweeper error: %v", err)
			return
		}
		if n > 0 {
			log.Printf("expiry sweeper: %d stale blood request(s) marked expired", n)
		}
	}
	expireOnce()
	go func() {
		ticker := time.NewTicker(2 * time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				expireOnce()
			}
		}
	}()
}

func main() {
	cfg := config.Load()
	// Fail closed: never boot with a weak/placeholder JWT secret or a
	// default database password in production.
	if err := cfg.Validate(); err != nil {
		log.Fatalf("configuration error: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("database connection failed: %v", err)
	}
	defer pool.Close()

	// Apply embedded migrations and seed demo records only when enabled.
	if err := db.EnsureSchemaAndSeed(ctx, pool); err != nil {
		log.Fatalf("database bootstrap failed: %v", err)
	}

	api := &handlers.API{DB: pool, JWTSecret: cfg.JWTSecret}

	// Per-IP rate limits on the auth endpoints (brute-force protection).
	loginLimiter := auth.NewRateLimiter(5, time.Minute)
	registerLimiter := auth.NewRateLimiter(10, time.Minute)

	mux := http.NewServeMux()

	// Public Endpoints
	mux.HandleFunc("GET /health", api.Health)
	mux.Handle("POST /api/v1/auth/register", registerLimiter.Middleware(http.HandlerFunc(api.Register)))
	mux.Handle("POST /api/v1/auth/login", loginLimiter.Middleware(http.HandlerFunc(api.Login)))
	mux.HandleFunc("POST /api/v1/auth/refresh", api.Refresh)
	mux.HandleFunc("POST /api/v1/auth/logout", auth.RequireAuth(cfg.JWTSecret, api.Logout))
	mux.HandleFunc("GET /api/v1/locations", api.ListLocations)

	// Authenticated Identity & Donor Endpoints
	mux.HandleFunc("GET /api/v1/auth/me", auth.RequireAuth(cfg.JWTSecret, api.GetMe))
	mux.HandleFunc("PUT /api/v1/donors/me", auth.RequireRoles(cfg.JWTSecret, []string{"member", "organization_staff", "admin"}, api.UpsertMyDonorProfile))
	mux.HandleFunc("PATCH /api/v1/donors/me/location", auth.RequireRoles(cfg.JWTSecret, []string{"member", "organization_staff", "admin"}, api.UpdateMyLiveLocation))

	// Discovery, Live Map & Requests
	mux.HandleFunc("GET /api/v1/discovery/donors", auth.RequireAuth(cfg.JWTSecret, api.DiscoverDonors))
	mux.HandleFunc("GET /api/v1/discovery/facilities", auth.RequireAuth(cfg.JWTSecret, api.DiscoverFacilities))
	mux.HandleFunc("GET /api/v1/requests/{id}/matches", auth.RequireAuth(cfg.JWTSecret, api.ListRequestMatches))
	mux.HandleFunc("GET /api/v1/donors/me/history", auth.RequireRoles(cfg.JWTSecret, []string{"member"}, api.GetDonorHistory))
	mux.HandleFunc("POST /api/v1/requests", auth.RequireRoles(cfg.JWTSecret, []string{"member", "organization_staff", "admin"}, api.CreateBloodRequest))
	mux.HandleFunc("GET /api/v1/requests", auth.RequireAuth(cfg.JWTSecret, api.ListBloodRequests))
	mux.HandleFunc("PATCH /api/v1/requests/{id}/status", auth.RequireAuth(cfg.JWTSecret, api.UpdateBloodRequestStatus))
	mux.HandleFunc("DELETE /api/v1/requests/{id}", auth.RequireRoles(cfg.JWTSecret, []string{"admin"}, api.DeleteBloodRequest))
	mux.HandleFunc("POST /api/v1/requests/{id}/responses", auth.RequireRoles(cfg.JWTSecret, []string{"member", "organization_staff", "admin"}, api.RespondToRequest))
	mux.HandleFunc("PATCH /api/v1/responses/{id}/status", auth.RequireAuth(cfg.JWTSecret, api.UpdateResponseStatus))

	// Organizations, Facilities & Inventory
	mux.HandleFunc("GET /api/v1/organizations", auth.RequireAuth(cfg.JWTSecret, api.ListOrganizations))
	mux.HandleFunc("POST /api/v1/organizations", auth.RequireAuth(cfg.JWTSecret, api.CreateOrganization))
	mux.HandleFunc("PUT /api/v1/organizations/{id}", auth.RequireAuth(cfg.JWTSecret, api.UpdateOrganization))
	mux.HandleFunc("PATCH /api/v1/organizations/{id}", auth.RequireAuth(cfg.JWTSecret, api.UpdateOrganization))
	mux.HandleFunc("POST /api/v1/facilities", auth.RequireAuth(cfg.JWTSecret, api.CreateFacility))
	mux.HandleFunc("POST /api/v1/organizations/{id}/facilities", auth.RequireAuth(cfg.JWTSecret, api.CreateFacility))
	mux.HandleFunc("PUT /api/v1/facilities/{id}", auth.RequireAuth(cfg.JWTSecret, api.UpdateFacility))
	mux.HandleFunc("PATCH /api/v1/facilities/{id}", auth.RequireAuth(cfg.JWTSecret, api.UpdateFacility))
	mux.HandleFunc("PUT /api/v1/facilities/{id}/inventory", auth.RequireRoles(cfg.JWTSecret, []string{"member", "organization_staff", "admin"}, api.UpdateInventory))

	// In-App Notifications
	mux.HandleFunc("GET /api/v1/notifications", auth.RequireAuth(cfg.JWTSecret, api.ListNotifications))
	mux.HandleFunc("GET /api/v1/notifications/preferences", auth.RequireAuth(cfg.JWTSecret, api.GetNotificationPreferences))
	mux.HandleFunc("PUT /api/v1/notifications/preferences", auth.RequireAuth(cfg.JWTSecret, api.UpdateNotificationPreferences))
	mux.HandleFunc("PATCH /api/v1/notifications/{id}/read", auth.RequireAuth(cfg.JWTSecret, api.MarkNotificationRead))
	mux.HandleFunc("POST /api/v1/notifications/read-all", auth.RequireAuth(cfg.JWTSecret, api.MarkAllNotificationsRead))

	// System Administrator Endpoints
	mux.HandleFunc("GET /api/v1/admin/overview", auth.RequireRoles(cfg.JWTSecret, []string{"admin"}, api.AdminOverview))
	mux.HandleFunc("GET /api/v1/admin/stats", auth.RequireRoles(cfg.JWTSecret, []string{"admin"}, api.AdminStats))
	mux.HandleFunc("GET /api/v1/admin/audit-logs", auth.RequireRoles(cfg.JWTSecret, []string{"admin"}, api.ListAuditLogs))
	mux.HandleFunc("PATCH /api/v1/admin/organizations/{id}/verify", auth.RequireRoles(cfg.JWTSecret, []string{"admin"}, api.AdminVerifyOrganization))
	mux.HandleFunc("PATCH /api/v1/admin/users/{id}/status", auth.RequireRoles(cfg.JWTSecret, []string{"admin"}, api.AdminUpdateUserStatus))
	mux.HandleFunc("PATCH /api/v1/admin/requests/{id}/moderate", auth.RequireRoles(cfg.JWTSecret, []string{"admin"}, api.ModerateRequest))

	handler := loggingMiddleware(securityHeadersMiddleware(bodyLimitMiddleware(corsMiddleware(cfg.CORSOrigin, mux))))

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
	}

	// Background expiry sweeper (runs on its own lifecycle context).
	sweeperCtx, sweeperCancel := context.WithCancel(context.Background())
	defer sweeperCancel()
	startExpirySweeper(sweeperCtx, api)

	go func() {
		log.Printf("BLOODAXIS Go API listening on :%s (auto-bootstrapped bloodaxis_db)", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server error: %v", err)
		}
	}()

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
	<-sig
	sweeperCancel()
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	_ = srv.Shutdown(shutdownCtx)
}
