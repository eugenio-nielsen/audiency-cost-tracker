import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, '..', 'data')
const DB_PATH = path.join(DATA_DIR, 'db.json')

// En Vercel no hay disco persistente: si están las credenciales de
// Upstash Redis (Vercel KV / Marketplace), la base vive ahí como un
// único JSON. En local se sigue usando data/db.json.
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
const useKV = !!(KV_URL && KV_TOKEN)
const KV_KEY = 'acost-tracker:db'

const DEFAULTS = {
  settings: {
    partners: [
      { id: 'p1', name: 'Eugenio' },
      { id: 'p2', name: 'Socio' }
    ],
    split: [50, 50],
    eurRate: 1.14,
    invoice: {
      issuerName: 'Eugenio Nielsen',
      paymentInfo: 'First Century Bank\n1731 N Elm St Commerce, GA 30529 USA\nAccount Name: Eugenio Nielsen\nRouting No.: 061120084\nAccount No.: 4029804216494\nChecking - ACH'
    }
  },
  clients: [],
  payments: [],
  expenses: [],
  fixedCostTemplates: [],
  settlements: []
}

async function kvGet() {
  const res = await fetch(`${KV_URL}/get/${KV_KEY}`, {
    headers: { Authorization: `Bearer ${KV_TOKEN}` }
  })
  if (!res.ok) throw new Error(`Error leyendo la base (KV ${res.status})`)
  const data = await res.json()
  return data.result ? JSON.parse(data.result) : null
}

async function kvSet(db) {
  const res = await fetch(`${KV_URL}/set/${KV_KEY}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}` },
    body: JSON.stringify(db)
  })
  if (!res.ok) throw new Error(`Error guardando la base (KV ${res.status})`)
}

function fileGet() {
  if (!fs.existsSync(DB_PATH)) return null
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
}

function fileSet(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const tmp = DB_PATH + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2))
  fs.renameSync(tmp, DB_PATH)
}

function migrate(db) {
  // Migraciones de esquema para bases creadas con versiones anteriores
  if (!db.clients) db.clients = []
  if (!db.settings.eurRate) db.settings.eurRate = 1.14
  if (!db.settings.invoice) db.settings.invoice = structuredClone(DEFAULTS.settings.invoice)
  for (const p of db.payments) {
    if (!p.month) p.month = (p.date || '').slice(0, 7) || null
    if (p.clientId === undefined) p.clientId = null
  }
  for (const c of db.clients) {
    // Ojo: 0 es válido (pago único); solo completar si falta el campo
    if (c.billingEvery === undefined || c.billingEvery === null) c.billingEvery = 1
    if (c.startDate === undefined) c.startDate = null
    if (c.firstChargeMonth === undefined) c.firstChargeMonth = null
    if (c.billingName === undefined) c.billingName = ''
    if (c.billingAddress === undefined) c.billingAddress = ''
  }
  return db
}

export async function loadDb() {
  let db = useKV ? await kvGet() : fileGet()
  if (!db) {
    db = structuredClone(DEFAULTS)
    await saveDb(db)
  }
  return migrate(db)
}

export async function saveDb(db) {
  if (useKV) await kvSet(db)
  else fileSet(db)
}
