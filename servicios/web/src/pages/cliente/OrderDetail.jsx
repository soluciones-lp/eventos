import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ordersApi, ticketsApi } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import { ErrorBox, Loading, StatusBadge } from '../../components/ui.jsx';
import { formatDate, formatMoney } from '../../utils/format.js';

export default function OrderDetail() {
  const { orderId } = useParams();
  const location = useLocation();
  const { data: order, loading, error, reload } = useAsync(() => ordersApi.get(orderId), [orderId]);
  const [downloadError, setDownloadError] = useState(null);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  async function download(ticket) {
    setDownloadError(null);
    try {
      await ticketsApi.download(ticket);
    } catch (err) {
      setDownloadError(err);
    }
  }

  return (
    <div className="narrow-wide">
      {location.state?.justBought && order.status === 'paid' && (
        <div className="alert alert-success">
          <strong>¡Compra realizada!</strong>{' '}
          {order.emailSent ? 'Te enviamos un correo con tus entradas.' : 'Puedes descargar tus entradas aquí mismo.'}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h1>{order.eventName}</h1>
          <StatusBadge kind="order" status={order.status} />
        </div>
        <dl className="details">
          <dt>Fecha del evento</dt><dd>{formatDate(order.eventDate)}</dd>
          <dt>Lugar</dt><dd>{order.venue}</dd>
          <dt>Sector</dt><dd>{order.sectorName}</dd>
          <dt>Cantidad</dt><dd>{order.quantity} × {formatMoney(order.unitPrice)}</dd>
          <dt>Total</dt><dd><strong>{formatMoney(order.total)}</strong></dd>
          <dt>Tarjeta</dt><dd>•••• {order.cardLast4}</dd>
          <dt>Compra</dt><dd>{formatDate(order.createdAt)}</dd>
        </dl>

        {order.status === 'paid' && !order.emailSent && (
          <p className="alert alert-info">No pudimos enviar el correo de confirmación, pero tu compra es válida.</p>
        )}

        {order.status === 'paid' && (
          <>
            <h2>Entradas</h2>
            {order.tickets.length === 0 ? (
              // Contrato de orders: si tickets falló, la orden sigue pagada; al recargar se reintenta.
              <p className="alert alert-info">
                Tus entradas se están generando.{' '}
                <button type="button" className="link-button" onClick={reload}>Actualizar</button>
              </p>
            ) : (
              <ul className="ticket-list">
                {order.tickets.map((t) => (
                  <li key={t.ticketId}>
                    <code className="ticket-code">{t.code}</code>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => download(t)}>Descargar</button>
                  </li>
                ))}
              </ul>
            )}
            <ErrorBox error={downloadError} />
          </>
        )}
      </div>
      <p><Link to="/mis-compras">← Volver a mis compras</Link></p>
    </div>
  );
}
