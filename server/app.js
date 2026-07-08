import express from 'express'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
import { fileURLToPath } from 'url'
import { loadDb, saveDb } from './db.js'
import { computeSettlement } from '../shared/settle.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()
app.use(express.json({ limit: '5mb' }))

// Protección con contraseña (para el deploy online). Si APP_PASSWORD no
// está definida (uso local), la app queda abierta.
const PASSWORD = process.env.APP_PASSWORD
if (PASSWORD) {
  app.use('/api', (req, res, next) => {
    if (req.headers['x-app-key'] === PASSWORD) return next()
    res.status(401).json({ error: 'Contraseña incorrecta' })
  })
}

const uuid = () => crypto.randomUUID()
const today = () => new Date().toISOString().slice(0, 10)
const currentMonth = () => today().slice(0, 7)
const validMonth = m => /^\d{4}-\d{2}$/.test(m || '')
const monthsDiff = (from, to) => {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return (ty - fy) * 12 + (tm - fm)
}

const cleanDeductions = list => (list || []).map(d => ({
  id: d.id || uuid(),
  label: String(d.label || '').trim(),
  type: d.type === 'percent' ? 'percent' : 'fixed',
  value: Number(d.value) || 0
}))

function sanitizeMoney(body) {
  return {
    currency: body.currency === 'EUR' ? 'EUR' : 'USD',
    amount: Number(body.amount) || 0,
    exchangeRate: body.currency === 'EUR' ? (Number(body.exchangeRate) || 1) : null
  }
}

// Envuelve un handler async y deriva errores al manejador de Express
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

// --- Costos fijos: generar instancias del mes a partir de las plantillas ---
function ensureFixedCostInstances(db, month) {
  let changed = false
  for (const t of db.fixedCostTemplates) {
    if (!t.active) continue
    const exists = db.expenses.some(e => e.templateId === t.id && e.date.startsWith(month))
    if (exists) continue
    const day = Math.min(Math.max(Number(t.dayOfMonth) || 1, 1), 28)
    db.expenses.push({
      id: uuid(),
      date: `${month}-${String(day).padStart(2, '0')}`,
      name: t.name,
      type: 'fixed',
      templateId: t.id,
      currency: t.currency,
      amount: t.amount,
      // La instancia queda con la cotización global vigente al generarse
      exchangeRate: t.currency === 'EUR' ? (db.settings.eurRate || 1) : null,
      paidBy: t.paidBy,
      status: 'pending',
      settlementId: null,
      createdAt: new Date().toISOString()
    })
    changed = true
  }
  return changed
}

// --- Clientes: generar los cobros esperados del mes (estado "por cobrar") ---
// Respeta la fecha de 1er cobro (mes vencido) y la cadencia (cada N meses).
function ensureClientPayments(db, month) {
  let changed = false
  for (const c of db.clients) {
    if (!c.active) continue
    const every = Number(c.billingEvery)
    if (c.firstChargeMonth) {
      const diff = monthsDiff(c.firstChargeMonth, month)
      if (diff < 0) continue
      if (every === 0) {
        if (diff !== 0) continue // pago único: solo en su mes de cobro
      } else if (diff % (every || 1) !== 0) continue
    } else if (every === 0) {
      continue // pago único sin mes definido: no se autogenera
    }
    const exists = db.payments.some(p => p.clientId === c.id && p.month === month)
    if (exists) continue
    db.payments.push({
      id: uuid(),
      clientId: c.id,
      month,
      date: null,
      client: c.name,
      description: '',
      receivedBy: c.receivedBy,
      currency: c.currency,
      amount: c.amount,
      // El cobro queda con la cotización global vigente al generarse
      exchangeRate: c.currency === 'EUR' ? (db.settings.eurRate || 1) : null,
      deductions: cleanDeductions(c.deductions),
      status: 'expected',
      settlementId: null,
      createdAt: new Date().toISOString()
    })
    changed = true
  }
  return changed
}

// --- Estado completo (el frontend trabaja con el estado entero) ---
app.get('/api/state', wrap(async (req, res) => {
  const db = await loadDb()
  const a = ensureFixedCostInstances(db, currentMonth())
  const b = ensureClientPayments(db, currentMonth())
  if (a || b) await saveDb(db)
  res.json(db)
}))

// Importar una base completa (para migrar el db.json local al deploy)
app.post('/api/import', wrap(async (req, res) => {
  const b = req.body
  if (!b || !b.settings || !Array.isArray(b.payments) || !Array.isArray(b.expenses)) {
    return res.status(400).json({ error: 'El cuerpo no parece una base válida de A. Cost Tracker' })
  }
  await saveDb(b)
  res.json(await loadDb())
}))

