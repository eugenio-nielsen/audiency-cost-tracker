import React, { useState } from 'react'
import { fmtUSD, today } from '../util.js'
import { Field } from '../components/common.jsx'

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const mmdd = d => (d ? `${d.slice(5, 7)}/${d.slice(8, 10)}` : '')
const fullDate = d => (d ? `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}` : '')

// Estilos del documento: se usan igual en la vista previa y en el PDF impreso
const INVOICE_CSS = `
  .inv { font-family: 'Outfit', system-ui, sans-serif; color: #191919; background: #fff;
         padding: 56px 60px; width: 100%; min-height: 100%; box-sizing: border-box; }
  .inv-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 44px; }
  .inv-title { font-family: 'Playfair Display', Georgia, serif; font-size: 44px; font-weight: 800; letter-spacing: 1px; margin: 0; }
  .inv-title .ast { color: #fa0505; }
  .inv-meta { text-align: right; font-size: 13px; color: #191919; line-height: 1.7; }
  .inv-meta .lbl { color: #7c7c7c; text-transform: uppercase; letter-spacing: 1.4px; font-size: 10px; font-weight: 600; }
  .inv-billed { margin-bottom: 40px; }
  .inv-sec { font-size: 10.5px; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; color: #7c7c7c; margin-bottom: 8px; }
  .inv-billed .who { font-size: 15px; font-weight: 700; }
  .inv-billed .addr { font-size: 13px; color: #191919; white-space: pre-line; margin-top: 3px; line-height: 1.6; }
  .inv table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  .inv th { text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: 1.8px; color: #7c7c7c;
            padding: 10px 4px; border-bottom: 2px solid #191919; font-weight: 700; }
  .inv th.num, .inv td.num { text-align: right; }
  .inv td { padding: 14px 4px; font-size: 14px; border-bottom: 1px solid #e0e0dc; }
  .inv .total-row td { border-bottom: none; padding-top: 18px; }
  .inv .total-lbl { font-family: 'Playfair Display', Georgia, serif; font-size: 18px; font-weight: 700; }
  .inv .total-amt { font-family: 'Playfair Display', Georgia, serif; font-size: 22px; font-weight: 800; }
  .inv-pay { margin-top: 54px; }
  .inv-pay .info { font-size: 13px; white-space: pre-line; line-height: 1.7; }
  .inv-footer { margin-top: 60px; display: flex; justify-content: space-between; align-items: flex-end; }
  .inv-footer .signer { font-family: 'Playfair Display', Georgia, serif; font-size: 17px; font-weight: 700; }
  .inv-footer .thanks { font-family: 'Playfair Display', Georgia, serif; font-style: italic; font-size: 15px; color: #7c7c7c; }
`

function invoiceHtml({ client, date, from, to, items, settings }) {
  const inv = settings.invoice || {}
  const total = items.reduce((s, i) => s + (Number(i.amount) || 0), 0)
  const rows = items
    .filter(i => i.concept || i.amount)
    .map(i => `<tr><td>${esc(i.concept)}</td><td class="num">USD ${esc(Number(i.amount) || 0)}</td></tr>`)
    .join('')
  return `
  <div class="inv">
    <div class="inv-head">
      <h1 class="inv-title">INVOICE<span class="ast">*</span></h1>
      <div class="inv-meta">
        <div><span class="lbl">Date</span></div>
        <div>${esc(fullDate(date))}</div>
        ${from && to ? `<div style="margin-top:8px"><span class="lbl">Period</span></div><div>From ${esc(mmdd(from))} to ${esc(mmdd(to))}</div>` : ''}
      </div>
    </div>

    <div class="inv-billed">
      <div class="inv-sec">Billed to</div>
      <div class="who">${esc(client?.billingName || client?.name || '')}</div>
      ${client?.billingAddress ? `<div class="addr">${esc(client.billingAddress)}</div>` : ''}
    </div>

    <table>
      <thead><tr><th>Item</th><th class="num">Price</th></tr></thead>
      <tbody>
        ${rows}
        <tr class="total-row">
          <td class="total-lbl">Total</td>
          <td class="num total-amt">${fmtUSD(total)}</td>
        </tr>
      </tbody>
    </table>

    <div class="inv-pay">
      <div class="inv-sec">Payment information</div>
      <div class="info">${esc(inv.paymentInfo || '')}</div>
    </div>

    <div class="inv-footer">
      <div class="signer">${esc(inv.issuerName || '')}</div>
      <div class="thanks">Thank you!</div>
    </div>
  </div>`
}

