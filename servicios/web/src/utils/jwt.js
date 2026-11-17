// Lee el payload del JWT SIN verificar la firma. La web solo lo usa para mostrar
// el nombre y decidir qué menú mostrar; la seguridad real la aplica cada servicio.
export function decodeJwt(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(part), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

// Devuelve { sub, name, email, role, exp } o null si el token no sirve o ya venció.
export function userFromToken(token) {
  if (!token) return null;
  const payload = decodeJwt(token);
  if (!payload?.sub || !payload?.role) return null;
  if (payload.exp && payload.exp * 1000 < Date.now()) return null;
  return payload;
}
