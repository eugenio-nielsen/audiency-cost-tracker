import React, { useState } from 'react'
import { api } from '../api.js'
import { Field } from '../components/common.jsx'

export default function Settings({ db, run }) {
  const [names, setNames] = useState(db.settings.partners.map(p => p.name))
  const [split, setSplit] = useState(db.settings.split.map(String))
  const [eurRate, setEurRate] = useState(String(db.settings.eurRate || 1.14))
  const [issuerName, setIssuerName] = useState(db.settings.invoice?.issuerName || '')
  const [paymentInfo, setPaymentInfo] = useState(db.settings.invoice?.paymentInfo || '')

  const splitOk = Math.abs((Number(split[0]) || 0) + (Number(split[1]) || 0) - 100) < 0.01
  const rateOk = Number(eurRate) > 0

  const save = () => {
    run(() => api.saveSettings({
      partners: db.settings.partners.map((p, i) => ({ id: p.id, name: names[i] })),
      split: split.map(Number),
      eurRate: Number(eurRate),
      invoice: { issuerName, paymentInfo }
    }), 'Configuración guardada')
  }

  return (
    <>
      <div className="section-title"><h2>Configuración</h2></div>
      <div className="card" style={{ maxWidth: 520 }}>
        <div className="form-grid">
          {db.settings.partners.map((p, i) => (
            <Field key={p.id} label={`Socio ${i + 1}`}>
              <input value={names[i]}
                onChange={e => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} />
            </Field>
          ))}
        </div>
        <div className="form-grid" style={{ marginTop: 12 }}>
          {db.settings.partners.map((p, i) => (
            <Field key={p.id} label={`% de ${names[i] || `Socio ${i + 1}`}`}>
              <input type="number" min="0" max="100" step="0.5" value={split[i]}
                onChange={e => setSplit(split.map((s, j) => (j === i ? e.target.value : s)))} />
            </Field>
          ))}
        </div>
        {!splitOk && <p className="form-error">Los porcentajes deben sumar 100.</p>}
        <div className="form-grid" style={{ marginTop: 12 }}>
          <Field label="Valor del EUR (USD por 1 EUR)">
            <input type="number" min="0" step="0.0001" value={eurRate}
              onChange={e => setEurRate(e.target.value)} />
          </Field>
        </div>
        <p className="muted small" style={{ marginTop: 6 }}>
          Esta cotización se usa para los cobros y costos fijos en EUR que se generen de acá en adelante.
          Lo ya generado y las liquidaciones anteriores conservan la cotización con la que se crearon.
        </p>
        {!rateOk && <p className="form-error">La cotización debe ser mayor a 0.</p>}

        <h3 style={{ fontFamily: 'var(--serif)', fontSize: 16, margin: '22px 0 10px' }}>Datos para invoices</h3>
        <div className="form-grid">
          <Field label="Nombre del emisor (firma del invoice)">
            <input value={issuerName} onChange={e => setIssuerName(e.target.value)} />
          </Field>
        </div>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <Field label="Payment information (datos bancarios)">
            <textarea rows={6} value={paymentInfo} onChange={e => setPaymentInfo(e.target.value)}
              style={{ fontFamily: 'inherit', resize: 'vertical' }} />
          </Field>
        </div>

        <div className="form-actions">
          <button className="btn" onClick={save} disabled={!splitOk || !rateOk || names.some(n => !n.trim())}>
            Guardar
          </button>
        </div>
        <p className="muted small" style={{ marginTop: 16 }}>
          Los datos se guardan en el archivo <code>data/db.json</code> del proyecto.
          Hacé una copia de ese archivo para tener backup.
        </p>
      </div>
    </>
  )
}
