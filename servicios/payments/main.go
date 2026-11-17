package main

import (
	"context"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

// Cuerpo de POST /payments según ../../contratos/payments.md
type card struct {
	Number string `json:"number"`
	Holder string `json:"holder"`
	Expiry string `json:"expiry"`
	CVV    string `json:"cvv"`
}

type paymentRequest struct {
	OrderID  string  `json:"orderId"`
	Amount   float64 `json:"amount"` // en la BD se guarda como NUMERIC(10,2)
	Currency string  `json:"currency"`
	Card     card    `json:"card"`
}

type paymentResponse struct {
	PaymentID string    `json:"paymentId"`
	OrderID   string    `json:"orderId"`
	Status    string    `json:"status"` // "approved" | "rejected"
	Reason    *string   `json:"reason"` // nil | "CARD_DECLINED"
	Amount    float64   `json:"amount"`
	Currency  string    `json:"currency"`
	CardLast4 string    `json:"cardLast4"`
	CreatedAt time.Time `json:"createdAt"`
}

const (
	currency    = "BOB"
	maxAmount   = 99999999.99 // límite de NUMERIC(10,2)
	declinedEnd = "0000"      // regla fija del contrato: tarjeta terminada en 0000 → rechazada
)

var (
	uuidRe   = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
	digits16 = regexp.MustCompile(`^[0-9]{16}$`)
)

const selectPayment = `
	SELECT id::text, order_id::text, status, reason, amount::float8, currency, card_last4, created_at
	FROM payments WHERE order_id = $1`

func scanPayment(row pgx.Row) (paymentResponse, error) {
	var p paymentResponse
	err := row.Scan(&p.PaymentID, &p.OrderID, &p.Status, &p.Reason, &p.Amount, &p.Currency, &p.CardLast4, &p.CreatedAt)
	p.CreatedAt = p.CreatedAt.UTC()
	return p, err
}

// validate devuelve los campos inválidos y el número de tarjeta limpio (sin espacios ni guiones).
func validate(req *paymentRequest) (map[string]string, string) {
	fields := map[string]string{}
	if !uuidRe.MatchString(req.OrderID) {
		fields["orderId"] = "Debe ser un UUID"
	}
	if req.Amount <= 0 || req.Amount > maxAmount || math.IsNaN(req.Amount) {
		fields["amount"] = "Debe ser mayor a 0"
	}
	if req.Currency != "" && req.Currency != currency {
		fields["currency"] = "Solo se acepta BOB"
	}
	number := strings.NewReplacer(" ", "", "-", "").Replace(req.Card.Number)
	if !digits16.MatchString(number) {
		fields["card.number"] = "La tarjeta debe tener 16 dígitos"
	}
	return fields, number
}

func main() {
	_ = godotenv.Load() // lee .env si existe; en el servidor las variables vienen del entorno
	cfg := loadConfig()
	slog.SetDefault(newLogger("payments", cfg.LogLevel))

	// pgxpool se conecta de forma diferida: si la BD está caída el servicio arranca y /health da 503.
	pool, err := pgxpool.New(context.Background(), cfg.DatabaseURL)
	if err != nil {
		slog.Error("configuración de base de datos inválida", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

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

	// ---- Rutas del contrato (todas internas) ----

	mux.HandleFunc("POST /payments", requireInternal(cfg.InternalAPIKey, func(w http.ResponseWriter, r *http.Request) {
		rid := requestID(r.Context())
		r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
		var req paymentRequest
		if !decodeJSON(w, r, &req) {
			return
		}
		fields, number := validate(&req)
		// A partir de aquí el número completo y el CVV se descartan: nunca llegan a la BD ni a los logs.
		req.Card = card{}
		if len(fields) > 0 {
			writeJSON(w, http.StatusBadRequest, apiError{Error: "VALIDATION_ERROR", Message: "Datos de pago inválidos", Details: map[string]any{"fields": fields}})
			return
		}
		last4 := number[12:]
		amount := strconv.FormatFloat(math.Round(req.Amount*100)/100, 'f', 2, 64)

		status, reason := "approved", (*string)(nil)
		if last4 == declinedEnd {
			declined := "CARD_DECLINED"
			status, reason = "rejected", &declined
		}

		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()

		// Idempotencia (regla crítica 2): order_id es UNIQUE. Si la orden ya tenía un pago,
		// no se inserta nada y se devuelve la transacción original.
		tag, err := pool.Exec(ctx,
			`INSERT INTO payments (order_id, amount, currency, card_last4, status, reason)
			 VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (order_id) DO NOTHING`,
			req.OrderID, amount, currency, last4, status, reason)
		if err != nil {
			slog.Error("no se pudo registrar el pago", "requestId", rid, "orderId", req.OrderID, "error", err)
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Error interno")
			return
		}

		p, err := scanPayment(pool.QueryRow(ctx, selectPayment, req.OrderID))
		if err != nil {
			slog.Error("no se pudo leer el pago", "requestId", rid, "orderId", req.OrderID, "error", err)
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Error interno")
			return
		}

		if tag.RowsAffected() == 0 {
			slog.Info("pago repetido: se devuelve el original", "requestId", rid, "orderId", p.OrderID, "status", p.Status)
		} else {
			slog.Info("pago procesado", "requestId", rid, "orderId", p.OrderID, "status", p.Status,
				"amount", amount, "cardLast4", p.CardLast4)
		}
		writeJSON(w, http.StatusOK, p)
	}))

	// Opcional: consultar el pago de una orden.
	mux.HandleFunc("GET /payments/{orderId}", requireInternal(cfg.InternalAPIKey, func(w http.ResponseWriter, r *http.Request) {
		orderID := r.PathValue("orderId")
		if !uuidRe.MatchString(orderID) {
			writeError(w, http.StatusNotFound, "PAYMENT_NOT_FOUND", "No hay un pago para esa orden")
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		p, err := scanPayment(pool.QueryRow(ctx, selectPayment, orderID))
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "PAYMENT_NOT_FOUND", "No hay un pago para esa orden")
			return
		}
		if err != nil {
			slog.Error("no se pudo leer el pago", "requestId", requestID(r.Context()), "orderId", orderID, "error", err)
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Error interno")
			return
		}
		writeJSON(w, http.StatusOK, p)
	}))

	mux.HandleFunc("/", notFound)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           withRequestLog(mux),
		ReadHeaderTimeout: 5 * time.Second,
	}
	slog.Info("payments escuchando", "port", cfg.Port)
	if err := srv.ListenAndServe(); err != nil {
		slog.Error("el servidor se detuvo", "error", err)
		os.Exit(1)
	}
}
