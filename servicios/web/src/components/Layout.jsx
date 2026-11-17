import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { REAL_SERVICES, USE_MOCKS } from '../api/client.js';
import { ROLE_LABEL } from '../utils/format.js';

const LINKS = {
  cliente: [
    { to: '/mis-compras', label: 'Mis compras' },
    { to: '/mis-entradas', label: 'Mis entradas' },
  ],
  organizador: [{ to: '/organizador', label: 'Mis eventos' }],
  portero: [{ to: '/porteria', label: 'Portería' }],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function resetDemo() {
    const { resetMock } = await import('../api/mock.js');
    resetMock();
    logout();
    navigate('/');
    window.location.reload();
  }

  return (
    <div className="app">
      {USE_MOCKS && (
        <div className="mock-banner">
          {REAL_SERVICES.length
            ? `Modo mixto: reales ${REAL_SERVICES.join(', ')}; el resto, simulado.`
            : 'Modo simulado: los datos son de prueba y no se llama a ningún servicio.'}
          <button type="button" className="link-button" onClick={resetDemo}>Reiniciar datos</button>
        </div>
      )}
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">Entradas<span>Ya</span></Link>
          <nav className="nav">
            <NavLink to="/" end>Cartelera</NavLink>
            {user && LINKS[user.role]?.map((l) => <NavLink key={l.to} to={l.to}>{l.label}</NavLink>)}
          </nav>
          <div className="session">
            {user ? (
              <>
                <span className="session-user">
                  {user.name} <small>{ROLE_LABEL[user.role]}</small>
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { logout(); navigate('/'); }}>
                  Salir
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm">Iniciar sesión</Link>
                <Link to="/registro" className="btn btn-primary btn-sm">Registrarse</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
      <footer className="footer">EntradasYa v1 · Proyecto del módulo Contenedores</footer>
    </div>
  );
}
