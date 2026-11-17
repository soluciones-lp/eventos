package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

// Cuerpo de POST /checkin/scan según ../../contratos/checkin.md
type scanRequest struct {
	Code    string `json:"code"`
	EventID string `json:"eventId"`
}

// Respuesta de GET {TICKETS_URL}/tickets/validate?code=... (contrato de tickets)
type ticketInfo struct {
	TicketID   string `json:"ticketId"`
	Code       string `json:"code"`
	EventID    string `json:"eventId"`
	SectorName string `json:"sectorName"`
	Status     string `json:"status"` // "valid" | "cancelled"
}

var (
	uuidRe = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
	// errTicketNotFound: tickets respondió 404 → el código no existe.
	errTicketNotFound = errors.New("ticket no encontrado")
)

// Motivos de rechazo del contrato y su mensaje para el portero.
var rejectMessage = map[string]string{
	"INVALID_CODE":     "Código inválido",
	"WRONG_EVENT":      "La entrada es de otro evento",
	"TICKET_CANCELLED": "Entrada anulada",
	"ALREADY_USED":     "Entrada ya utilizada",
}

// validateTicket pregunta a tickets por el código. Cualquier respuesta que no sea 200 o 404
// (timeout, 500, token interno incorrecto…) es un error: el portero NO debe dejar pasar.
func validateTicket(ctx context.Context, client *http.Client, cfg Config, code string) (*ticketInfo, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet,
		cfg.TicketsURL+"/tickets/validate?code="+url.QueryEscape(code), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("X-Internal-Token", cfg.InternalAPIKey)
	req.Header.Set("X-Request-Id", requestID(ctx))
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case http.StatusOK:
		var t ticketInfo
		if err := json.NewDecoder(res.Body).Decode(&t); err != nil {
			return nil, fmt.Errorf("respuesta inválida de tickets: %w", err)
		}
		return &t, nil
	case http.StatusNotFound:
		return nil, errTicketNotFound
	default:
		return nil, fmt.Errorf("tickets respondió %d", res.StatusCode)
	}
}

func rejected(w http.ResponseWriter, reason, code string, extra map[string]any) {
	body := map[string]any{"result": "rejected", "reason": reason, "message": rejectMessage[reason], "code": code}
	for k, v := range extra {
		body[k] = v
	}
	writeJSON(w, http.StatusOK, body)
}

