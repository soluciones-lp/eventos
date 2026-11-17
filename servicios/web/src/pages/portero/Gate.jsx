import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { checkinApi, eventsApi } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';

// La librería del lector de QR es grande: se descarga solo cuando el portero abre la cámara.
const QrScanner = lazy(() => import('../../components/QrScanner.jsx'));
import { ErrorBox, Loading } from '../../components/ui.jsx';
import { formatDate } from '../../utils/format.js';

const EVENT_KEY = 'entradasya.gate.eventId';
const SAME_CODE_COOLDOWN_MS = 3000; // la cámara lee el mismo QR varias veces por segundo

function readSavedEvent() {
  try {
    return localStorage.getItem(EVENT_KEY) || '';
  } catch {
    return '';
  }
}

export default function Gate() {
  const { data, loading, error, reload } = useAsync(() => eventsApi.list(), []);
  const [eventId, setEventId] = useState(readSavedEvent);
  const [code, setCode] = useState('');
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [scanError, setScanError] = useState(null);
  const [stats, setStats] = useState(null);
  const inputRef = useRef(null);
  const lastScan = useRef({ code: '', at: 0 });

  const events = data?.items || [];
  const selected = events.find((e) => e.eventId === eventId);

  const loadStats = useCallback(async (id) => {
    try {
      setStats(await checkinApi.stats(id));
    } catch {
      setStats(null);
    }
  }, []);

  useEffect(() => {
    if (selected) loadStats(selected.eventId);
  }, [selected, loadStats]);

  function chooseEvent(id) {
    setEventId(id);
    setResult(null);
    try { localStorage.setItem(EVENT_KEY, id); } catch { /* sin almacenamiento */ }
  }

  const submitCode = useCallback(async (raw) => {
    const value = raw.trim().toUpperCase();
    if (!value || !selected || busy) return;
    const now = Date.now();
    if (value === lastScan.current.code && now - lastScan.current.at < SAME_CODE_COOLDOWN_MS) return;
    lastScan.current = { code: value, at: now };

    setBusy(true);
    setScanError(null);
    try {
      const res = await checkinApi.scan(value, selected.eventId);
      setResult(res);
      if (res.result === 'allowed') loadStats(selected.eventId);
    } catch (err) {
      // 503: checkin no pudo validar con tickets → NO dejar pasar (contrato de checkin)
      setResult(null);
      setScanError(err);
    } finally {
      setBusy(false);
      setCode('');
      inputRef.current?.focus();
    }
  }, [selected, busy, loadStats]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  return (
    <div className="gate">
      <h1>Portería</h1>

      <label className="field">
        Evento en el que trabajas
        <select value={selected ? eventId : ''} onChange={(e) => chooseEvent(e.target.value)}>
          <option value="" disabled>Elige un evento…</option>
          {events.map((e) => (
            <option key={e.eventId} value={e.eventId}>{e.name} · {formatDate(e.date)}</option>
          ))}
        </select>
      </label>

      {selected && (
        <>
          <p className="gate-counter">
            Ingresaron: <strong>{stats ? stats.checkedIn : '—'}</strong>
          </p>

          <form className="gate-form" onSubmit={(e) => { e.preventDefault(); submitCode(code); }}>
            <input
              ref={inputRef} autoFocus autoComplete="off" spellCheck={false}
              placeholder="Escribe o escanea el código (EY-…)"
              value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <button type="submit" className="btn btn-primary" disabled={busy || !code.trim()}>
              {busy ? 'Validando…' : 'Validar'}
            </button>
          </form>

          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCamera((c) => !c)}>
            {camera ? 'Cerrar cámara' : 'Usar cámara'}
          </button>
          {camera && (
            <Suspense fallback={<Loading text="Abriendo cámara…" />}>
              <QrScanner onScan={submitCode} />
            </Suspense>
          )}

          <ErrorBox error={scanError} />
          {result && <ScanResult result={result} />}
        </>
      )}
    </div>
  );
}

function ScanResult({ result }) {
  const allowed = result.result === 'allowed';
  return (
    <div className={`scan-result ${allowed ? 'scan-allowed' : 'scan-rejected'}`} role="status" aria-live="assertive">
      <p className="scan-title">{allowed ? '✔ INGRESO PERMITIDO' : '✖ INGRESO RECHAZADO'}</p>
      {!allowed && <p className="scan-reason">{result.message}</p>}
      <p className="scan-code">{result.code}</p>
      {allowed && result.sectorName && <p>Sector: <strong>{result.sectorName}</strong></p>}
      {result.reason === 'ALREADY_USED' && result.firstCheckInAt && (
        <p>Primer ingreso: {formatDate(result.firstCheckInAt)}</p>
      )}
    </div>
  );
}
