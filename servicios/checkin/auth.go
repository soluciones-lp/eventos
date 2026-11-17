package main

// Validación del JWT emitido por auth (acuerdos globales, sección 3).

import (
	"net/http"
	"slices"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

type Claims struct {
	Name                 string `json:"name"`
	Email                string `json:"email"`
	Role                 string `json:"role"` // "cliente" | "organizador" | "portero"
	jwt.RegisteredClaims        // Subject = id del usuario ("sub")
}

type authedHandler func(w http.ResponseWriter, r *http.Request, user *Claims)

// requireRole valida el token y el rol. Ejemplo: requireRole(secret, []string{"portero"}, handler)
func requireRole(secret string, roles []string, next authedHandler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || token == "" {
			writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Debes iniciar sesión")
			return
		}
		claims := &Claims{}
		_, err := jwt.ParseWithClaims(token, claims,
			func(*jwt.Token) (any, error) { return []byte(secret), nil },
			jwt.WithValidMethods([]string{"HS256"}),
		)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Sesión inválida o vencida")
			return
		}
		if len(roles) > 0 && !slices.Contains(roles, claims.Role) {
			writeError(w, http.StatusForbidden, "FORBIDDEN", "No tienes permiso para esta acción")
			return
		}
		next(w, r, claims)
	}
}