// --- Settings ---
app.put('/api/settings', wrap(async (req, res) => {
  const db = await loadDb()
  const { partners, split, eurRate } = req.body
  if (partners) {
    for (const p of partners) {
      const existing = db.settings.partners.find(x => x.id === p.id)
      if (existing && p.name) existing.name = String(p.name).trim() || existing.name
    }
  }
  if (Array.isArray(split) && split.length === 2) {
    const a = Number(split[0]), b = Number(split[1])
    if (a >= 0 && b >= 0 && Math.abs(a + b - 100) < 0.01) db.settings.split = [a, b]
  }
  // Solo afecta cobros/costos generados de acá en adelante; lo ya generado conserva su TC
  if (eurRate !== undefined && Number(eurRate) > 0) {
    db.settings.eurRate = Math.round(Number(eurRate) * 10000) / 10000
  }
  const { invoice } = req.body
  if (invoice) {
    db.settings.invoice = {
      issuerName: String(invoice.issuerName ?? db.settings.invoice?.issuerName ?? '').trim(),
      paymentInfo: String(invoice.paymentInfo ?? db.settings.invoice?.paymentInfo ?? '').trim()
    }
  }
  await saveDb(db)
  res.json(db)
}))

// --- Clientes ---
app.post('/api/clients', wrap(async (req, res) => {
  const db = await loadDb()
  const b = req.body
  db.clients.push({
    id: uuid(),
    name: String(b.name || '').trim(),
    ...sanitizeMoney(b),
    receivedBy: b.receivedBy,
    deductions: cleanDeductions(b.deductions),
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(b.startDate || '') ? b.startDate : null,
    firstChargeMonth: validMonth(b.firstChargeMonth) ? b.firstChargeMonth : null,
    billingEvery: Number.isFinite(Number(b.billingEvery)) ? Math.max(0, Math.round(Number(b.billingEvery))) : 1,
    billingName: String(b.billingName || '').trim(),
    billingAddress: String(b.billingAddress || '').trim(),
    active: b.active !== false,
    createdAt: new Date().toISOString()
  })
  await saveDb(db)
  res.json(db)
}))

app.put('/api/clients/:id', wrap(async (req, res) => {
  const db = await loadDb()
  const c = db.clients.find(x => x.id === req.params.id)
  if (!c) return res.status(404).json({ error: 'Cliente no encontrado' })
  const b = req.body
  Object.assign(c, {
    name: String(b.name ?? c.name).trim(),
    // Base con los valores existentes: un PUT parcial no pisa monto/moneda
    ...sanitizeMoney({ ...c, ...b }),
    receivedBy: b.receivedBy || c.receivedBy,
    deductions: b.deductions ? cleanDeductions(b.deductions) : c.deductions,
    startDate: b.startDate !== undefined ? (/^\d{4}-\d{2}-\d{2}$/.test(b.startDate || '') ? b.startDate : null) : c.startDate,
    firstChargeMonth: b.firstChargeMonth !== undefined ? (validMonth(b.firstChargeMonth) ? b.firstChargeMonth : null) : c.firstChargeMonth,
    billingEvery: b.billingEvery !== undefined && Number.isFinite(Number(b.billingEvery)) ? Math.max(0, Math.round(Number(b.billingEvery))) : c.billingEvery,
    billingName: b.billingName !== undefined ? String(b.billingName).trim() : c.billingName,
    billingAddress: b.billingAddress !== undefined ? String(b.billingAddress).trim() : c.billingAddress,
    active: b.active !== undefined ? !!b.active : c.active
  })
  // Los cambios se reflejan en los cobros futuros; los ya generados no se tocan
  await saveDb(db)
  res.json(db)
}))

app.delete('/api/clients/:id', wrap(async (req, res) => {
  const db = await loadDb()
  const hasExpected = db.payments.some(p => p.clientId === req.params.id && p.status === 'expected')
  db.clients = db.clients.filter(x => x.id !== req.params.id)
  if (hasExpected) {
    // Limpia los cobros esperados aún no recibidos; lo cobrado/liquidado se conserva
    db.payments = db.payments.filter(p => !(p.clientId === req.params.id && p.status === 'expected'))
  }
  await saveDb(db)
  res.json(db)
}))

// Generar los cobros esperados de un mes dado (YYYY-MM)
app.post('/api/clients/generate', wrap(async (req, res) => {
  const db = await loadDb()
  const month = validMonth(req.body.month) ? req.body.month : currentMonth()
  ensureClientPayments(db, month)
  await saveDb(db)
  res.json(db)
}))

