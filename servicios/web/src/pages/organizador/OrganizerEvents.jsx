import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { eventsApi } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import { EmptyState, ErrorBox, Loading, StatusBadge } from '../../components/ui.jsx';
import { formatDate } from '../../utils/format.js';

export default function OrganizerEvents() {
  const location = useLocation();
  const { data, loading, error, reload } = useAsync(() => eventsApi.mine(), []);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  async function changeStatus(event, action) {
    const question = action === 'publish'
      ? `¿Publicar "${event.name}"? Aparecerá en la cartelera y ya no podrás editar los sectores.`
      : `¿Cancelar "${event.name}"? Esta acción no se puede deshacer.`;
    if (!window.confirm(question)) return;
    setBusyId(event.eventId);
    setActionError(null);
    try {
      await (action === 'publish' ? eventsApi.publish(event.eventId) : eventsApi.cancel(event.eventId));
      reload();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Mis eventos</h1>
        <Link to="/organizador/eventos/nuevo" className="btn btn-primary">Nuevo evento</Link>
      </div>
      {location.state?.flash && <div className="alert alert-success">{location.state.flash}</div>}
      {loading && <Loading />}
      <ErrorBox error={error} onRetry={reload} />
      <ErrorBox error={actionError} />

      {data?.items.length === 0 && (
        <EmptyState title="Aún no creaste eventos">
          <Link to="/organizador/eventos/nuevo" className="btn btn-primary">Crear mi primer evento</Link>
        </EmptyState>
      )}

      {data?.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Evento</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th className="num">Vendidas / Cupo</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((e) => {
                const capacity = e.sectors.reduce((n, s) => n + s.capacity, 0);
                const sold = e.sectors.reduce((n, s) => n + (s.capacity - s.available), 0);
                const busy = busyId === e.eventId;
                return (
                  <tr key={e.eventId}>
                    <td><strong>{e.name}</strong><div className="muted small">{e.venue}</div></td>
                    <td className="small">{formatDate(e.date)}</td>
                    <td><StatusBadge kind="event" status={e.status} /></td>
                    <td className="num">{sold} / {capacity}</td>
                    <td className="actions">
                      {e.status !== 'cancelled' && <Link to={`/organizador/eventos/${e.eventId}/editar`}>Editar</Link>}
                      {e.status !== 'draft' && <Link to={`/organizador/eventos/${e.eventId}/ventas`}>Ventas</Link>}
                      {e.status === 'draft' && (
                        <button type="button" className="link-button" disabled={busy} onClick={() => changeStatus(e, 'publish')}>Publicar</button>
                      )}
                      {e.status !== 'cancelled' && (
                        <button type="button" className="link-button danger" disabled={busy} onClick={() => changeStatus(e, 'cancel')}>Cancelar</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
