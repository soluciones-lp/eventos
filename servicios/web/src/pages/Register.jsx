import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../auth/AuthContext.jsx';
import { ErrorBox } from '../components/ui.jsx';

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'cliente' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  async function onSubmit(e) {
    e.preventDefault();
    if (form.password.length < 8) return setError({ message: 'La contraseña debe tener al menos 8 caracteres.' });
    setBusy(true);
    setError(null);
    try {
      const u = await register({ ...form, name: form.name.trim(), email: form.email.trim() });
      navigate(homeFor(u.role), { replace: true });
    } catch (err) {
      setError(err); // EMAIL_TAKEN → "El correo ya está registrado"
      setBusy(false);
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <form className="card narrow" onSubmit={onSubmit}>
      <h1>Crear cuenta</h1>
      <label className="field">
        Nombre completo
        <input autoComplete="name" required value={form.name} onChange={set('name')} />
      </label>
      <label className="field">
        Correo
        <input type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
      </label>
      <label className="field">
        Contraseña <small className="muted">(mínimo 8 caracteres)</small>
        <input type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set('password')} />
      </label>
      {/* Pregunta abierta del contrato de auth: ¿cualquiera puede registrarse como organizador o portero? */}
      <label className="field">
        Tipo de cuenta
        <select value={form.role} onChange={set('role')}>
          <option value="cliente">Cliente: comprar entradas</option>
          <option value="organizador">Organizador: publicar eventos</option>
          <option value="portero">Portero: controlar el ingreso</option>
        </select>
      </label>
      <ErrorBox error={error} />
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Creando cuenta…' : 'Crear cuenta'}
      </button>
      <p className="muted center">¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link></p>
    </form>
  );
}