// --- Pagos ---
app.post('/api/payments', wrap(async (req, res) => {
  const db = await loadDb()
  const b = req.body
  const date = b.date || today()
  db.payments.push({
    id: uuid(),
    clientId: null,
    month: validMonth(b.month) ? b.month : date.slice(0, 7),
    date,
    client: String(b.client || '').trim(),
    description: String(b.description || '').trim(),
    receivedBy: b.receivedBy,
    ...sanitizeMoney(b),
    deductions: cleanDeductions(b.deductions),
    status: 'pending',
    settlementId: null,
    createdAt: new Date().toISOString()
  })
  await saveDb(db)
  res.json(db)
}))

app.put('/api/payments/:id', wrap(async (req, res) => {
  const db = await loadDb()
  const p = db.payments.find(x => x.id === req.params.id)
  if (!p) return res.status(404).json({ error: 'Pago no encontrado' })
  if (p.status === 'settled') return res.status(400).json({ error: 'Este pago ya fue liquidado. Anulá la liquidación para editarlo.' })
  const b = req.body
  Object.assign(p, {
    date: p.status === 'expected' ? p.date : (b.date || p.date),
    client: String(b.client ?? p.client).trim(),
    description: String(b.description ?? p.description).trim(),
    receivedBy: b.receivedBy || p.receivedBy,
    ...sanitizeMoney({ ...p, ...b }),
    deductions: b.deductions ? cleanDeductions(b.deductions) : p.deductions
  })
  if (validMonth(b.month)) p.month = b.month
  else if (!p.clientId && p.date) p.month = p.date.slice(0, 7)
  await saveDb(db)
  res.json(db)
}))

// Registrar el cobro de un pago esperado: entra la plata, pasa a "por liquidar"
app.post('/api/payments/:id/receive', wrap(async (req, res) => {
  const db = await loadDb()
  const p = db.payments.find(x => x.id === req.params.id)
  if (!p) return res.status(404).json({ error: 'Pago no encontrado' })
  if (p.status !== 'expected') return res.status(400).json({ error: 'Este pago ya fue cobrado' })
  const b = req.body
  if (!b.date) return res.status(400).json({ error: 'Falta la fecha de cobro' })
  p.date = b.date
  if (b.amount !== undefined) Object.assign(p, sanitizeMoney({ ...p, ...b }))
  if (b.receivedBy) p.receivedBy = b.receivedBy
  if (b.deductions) p.deductions = cleanDeductions(b.deductions)
  if (b.description !== undefined) p.description = String(b.description).trim()
  p.status = 'pending'
  await saveDb(db)
  res.json(db)
}))

// Revertir un cobro registrado por error: vuelve a "por cobrar"
app.post('/api/payments/:id/unreceive', wrap(async (req, res) => {
  const db = await loadDb()
  const p = db.payments.find(x => x.id === req.params.id)
  if (!p) return res.status(404).json({ error: 'Pago no encontrado' })
  if (p.status !== 'pending' || !p.clientId) return res.status(400).json({ error: 'Solo se puede revertir un cobro de cliente aún no liquidado' })
  p.status = 'expected'
  p.date = null
  await saveDb(db)
  res.json(db)
}))

app.delete('/api/payments/:id', wrap(async (req, res) => {
  const db = await loadDb()
  const p = db.payments.find(x => x.id === req.params.id)
  if (!p) return res.status(404).json({ error: 'Pago no encontrado' })
  if (p.status === 'settled') return res.status(400).json({ error: 'Este pago ya fue liquidado. Anulá la liquidación para eliminarlo.' })
  db.payments = db.payments.filter(x => x.id !== req.params.id)
  await saveDb(db)
  res.json(db)
}))

// --- Gastos ---
app.post('/api/expenses', wrap(async (req, res) => {
  const db = await loadDb()
  const b = req.body
  db.expenses.push({
    id: uuid(),
    date: b.date || today(),
    name: String(b.name || '').trim(),
    type: b.type === 'fixed' ? 'fixed' : 'variable',
    templateId: null,
    ...sanitizeMoney(b),
    paidBy: b.paidBy,
    status: 'pending',
    settlementId: null,
    createdAt: new Date().toISOString()
  })
  await saveDb(db)
  res.json(db)
}))

app.put('/api/expenses/:id', wrap(async (req, res) => {
  const db = await loadDb()
  const e = db.expenses.find(x => x.id === req.params.id)
  if (!e) return res.status(404).json({ error: 'Gasto no encontrado' })
  if (e.status === 'settled') return res.status(400).json({ error: 'Este gasto ya fue liquidado. Anulá la liquidación para editarlo.' })
  const b = req.body
  Object.assign(e, {
    date: b.date || e.date,
    name: String(b.name ?? e.name).trim(),
    type: b.type === 'fixed' ? 'fixed' : 'variable',
    ...sanitizeMoney({ ...e, ...b }),
    paidBy: b.paidBy || e.paidBy
  })
  await saveDb(db)
  res.json(db)
}))

