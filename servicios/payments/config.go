package main

import (
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"strings"
)

type Config struct {
	Port           string
	LogLevel       string
	DatabaseURL    string
	InternalAPIKey string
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
	return Config{
		Port:           envOr("PORT", "3004"),
		LogLevel:       envOr("LOG_LEVEL", "info"),
		DatabaseURL:    dbURL.String(),
		InternalAPIKey: mustEnv("INTERNAL_API_KEY"),
	}
}

// Logs en consola: time=... level=INFO msg=... service=payments (acuerdos globales, sección 10).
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
