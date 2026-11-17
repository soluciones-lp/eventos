const money = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 600 → "Bs 600,00" */
export const formatMoney = (amount) => `Bs ${money.format(Number(amount) || 0)}`;

/** ISO UTC → "5 dic 2026, 17:00" en hora de Bolivia */
export const formatDate = (iso) =>
  iso
    ? new Date(iso).toLocaleString('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })
    : '';

/** ISO → valor para <input type="datetime-local"> (hora local del navegador) */
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Valor de <input type="datetime-local"> → ISO UTC (formato del contrato) */
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);

export const ORDER_STATUS = { pending: 'Pendiente', paid: 'Pagada', rejected: 'Rechazada', cancelled: 'Cancelada' };
export const EVENT_STATUS = { draft: 'Borrador', published: 'Publicado', cancelled: 'Cancelado' };
export const TICKET_STATUS = { valid: 'Válida', cancelled: 'Anulada' };
export const ROLE_LABEL = { cliente: 'Cliente', organizador: 'Organizador', portero: 'Portero' };
