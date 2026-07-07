export const fmtUSD = n =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n || 0)

export const fmtMoney = (amount, currency) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }).format(amount || 0)

export const fmtDate = d => {
  if (!d) return ''
  const [y, m, dd] = d.split('-')
  return `${dd}/${m}/${y}`
}

export const today = () => new Date().toISOString().slice(0, 10)
export const thisMonth = () => today().slice(0, 7)

// Mes siguiente a una fecha YYYY-MM-DD (para el 1er cobro a mes vencido)
export const nextMonthOf = date => {
  if (!date) return ''
  const [y, m] = date.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

// billingEvery: 1 = mensual, 3 = cada 3 meses, 0 = pago único (una sola vez)
export const CADENCES = [
  { value: 1, label: 'Mensual' },
  { value: 0, label: 'Pago único' },
  { value: 3, label: '3 meses' }
]
export const cadenceLabel = n =>
  (CADENCES.find(c => c.value === Number(n)) || {}).label || `Cada ${n} meses`

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export const monthLabel = m => {
  if (!m) return ''
  const [y, mm] = m.split('-')
  return `${MONTHS[Number(mm) - 1]} ${y}`
}

export const partnerName = (settings, id) =>
  settings.partners.find(p => p.id === id)?.name || '—'
