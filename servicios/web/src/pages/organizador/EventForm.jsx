import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { eventsApi } from '../../api/index.js';
import { ErrorBox, Loading } from '../../components/ui.jsx';
import { fromLocalInput, toLocalInput } from '../../utils/format.js';

const emptySector = () => ({ name: '', price: '', capacity: '' });
const emptyForm = { name: '', description: '', date: '', venue: '', imageUrl: '', sectors: [{ ...emptySector(), name: 'General' }] };

export default function EventForm() {
  const { eventId } = useParams();
  const isEdit = Boolean(eventId);
  const navigate = useNavigate();

  const [form, setForm] = useState(emptyForm);
  const [status, setStatus] = useState('draft');
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    eventsApi.get(eventId)
      .then((e) => {
        if (!active) return;
        setForm({
          name: e.name,
          description: e.description || '',
          date: toLocalInput(e.date),
          venue: e.venue,
          imageUrl: e.imageUrl || '',
          sectors: e.sectors.map((s) => ({ name: s.name, price: String(s.price), capacity: String(s.capacity) })),
        });
        setStatus(e.status);
      })
      .catch((err) => active && setLoadError(err))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [eventId, isEdit]);

  // Contrato de events: los sectores solo se editan mientras el evento está en borrador.
  const sectorsEditable = !isEdit || status === 'draft';

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setSector = (i, k) => (e) => setForm((f) => ({
    ...f, sectors: f.sectors.map((s, idx) => (idx === i ? { ...s, [k]: e.target.value } : s)),
  }));
  const addSector = () => setForm((f) => ({ ...f, sectors: [...f.sectors, emptySector()] }));
  const removeSector = (i) => setForm((f) => ({ ...f, sectors: f.sectors.filter((_, idx) => idx !== i) }));

  function validate() {
    if (!form.name.trim()) return 'Escribe el nombre del evento.';
    if (!form.venue.trim()) return 'Escribe el lugar.';
    if (!form.date || new Date(form.date) <= new Date()) return 'La fecha debe ser futura.';
    if (sectorsEditable) {
      if (form.sectors.length === 0) return 'Agrega al menos un sector.';
      for (const s of form.sectors) {
        if (!s.name.trim() || !(Number(s.price) > 0) || !(Number.isInteger(Number(s.capacity)) && Number(s.capacity) >= 1)) {
          return 'Cada sector necesita nombre, precio mayor a 0 y cupo entero mayor o igual a 1.';
        }
      }
    }
    return null;
  }

  async function onSubmit(e) {
    e.preventDefault();
    const problem = validate();
    if (problem) return setError({ message: problem });

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      date: fromLocalInput(form.date),
      venue: form.venue.trim(),
      imageUrl: form.imageUrl.trim() || null,
    };
    if (sectorsEditable) {
      payload.sectors = form.sectors.map((s) => ({ name: s.name.trim(), price: Number(s.price), capacity: Number(s.capacity) }));
    }

    setBusy(true);
    setError(null);
    try {
      if (isEdit) await eventsApi.update(eventId, payload);
      else await eventsApi.create(payload);
      navigate('/organizador', { state: { flash: isEdit ? 'Evento actualizado.' : 'Evento creado como borrador. Publícalo cuando esté listo.' } });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  if (loading) return <Loading />;
  if (loadError) return <ErrorBox error={loadError} />;

  return (
    <form className="card narrow-wide" onSubmit={onSubmit} noValidate>
      <h1>{isEdit ? 'Editar evento' : 'Nuevo evento'}</h1>

      <label className="field">
        Nombre
        <input required maxLength={150} value={form.name} onChange={set('name')} />
      </label>
      <div className="row">
        <label className="field">
          Fecha y hora
          <input type="datetime-local" required value={form.date} onChange={set('date')} />
        </label>
        <label className="field">
          Lugar
          <input required maxLength={150} value={form.venue} onChange={set('venue')} />
        </label>
      </div>
      <label className="field">
        URL de la imagen <small className="muted">(opcional)</small>
        <input type="url" placeholder="https://…" value={form.imageUrl} onChange={set('imageUrl')} />
      </label>
      <label className="field">
        Descripción
        <textarea rows={3} value={form.description} onChange={set('description')} />
      </label>

      <fieldset>
        <legend>Sectores</legend>
        {!sectorsEditable && <p className="hint">El evento ya está publicado: los sectores no se pueden modificar.</p>}
        {form.sectors.map((s, i) => (
          <div className="sector-row" key={i}>
            <input aria-label="Nombre del sector" placeholder="Nombre (ej. VIP)" disabled={!sectorsEditable} value={s.name} onChange={setSector(i, 'name')} />
            <input aria-label="Precio en Bs" type="number" min="0.01" step="0.01" placeholder="Precio Bs" disabled={!sectorsEditable} value={s.price} onChange={setSector(i, 'price')} />
            <input aria-label="Cupo" type="number" min="1" step="1" placeholder="Cupo" disabled={!sectorsEditable} value={s.capacity} onChange={setSector(i, 'capacity')} />
            {sectorsEditable && form.sectors.length > 1 && (
              <button type="button" className="link-button danger" onClick={() => removeSector(i)}>Quitar</button>
            )}
          </div>
        ))}
        {sectorsEditable && <button type="button" className="btn btn-ghost btn-sm" onClick={addSector}>+ Agregar sector</button>}
      </fieldset>

      <ErrorBox error={error} />
      <div className="form-actions">
        <Link to="/organizador" className="btn btn-ghost">Cancelar</Link>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear evento'}
        </button>
      </div>
    </form>
  );
}
