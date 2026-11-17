import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="card narrow center">
      <h1>Página no encontrada</h1>
      <p className="muted">La dirección no existe.</p>
      <Link to="/" className="btn btn-primary">Ir a la cartelera</Link>
    </div>
  );
}
