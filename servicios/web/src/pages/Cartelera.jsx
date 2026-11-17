import { Link } from 'react-router-dom';
import { eventsApi } from '../api/index.js';
import { useAsync } from '../hooks/useAsync.js';
import { EmptyState, ErrorBox, Loading } from '../components/ui.jsx';
import { formatDate, formatMoney } from '../utils/format.js';

export default function Cartelera() {
  const { data, loading, error, reload } = useAsync(() => eventsApi.list(), []);

  return (
    <>
      <section className="hero">
        <h1>Cartelera</h1>
        <p className="muted">Conciertos, partidos, ferias y charlas. Compra en línea y recibe tus entradas por correo.</p>
      </section>

      {loading && <Loading />}
      <ErrorBox error={error} onRetry={reload} />

      {data && data.items.length === 0 && (
        <EmptyState title="No hay eventos publicados por ahora">
          <p className="muted">Vuelve pronto.</p>
        </EmptyState>
      )}

      {data && data.items.length > 0 && (
        <div className="grid">
          {data.items.map((e) => <EventCard key={e.eventId} event={e} />)}
        </div>
      )}
    </>
  );
}

function EventCard({ event }) {
  const minPrice = Math.min(...event.sectors.map((s) => s.price));
  const soldOut = event.sectors.every((s) => s.available === 0);
  return (
    <Link to={`/eventos/${event.eventId}`} className="event-card">
      <div className="event-image" style={event.imageUrl ? { backgroundImage: `url(${event.imageUrl})` } : undefined}>
        {!event.imageUrl && <span>{event.name.charAt(0)}</span>}
      </div>
      <div className="event-body">
        <h2>{event.name}</h2>
        <p className="muted">{formatDate(event.date)}</p>
        <p className="muted">{event.venue}</p>
        <p className="event-price">
          {soldOut ? <span className="badge badge-rejected">Agotado</span> : <>Desde <strong>{formatMoney(minPrice)}</strong></>}
        </p>
      </div>
    </Link>
  );
}
