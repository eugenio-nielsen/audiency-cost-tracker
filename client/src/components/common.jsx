import React from 'react'
import { deductionUSD, paymentGrossUSD, round2 } from '../../../shared/settle.js'
import { fmtUSD } from '../util.js'

export function Field({ label, children }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  )
}

export function PartnerSelect({ settings, value, onChange }) {
  return (
    <select value={value || ''} onChange={e => onChange(e.target.value)}>
      {settings.partners.map(p => (
        <option key={p.id} value={p.id}>{p.name}</option>
      ))}
    </select>
  )
}

export function StatusBadge({ status }) {
  if (status === 'settled') return <span className="badge settled">Liquidado</span>
  if (status === 'expected') return <span className="badge expected">Por cobrar</span>
  return <span className="badge pending">Por liquidar</span>
}

// Campos de moneda: USD directo, o EUR + tipo de cambio a USD.
// `eurRate` (cotización global de Configuración) precarga el TC al elegir EUR.
// `hideRate` lo oculta del todo: el TC se toma de la cotización global al
// momento de generar cada cobro/costo (plantillas de clientes y costos fijos).
export function MoneyFields({ form, setForm, eurRate, hideRate }) {
  const setCurrency = currency => {
    const next = { ...form, currency }
    if (currency === 'EUR' && !next.exchangeRate && eurRate) next.exchangeRate = String(eurRate)
    setForm(next)
  }
  return (
    <>
      <Field label="Moneda">
        <select value={form.currency} onChange={e => setCurrency(e.target.value)}>
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
        </select>
      </Field>
      <Field label={`Monto (${form.currency})`}>
        <input type="number" step="0.01" min="0" value={form.amount}
          onChange={e => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
      </Field>
      {form.currency === 'EUR' && !hideRate && (
        <Field label="Tipo de cambio (USD por 1 EUR)">
          <input type="number" step="0.0001" min="0" value={form.exchangeRate || ''}
            onChange={e => setForm({ ...form, exchangeRate: e.target.value })} placeholder={eurRate ? String(eurRate) : '1.14'} />
        </Field>
      )}
      {form.currency === 'EUR' && hideRate && (
        <Field label="Tipo de cambio">
          <div className="muted" style={{ padding: '10px 0', fontSize: 13 }}>
            Global: {eurRate} — se toma el vigente al generar cada cobro
          </div>
        </Field>
      )}
    </>
  )
}

// Editor de deducciones múltiples (impuestos, comisiones, fees)
export function DeductionsEditor({ deductions, onChange, payment }) {
  const gross = paymentGrossUSD(payment)

  const update = (i, patch) => {
    const next = deductions.map((d, j) => (j === i ? { ...d, ...patch } : d))
    onChange(next)
  }

  return (
    <div style={{ marginTop: 14 }}>
      <div className="field"><label>Deducciones (impuestos, comisiones, fees)</label></div>
      {deductions.map((d, i) => (
        <div className="ded-row" key={i}>
          <input placeholder="Concepto (ej. Fee PayPal)" value={d.label}
            onChange={e => update(i, { label: e.target.value })}
            style={inputStyle} />
          <select value={d.type} onChange={e => update(i, { type: e.target.value })} style={inputStyle}>
            <option value="percent">% del bruto</option>
            <option value="fixed">USD fijo</option>
          </select>
          <input type="number" step="0.01" min="0" placeholder={d.type === 'percent' ? '%' : 'USD'}
            value={d.value} onChange={e => update(i, { value: e.target.value })} style={inputStyle} />
          <div className="ded-amount">-{fmtUSD(deductionUSD({ ...d, value: Number(d.value) || 0 }, gross))}</div>
          <button type="button" className="btn ghost" onClick={() => onChange(deductions.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <button type="button" className="btn secondary sm"
        onClick={() => onChange([...deductions, { label: '', type: 'percent', value: '' }])}>
        + Agregar deducción
      </button>
      {deductions.length > 0 && (
        <span className="muted small" style={{ marginLeft: 10 }}>
          Total deducciones: -{fmtUSD(round2(deductions.reduce((s, d) => s + deductionUSD({ ...d, value: Number(d.value) || 0 }, gross), 0)))}
        </span>
      )}
    </div>
  )
}

const inputStyle = {
  width: '100%', background: 'var(--card)', border: '1px solid var(--border)',
  color: 'var(--text)', padding: '8px 10px', borderRadius: 8, fontSize: 13, fontFamily: 'inherit'
}
