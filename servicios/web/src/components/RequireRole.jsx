import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { ROLE_LABEL } from '../utils/format.js';

// Protege una pantalla: sin sesión → /login (y vuelve aquí al entrar); rol distinto → aviso.
// Es solo comodidad visual: la seguridad real la aplica cada servicio validando el JWT.
export default function RequireRole({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="card narrow">
        <h1>Sin permiso</h1>
        <p>Esta sección es solo para: {roles.map((r) => ROLE_LABEL[r]).join(', ')}.</p>
        <Link to="/" className="btn btn-primary">Ir a la cartelera</Link>
      </div>
    );
  }
  return children;
}
