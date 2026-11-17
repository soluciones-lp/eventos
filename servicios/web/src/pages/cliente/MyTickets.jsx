import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ticketsApi } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import { EmptyState, ErrorBox, Loading, StatusBadge } from '../../components/ui.jsx';
import { formatDate } from '../../utils/format.js';

// El correo de confirmación enlaza aquí: {WEB_URL}/mis-entradas
export default function MyTickets() {
  const { data, loading, error, reload } = useAsync(() => ticketsApi.mine(), []);
  const [downloading, setDownloading] = useState(null);
  const [downloadError, setDownloadError] = useState(null);

  async function download(ticket) {
    setDownloading(ticket.ticketId);
    setDownloadError(null);
    try {
      await ticketsApi.download(ticket);
    } catch (err) {
      setDownloadError(err);
    } finally {
      setDownloading(null);
    }
  }

  return (
    <>
      <h1>Mis entradas</h1>
      <p className="muted">Muestra el código QR del PDF en la puerta. Cada entrada se puede usar una sola vez.</p>
      {loading && <Loading />}
      <ErrorBox error={error} onRetry={reload} />
      <ErrorBox error={downloadError} />
      {data?.items.length === 0 && (
        <EmptyState title="No tienes entradas todavía">
          <Link to="/" className="btn btn-primary">Ver cartelera</Link>
        </EmptyState>
      )}
      {data?.items.length > 0 && (
        <div className="grid">
          {data.items.map((t) => (
            <div key={t.ticketId} className="card ticket-card">
              <div className="card-header">
                <h2>{t.eventName}</h2>
                <StatusBadge kind="ticket" status={t.status} />
              </div>
              <p className="muted">{formatDate(t.eventDate)} · {t.venue}</p>
              <p>Sector: <strong>{t.sectorName}</strong></p>
              <code className="ticket-code">{t.code}</code>
              <button
                type="button" className="btn btn-primary btn-block"
                disabled={downloading === t.ticketId} onClick={() => download(t)}
              >
                {downloading === t.ticketId ? 'Descargando…' : 'Descargar PDF'}
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
