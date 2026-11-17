import { Link, useParams } from 'react-router-dom';
import { checkinApi, eventsApi, ordersApi } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import { ErrorBox, Loading } from '../../components/ui.jsx';
import { formatDate, formatMoney } from '../../utils/format.js';

// Combina datos de tres servicios. Se usa allSettled para que, si uno falla
// (por ejemplo, checkin apagado), el resto de la pantalla siga funcionando.
export default function EventSales() {
  const { eventId } = useParams();
  const { data, loading, reload } = useAsync(
    () => Promise.allSettled([eventsApi.get(eventId), ordersApi.sales(eventId), checkinApi.stats(eventId)]),
    [eventId],
  );

  if (loading) return <Loading />;
  const [eventRes, salesRes, statsRes] = data;
  const event = eventRes.status === 'fulfilled' ? eventRes.value : null;
  const sales = salesRes.status === 'fulfilled' ? salesRes.value : null;
  const stats = statsRes.status === 'fulfilled' ? statsRes.value : null;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{event?.name || 'Ventas del evento'}</h1>
          {event && <p className="muted">{formatDate(event.date)} · {event.venue}</p>}
        </div>
        <button type="button" className="btn btn-ghost" onClick={reload}>Actualizar</button>
      </div>

      {eventRes.status === 'rejected' && <ErrorBox error={eventRes.reason} />}

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Entradas vendidas</span>
          <span className="stat-value">{sales ? sales.ticketsSold : '—'}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Recaudado</span>
          <span className="stat-value">{sales ? formatMoney(sales.revenue) : '—'}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Personas que ingresaron</span>
          <span className="stat-value">{stats ? stats.checkedIn : '—'}</span>
          {stats?.lastCheckInAt && <span className="muted small">Último ingreso: {formatDate(stats.lastCheckInAt)}</span>}
        </div>
      </div>

      {salesRes.status === 'rejected' && <ErrorBox error={salesRes.reason} />}
      {statsRes.status === 'rejected' && <ErrorBox error={{ message: `Ingresos no disponibles: ${statsRes.reason.message}` }} />}

      {sales && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Sector</th>
                <th className="num">Vendidas</th>
                <th className="num">Recaudado</th>
              </tr>
            </thead>
            <tbody>
              {sales.bySector.map((s) => (
                <tr key={s.sectorId}>
                  <td>{s.sectorName}</td>
                  <td className="num">{s.ticketsSold}</td>
                  <td className="num">{formatMoney(s.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p><Link to="/organizador">← Volver a mis eventos</Link></p>
    </>
  );
}