app.delete('/api/expenses/:id', wrap(async (req, res) => {
  const db = await loadDb()
  const e = db.expenses.find(x => x.id === req.params.id)
  if (!e) return res.status(404).json({ error: 'Gasto no encontrado' })
  if (e.status === 'settled') return res.status(400).json({ error: 'Este gasto ya fue liquidado. Anulá la liquidación para eliminarlo.' })
  db.expenses = db.expenses.filter(x => x.id !== req.params.id)
  await saveDb(db)
  res.json(db)
}))

// --- Plantillas de costos fijos ---
app.post('/api/fixed-costs', wrap(async (req, res) => {
  const db = await loadDb()
  const b = req.body
  db.fixedCostTemplates.push({
    id: uuid(),
    name: String(b.name || '').trim(),
    ...sanitizeMoney(b),
    paidBy: b.paidBy,
    dayOfMonth: Number(b.dayOfMonth) || 1,
    active: b.active !== false,
    createdAt: new Date().toISOString()
  })
  await saveDb(db)
  res.json(db)
}))

app.put('/api/fixed-costs/:id', wrap(async (req, res) => {
  const db = await loadDb()
  const t = db.fixedCostTemplates.find(x => x.id === req.params.id)
  if (!t) return res.status(404).json({ error: 'Costo fijo no encontrado' })
  const b = req.body
  Object.assign(t, {
    name: String(b.name ?? t.name).trim(),
    ...sanitizeMoney({ ...t, ...b }),
    paidBy: b.paidBy || t.paidBy,
    dayOfMonth: Number(b.dayOfMonth) || t.dayOfMonth,
    active: b.active !== undefined ? !!b.active : t.active
  })
  await saveDb(db)
  res.json(db)
}))

app.delete('/api/fixed-costs/:id', wrap(async (req, res) => {
  const db = await loadDb()
  db.fixedCostTemplates = db.fixedCostTemplates.filter(x => x.id !== req.params.id)
  await saveDb(db)
  res.json(db)
}))

app.post('/api/fixed-costs/generate', wrap(async (req, res) => {
  const db = await loadDb()
  const month = validMonth(req.body.month) ? req.body.month : currentMonth()
  ensureFixedCostInstances(db, month)
  await saveDb(db)
  res.json(db)
}))

// --- Liquidaciones ---
app.post('/api/settlements', wrap(async (req, res) => {
  const db = await loadDb()
  const { paymentIds = [], expenseIds = [], note = '', month = null } = req.body
  const pays = db.payments.filter(p => paymentIds.includes(p.id) && p.status === 'pending')
  const exps = db.expenses.filter(e => expenseIds.includes(e.id) && e.status === 'pending')
  if (pays.length === 0 && exps.length === 0) {
    return res.status(400).json({ error: 'No hay pagos ni gastos pendientes seleccionados' })
  }
  const calc = computeSettlement(pays, exps, db.settings)
  const settlement = {
    id: uuid(),
    number: db.settlements.length + 1,
    date: today(),
    month: validMonth(month) ? month : null,
    eurRate: db.settings.eurRate || null,
    note: String(note).trim(),
    paymentIds: pays.map(p => p.id),
    expenseIds: exps.map(e => e.id),
    calc,
    createdAt: new Date().toISOString()
  }
  for (const p of pays) { p.status = 'settled'; p.settlementId = settlement.id }
  for (const e of exps) { e.status = 'settled'; e.settlementId = settlement.id }
  db.settlements.push(settlement)
  await saveDb(db)
  res.json(db)
}))

// Anular una liquidación: los pagos y gastos vuelven a estado "por liquidar"
app.delete('/api/settlements/:id', wrap(async (req, res) => {
  const db = await loadDb()
  const s = db.settlements.find(x => x.id === req.params.id)
  if (!s) return res.status(404).json({ error: 'Liquidación no encontrada' })
  for (const p of db.payments) {
    if (p.settlementId === s.id) { p.status = 'pending'; p.settlementId = null }
  }
  for (const e of db.expenses) {
    if (e.settlementId === s.id) { e.status = 'pending'; e.settlementId = null }
  }
  db.settlements = db.settlements.filter(x => x.id !== s.id)
  await saveDb(db)
  res.json(db)
}))

// --- Frontend build (solo para `npm start` local; en Vercel lo sirve el CDN) ---
const DIST = path.join(__dirname, '..', 'dist')
if (!process.env.VERCEL && fs.existsSync(DIST)) {
  app.use(express.static(DIST))
  app.get('*', (req, res) => res.sendFile(path.join(DIST, 'index.html')))
}

// Manejador de errores: responde JSON en vez de tirar la función
app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: err.message || 'Error interno' })
})

export default app