export default function Invoice({ db, goTo }) {
  const clients = db.clients.filter(c => c.active)
  const [clientId, setClientId] = useState(clients[0]?.id || '')
  const [date, setDate] = useState(today())
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [items, setItems] = useState([{ concept: 'Performance Services', amount: '' }])

  const client = db.clients.find(c => c.id === clientId)
  const data = { client, date, from, to, items, settings: db.settings }
  const ready = client && items.some(i => i.concept && Number(i.amount) > 0)

  const setItem = (i, patch) =>
    setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)))

  const download = () => {
    const w = window.open('', '_blank')
    if (!w) return alert('El navegador bloqueó la ventana. Permití pop-ups para descargar el PDF.')
    w.document.write(`<!doctype html><html><head>
      <meta charset="utf-8">
      <title>Invoice - ${esc(client?.name || '')} - ${esc(fullDate(date))}</title>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,800;1,500&family=Outfit:wght@400;500;600;700&display=swap" rel="stylesheet">
      <style>
        * { margin: 0; }
        @page { size: letter; margin: 0; }
        body { -webkit-print-color-adjust: exact; }
        ${INVOICE_CSS}
      </style>
    </head><body>${invoiceHtml(data)}
      <script>
        document.fonts.ready.then(() => setTimeout(() => { window.print() }, 200))
      <\/script>
    </body></html>`)
    w.document.close()
  }

  return (
    <>
      <div className="section-title">
        <h2>Generador de invoice</h2>
        <button className="btn" onClick={download} disabled={!ready}>Descargar PDF</button>
      </div>

      <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>
        Al apretar "Descargar PDF" se abre el diálogo de impresión: elegí <span className="strong">"Guardar como PDF"</span> como destino.
      </p>

      <div className="settle-grid">
        <div>
          <div className="form-card">
            <div className="form-grid">
              <Field label="Cliente">
                <select value={clientId} onChange={e => setClientId(e.target.value)}>
                  {clients.length === 0 && <option value="">— sin clientes —</option>}
                  {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Fecha del invoice">
                <input type="date" value={date} onChange={e => setDate(e.target.value)} />
              </Field>
            </div>
            <div className="form-grid" style={{ marginTop: 12 }}>
              <Field label="Período desde (opcional)">
                <input type="date" value={from} onChange={e => setFrom(e.target.value)} />
              </Field>
              <Field label="Período hasta">
                <input type="date" value={to} onChange={e => setTo(e.target.value)} />
              </Field>
            </div>

            <div className="field" style={{ marginTop: 14 }}><label>Conceptos</label></div>
            {items.map((it, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '2fr 120px 32px', gap: 8, marginBottom: 8 }}>
                <input value={it.concept} placeholder="Ej. Performance Services"
                  onChange={e => setItem(i, { concept: e.target.value })}
                  style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)', padding: '9px 10px', borderRadius: 2, fontFamily: 'inherit', fontSize: 14 }} />
                <input type="number" min="0" step="0.01" value={it.amount} placeholder="USD"
                  onChange={e => setItem(i, { amount: e.target.value })}
                  style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)', padding: '9px 10px', borderRadius: 2, fontFamily: 'inherit', fontSize: 14 }} />
                <button type="button" className="btn ghost" onClick={() => setItems(items.filter((_, j) => j !== i))}
                  disabled={items.length === 1}>✕</button>
              </div>
            ))}
            <button type="button" className="btn secondary sm"
              onClick={() => setItems([...items, { concept: '', amount: '' }])}>
              + Agregar concepto
            </button>
          </div>

          {client && !client.billingName && (
            <div className="card" style={{ borderColor: 'var(--red)', marginBottom: 14 }}>
              <span className="small">
                <span className="strong" style={{ color: 'var(--red)' }}>{client.name} no tiene razón social cargada.</span>{' '}
                Cargala una sola vez en su ficha y queda para siempre.{' '}
                <button className="btn secondary sm" style={{ marginLeft: 6 }} onClick={() => goTo('clients')}>
                  Ir a Clientes →
                </button>
              </span>
            </div>
          )}
        </div>

        <div>
          <div className="inv-sec" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 1.8, textTransform: 'uppercase', color: 'var(--text-dim)', marginBottom: 8 }}>
            Vista previa
          </div>
          <style>{INVOICE_CSS}</style>
          <div style={{ border: '1px solid var(--border)', boxShadow: '0 10px 40px rgba(0,0,0,0.08)', transform: 'scale(1)', transformOrigin: 'top left', background: '#fff' }}
            dangerouslySetInnerHTML={{ __html: invoiceHtml(data) }} />
        </div>
      </div>
    </>
  )
}
