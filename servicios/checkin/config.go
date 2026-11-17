package main

import (
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	Port           string
	LogLevel       string
	DatabaseURL    string
	JWTSecret      string
	InternalAPIKey string
	TicketsURL     string
	TicketsTimeout time.Duration
}

func mustEnv(name string) string {
	v := os.Getenv(name)
	if v == "" {
		fmt.Fprintf(os.Stderr, "Falta la variable de entorno %s\n", name)
		os.Exit(1)
	}
	return v
}

func envOr(name, def string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return def
}

func loadConfig() Config {
	dbURL := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(mustEnv("DB_USER"), mustEnv("DB_PASSWORD")),
		Host:     mustEnv("DB_HOST") + ":" + envOr("DB_PORT", "5432"),
		Path:     "/" + mustEnv("DB_NAME"),
		RawQuery: "sslmode=disable&connect_timeout=3",
	}
	secret := mustEnv("JWT_SECRET")
	if len(secret) < 32 {
		fmt.Fprintln(os.Stderr, "JWT_SECRET debe tener al menos 32 caracteres")
		os.Exit(1)
	}
	ms, err := strconv.Atoi(envOr("TICKETS_TIMEOUT_MS", "3000"))
	if err != nil {
		fmt.Fprintln(os.Stderr, "TICKETS_TIMEOUT_MS debe ser un número")
		os.Exit(1)
	}
	return Config{
		Port:           envOr("PORT", "3007"),
		LogLevel:       envOr("LOG_LEVEL", "info"),
		DatabaseURL:    dbURL.String(),
		JWTSecret:      secret,
		InternalAPIKey: mustEnv("INTERNAL_API_KEY"),
		TicketsURL:     strings.TrimRight(mustEnv("TICKETS_URL"), "/"),
		TicketsTimeout: time.Duration(ms) * time.Millisecond,
	}
}

func newLogger(service, level string) *slog.Logger {
	var l slog.Level
	switch strings.ToLower(level) {
	case "debug":
		l = slog.LevelDebug
	case "warn":
		l = slog.LevelWarn
	case "error":
		l = slog.LevelError
	default:
		l = slog.LevelInfo
	}
	return slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: l})).With("service", service)
}
