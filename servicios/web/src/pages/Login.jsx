import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../auth/AuthContext.jsx';
import { USE_MOCKS } from '../api/client.js';
import { ErrorBox } from '../components/ui.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(form.email, form.password);
      navigate(location.state?.from || homeFor(u.role), { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <form className="card narrow" onSubmit={onSubmit}>
      <h1>Iniciar sesión</h1>
      <label className="field">
        Correo
        <input type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
      </label>
      <label className="field">
        Contraseña
        <input type="password" autoComplete="current-password" required value={form.password} onChange={set('password')} />
      </label>
      <ErrorBox error={error} />
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Entrando…' : 'Entrar'}
      </button>
      <p className="muted center">¿No tienes cuenta? <Link to="/registro">Regístrate</Link></p>

      {USE_MOCKS && (
        <div className="alert alert-info">
          <strong>Cuentas de prueba</strong> (contraseña <code>demo1234</code>):
          <ul className="demo-accounts">
            {['cliente', 'organizador', 'portero'].map((r) => (
              <li key={r}>
                <button type="button" className="link-button" onClick={() => setForm({ email: `${r}@demo.com`, password: 'demo1234' })}>
                  {r}@demo.com
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
