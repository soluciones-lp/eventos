import { Link } from 'react-router-dom';
import { ordersApi } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import { EmptyState, ErrorBox, Loading, StatusBadge } from '../../components/ui.jsx';
import { formatDate, formatMoney } from '../../utils/format.js';

export default function MyOrders() {
  const { data, loading, error, reload } = useAsync(() => ordersApi.mine(), []);

  return (
    <>
      <h1>Mis compras</h1>
      {loading && <Loading />}
      <ErrorBox error={error} onRetry={reload} />
      {data?.items.length === 0 && (
        <EmptyState title="Todavía no compraste entradas">
          <Link to="/" className="btn btn-primary">Ver cartelera</Link>
        </EmptyState>
      )}
      {data?.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Evento</th>
                <th>Sector</th>
                <th className="num">Cant.</th>
                <th className="num">Total</th>
                <th>Estado</th>
                <th>Fecha de compra</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.orderId}>
                  <td>
                    <strong>{o.eventName}</strong>
                    <div className="muted small">{formatDate(o.eventDate)}</div>
                  </td>
                  <td>{o.sectorName}</td>
                  <td className="num">{o.quantity}</td>
                  <td className="num">{formatMoney(o.total)}</td>
                  <td><StatusBadge kind="order" status={o.status} /></td>
                  <td className="small">{formatDate(o.createdAt)}</td>
                  <td><Link to={`/mis-compras/${o.orderId}`}>Ver</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
