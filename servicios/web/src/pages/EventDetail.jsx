import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { eventsApi, ordersApi } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { ErrorBox, Loading } from '../components/ui.jsx';
import { formatDate, formatMoney } from '../utils/format.js';
import { uuid } from '../utils/uuid.js';

const MAX_PER_ORDER = 6; // README del curso: máximo 6 entradas por compra

export default function EventDetail() {
  const { eventId } = useParams();
  const { data: event, loading, error, reload } = useAsync(() => eventsApi.get(eventId), [eventId]);

  // Solo se muestra "Cargando" la primera vez: al recargar tras un SOLD_OUT, el formulario
  // sigue visible (con su mensaje de error) mientras se actualizan los cupos.
  if (!event && loading) return <Loading />;
  if (!event) return <ErrorBox error={error} onRetry={reload} />;

  return (
    <div className="detail">
      <div className="detail-info">
        <div className="detail-image" style={event.imageUrl ? { backgroundImage: `url(${event.imageUrl})` } : undefined}>
          {!event.imageUrl && <span>{event.name.charAt(0)}</span>}
        </div>
        <h1>{event.name}</h1>
        <p><strong>{formatDate(event.date)}</strong> · {event.venue}</p>
        {event.description && <p className="muted">{event.description}</p>}
      </div>
      <div className="detail-buy">
        {event.status === 'published'
          ? <BuyForm event={event} onSoldOut={reload} />
          : <div className="alert alert-info">Este evento no está a la venta.</div>}
      </div>
    </div>
  );
}

function BuyForm({ event, onSoldOut }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const firstAvailable = event.sectors.find((s) => s.available > 0);
  const [sectorId, setSectorId] = useState(firstAvailable?.sectorId || '');
  const [quantity, setQuantity] = useState(1);
  const [card, setCard] = useState({ number: '', holder: '', expiry: '', cvv: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Una clave por intento de compra: si el usuario hace doble clic o reintenta tras un
  // corte de red, orders devuelve la misma orden en lugar de cobrar dos veces.
  const idempotencyKey = useRef(uuid());

  const sector = event.sectors.find((s) => s.sectorId === sectorId);
  const maxQty = Math.min(MAX_PER_ORDER, sector?.available || 0);
  const total = sector ? sector.price * quantity : 0;

  if (!firstAvailable) return <div className="alert alert-error"><strong>Agotado.</strong> No quedan entradas.</div>;

  if (!user) {
    return (
      <div className="card">
        <h2>Comprar entradas</h2>
        <SectorList sectors={event.sectors} />
        <Link to="/login" state={{ from: location.pathname }} className="btn btn-primary btn-block">Inicia sesión para comprar</Link>
      </div>
    );
  }
  if (user.role !== 'cliente') {
    return <div className="card"><SectorList sectors={event.sectors} /><p className="muted">Solo los clientes pueden comprar entradas.</p></div>;
  }

  const setCardField = (k) => (e) => setCard((c) => ({ ...c, [k]: e.target.value }));
  const cardDigits = card.number.replace(/\D/g, '');

  function validate() {
    if (!sector || quantity < 1 || quantity > maxQty) return 'Elige un sector y una cantidad válida.';
    if (cardDigits.length !== 16) return 'El número de tarjeta debe tener 16 dígitos.';
    if (!card.holder.trim()) return 'Escribe el nombre del titular.';
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(card.expiry)) return 'El vencimiento debe tener el formato MM/AA.';
    if (!/^\d{3,4}$/.test(card.cvv)) return 'El CVV debe tener 3 o 4 dígitos.';
    return null;
  }

  async function onSubmit(e) {
    e.preventDefault();
    const problem = validate();
    if (problem) return setError({ message: problem });
    setBusy(true);
    setError(null);
    try {
      const order = await ordersApi.create(
        { eventId: event.eventId, sectorId, quantity, card: { ...card, number: cardDigits, holder: card.holder.trim() } },
        idempotencyKey.current,
      );
      navigate(`/mis-compras/${order.orderId}`, { state: { justBought: true } });
    } catch (err) {
      // Las decisiones se toman con err.error (código del contrato), nunca con el texto.
      if (err.error === 'SOLD_OUT') {
        setError({ message: `Agotado. Quedan ${err.details?.available ?? 0} entradas en este sector.` });
        idempotencyKey.current = uuid();
        onSoldOut();
      } else if (err.error === 'PAYMENT_REJECTED') {
        setError({ message: 'El pago fue rechazado. Revisa los datos de la tarjeta o usa otra.' });
        idempotencyKey.current = uuid(); // el próximo intento es una compra nueva
      } else {
        setError(err); // NETWORK_ERROR, SERVICE_UNAVAILABLE...: se puede reintentar con la MISMA clave
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={onSubmit} noValidate>
      <h2>Comprar entradas</h2>

      <fieldset className="sectors">
        <legend>Sector</legend>
        {event.sectors.map((s) => (
          <label key={s.sectorId} className={`sector-option ${s.available === 0 ? 'disabled' : ''}`}>
            <input
              type="radio" name="sector" value={s.sectorId} disabled={s.available === 0}
              checked={sectorId === s.sectorId}
              onChange={() => { setSectorId(s.sectorId); setQuantity(1); }}
            />
            <span className="sector-name">{s.name}</span>
            <span className="sector-price">{formatMoney(s.price)}</span>
            <span className="sector-left">{s.available === 0 ? 'Agotado' : `${s.available} disponibles`}</span>
          </label>
        ))}
      </fieldset>

      <label className="field">
        Cantidad
        <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
          {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>

      <fieldset>
        <legend>Tarjeta (pago simulado)</legend>
        <label className="field">
          Número
          <input inputMode="numeric" autoComplete="cc-number" maxLength={19} placeholder="4111 1111 1111 1111"
            value={card.number} onChange={setCardField('number')} />
        </label>
        <label className="field">
          Titular
          <input autoComplete="cc-name" value={card.holder} onChange={setCardField('holder')} />
        </label>
        <div className="row">
          <label className="field">
            Vence
            <input placeholder="MM/AA" maxLength={5} autoComplete="cc-exp" value={card.expiry} onChange={setCardField('expiry')} />
          </label>
          <label className="field">
            CVV
            <input inputMode="numeric" maxLength={4} autoComplete="cc-csc" value={card.cvv} onChange={setCardField('cvv')} />
          </label>
        </div>
        <p className="hint">Simulación: una tarjeta terminada en 0000 se rechaza.</p>
      </fieldset>

      <div className="total">
        <span>Total</span>
        <strong>{formatMoney(total)}</strong>
      </div>

      <ErrorBox error={error} />
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Procesando pago…' : `Pagar ${formatMoney(total)}`}
      </button>
    </form>
  );
}

function SectorList({ sectors }) {
  return (
    <ul className="sector-list">
      {sectors.map((s) => (
        <li key={s.sectorId}>
          <span>{s.name}</span>
          <span>{s.available === 0 ? 'Agotado' : formatMoney(s.price)}</span>
        </li>
      ))}
    </ul>
  );
}
