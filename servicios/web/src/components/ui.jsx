// Piezas pequeñas de interfaz reutilizadas en todas las pantallas.
import { EVENT_STATUS, ORDER_STATUS, TICKET_STATUS } from '../utils/format.js';

export function Loading({ text = 'Cargando…' }) {
  return <p className="muted loading">{text}</p>;
}

/** Muestra un ApiError: usa su `message` (texto en español que define cada contrato). */
export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="alert alert-error" role="alert">
      <span>{error.message || 'Ocurrió un error'}</span>
      {onRetry && <button type="button" className="link-button" onClick={onRetry}>Reintentar</button>}
    </div>
  );
}

const LABELS = { order: ORDER_STATUS, event: EVENT_STATUS, ticket: TICKET_STATUS };

export function StatusBadge({ kind, status }) {
  return <span className={`badge badge-${status}`}>{LABELS[kind]?.[status] || status}</span>;
}

export function EmptyState({ title, children }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}