func main() {
	_ = godotenv.Load()
	cfg := loadConfig()
	slog.SetDefault(newLogger("checkin", cfg.LogLevel))

	pool, err := pgxpool.New(context.Background(), cfg.DatabaseURL)
	if err != nil {
		slog.Error("configuración de base de datos inválida", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	// Cliente HTTP para llamar a tickets, siempre con timeout (contrato, regla 3).
	ticketsClient := &http.Client{Timeout: cfg.TicketsTimeout}

	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		if err := pool.Ping(ctx); err != nil {
			slog.Error("health: sin conexión a la base", "error", err)
			writeJSON(w, http.StatusServiceUnavailable, map[string]any{"status": "fail", "checks": map[string]string{"db": "fail"}})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"status": "ok", "checks": map[string]string{"db": "ok"}})
	})

	// ---- Rutas del contrato ----

	mux.HandleFunc("POST /checkin/scan", requireRole(cfg.JWTSecret, []string{"portero"},
		func(w http.ResponseWriter, r *http.Request, user *Claims) {
			rid := requestID(r.Context())
			r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
			var req scanRequest
			if !decodeJSON(w, r, &req) {
				return
			}
			// Se aceptan códigos escritos a mano con espacios o en minúsculas.
			code := strings.ToUpper(strings.TrimSpace(req.Code))
			fields := map[string]string{}
			if code == "" || len(code) > 40 {
				fields["code"] = "El código es obligatorio"
			}
			if !uuidRe.MatchString(req.EventID) {
				fields["eventId"] = "Elige un evento válido"
			}
			if len(fields) > 0 {
				writeJSON(w, http.StatusBadRequest, apiError{Error: "VALIDATION_ERROR", Message: "Datos inválidos", Details: map[string]any{"fields": fields}})
				return
			}
			log := slog.With("requestId", rid, "code", code, "eventId", req.EventID, "portero", user.Subject)

			// 1. Validar con tickets. Si no se pudo, NO se deja pasar a nadie.
			ticket, err := validateTicket(r.Context(), ticketsClient, cfg, code)
			if errors.Is(err, errTicketNotFound) {
				log.Info("escaneo rechazado", "reason", "INVALID_CODE")
				rejected(w, "INVALID_CODE", code, nil)
				return
			}
			if err != nil {
				log.Error("no se pudo validar con tickets", "error", err)
				writeError(w, http.StatusServiceUnavailable, "SERVICE_UNAVAILABLE",
					"No se pudo validar la entrada. No dejes pasar a nadie hasta que el sistema responda.")
				return
			}

			// 2. ¿Es de este evento? ¿Está vigente?
			if !strings.EqualFold(ticket.EventID, req.EventID) {
				log.Info("escaneo rechazado", "reason", "WRONG_EVENT")
				rejected(w, "WRONG_EVENT", code, nil)
				return
			}
			if ticket.Status != "valid" {
				log.Info("escaneo rechazado", "reason", "TICKET_CANCELLED")
				rejected(w, "TICKET_CANCELLED", code, nil)
				return
			}

			ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
			defer cancel()

			// 3. Regla crítica 1: se intenta el INSERT directamente. UNIQUE (ticket_id) garantiza que,
			// aunque dos porteros escaneen la misma entrada en el mismo instante, solo uno la registra.
			var checkedInAt time.Time
			err = pool.QueryRow(ctx,
				`INSERT INTO check_ins (ticket_id, code, event_id, gatekeeper_id) VALUES ($1, $2, $3, $4)
				 ON CONFLICT (ticket_id) DO NOTHING RETURNING checked_in_at`,
				ticket.TicketID, ticket.Code, ticket.EventID, user.Subject).Scan(&checkedInAt)
			if errors.Is(err, pgx.ErrNoRows) {
				// No se insertó nada: la entrada ya tenía un ingreso.
				var first time.Time
				if err := pool.QueryRow(ctx, "SELECT checked_in_at FROM check_ins WHERE ticket_id = $1", ticket.TicketID).Scan(&first); err != nil {
					log.Error("no se pudo leer el primer ingreso", "error", err)
					writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Error interno")
					return
				}
				log.Info("escaneo rechazado", "reason", "ALREADY_USED")
				rejected(w, "ALREADY_USED", code, map[string]any{"firstCheckInAt": first.UTC()})
				return
			}
			if err != nil {
				log.Error("no se pudo registrar el ingreso", "error", err)
				writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Error interno")
				return
			}

			log.Info("ingreso permitido", "ticketId", ticket.TicketID, "sector", ticket.SectorName)
			writeJSON(w, http.StatusOK, map[string]any{
				"result":      "allowed",
				"message":     "Ingreso permitido",
				"code":        ticket.Code,
				"ticketId":    ticket.TicketID,
				"eventId":     ticket.EventID,
				"sectorName":  ticket.SectorName,
				"checkedInAt": checkedInAt.UTC(),
			})
		}))

	mux.HandleFunc("GET /checkin/events/{eventId}/stats", requireRole(cfg.JWTSecret, []string{"portero", "organizador"},
		func(w http.ResponseWriter, r *http.Request, user *Claims) {
			eventID := r.PathValue("eventId")
			if !uuidRe.MatchString(eventID) {
				writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "El evento no es válido")
				return
			}
			ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
			defer cancel()
			var count int
			var last *time.Time
			err := pool.QueryRow(ctx,
				"SELECT COUNT(*)::int, MAX(checked_in_at) FROM check_ins WHERE event_id = $1", eventID).Scan(&count, &last)
			if err != nil {
				slog.Error("no se pudieron leer las estadísticas", "requestId", requestID(r.Context()), "error", err)
				writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Error interno")
				return
			}
			if last != nil {
				utc := last.UTC()
				last = &utc
			}
			writeJSON(w, http.StatusOK, map[string]any{"eventId": strings.ToLower(eventID), "checkedIn": count, "lastCheckInAt": last})
		}))

	mux.HandleFunc("/", notFound)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           withRequestLog(mux),
		ReadHeaderTimeout: 5 * time.Second,
	}
	slog.Info("checkin escuchando", "port", cfg.Port, "ticketsUrl", cfg.TicketsURL)
	if err := srv.ListenAndServe(); err != nil {
		slog.Error("el servidor se detuvo", "error", err)
		os.Exit(1)
	}
}
