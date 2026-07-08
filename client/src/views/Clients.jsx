import React, { useState } from 'react'
import { api } from '../api.js'
import { paymentNetUSD, paymentGrossUSD } from '../../../shared/settle.js'
import { fmtUSD, fmtMoney, fmtDate, today, thisMonth, monthLabel, nextMonthOf, CADENCES, cadenceLabel, partnerName } from '../util.js'
import { Field, PartnerSelect, MoneyFields, DeductionsEditor } from '../components/common.jsx'

const emptyForm = settings => ({
  name: '',
  currency: 'USD',
  amount: '',
  exchangeRate: '',
  deductions: [],
  receivedBy: settings.partners[0].id,
  startDate: today(),
  firstChargeMonth: nextMonthOf(today()),
  billingEvery: 1,
  billingName: '',
  billingAddress: ''
})

export default function Clients({ db, run }) {
  const [form, setForm] = useState(null)
  const [month, setMonth] = useState(thisMonth())
  const eurRate = db.settings.eurRate

  // Para clientes en EUR el neto se estima con la cotización global vigente
  const withRate = c => ({ ...c, exchangeRate: c.currency === 'EUR' ? eurRate : null })

  const setStartDate = startDate =>
    setForm({ ...form, startDate, firstChargeMonth: nextMonthOf(startDate) })

  const save = async () => {
    const payload = { ...form, amount: Number(form.amount), exchangeRate: null, billingEvery: Number(form.billingEvery) }
    const ok = await run(
      () => (form.id ? api.updateClient(payload) : api.createClient(payload)),
      form.id ? 'Cliente actualizado' : 'Cliente creado'
    )
    if (ok) setForm(null)
  }

  const remove = c => {
    if (!confirm(`¿Eliminar el cliente "${c.name}"?\nSus cobros "por cobrar" aún no recibidos se borran; lo ya cobrado o liquidado se conserva.`)) return
    run(() => api.deleteClient(c.id), 'Cliente eliminado')
  }

  const toggleActive = c =>
    run(() => api.updateClient({ ...c, active: !c.active }), c.active ? `${c.name} dado de baja` : `${c.name} reactivado`)

  const activeTotal = db.clients
    .filter(c => c.active && (Number(c.billingEvery) || 1) === 1)
    .reduce((s, c) => s + paymentNetUSD(withRate(c)), 0)

  return (
    <>
      <div className="section-title">
        <h2>Clientes</h2>
        {!form && <button className="btn" onClick={() => setForm(emptyForm(db.settings))}>+ Nuevo cliente</button>}
      </div>

      <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>
        El fee de cada cliente activo se genera como "por cobrar" desde su 1er cobro (mes vencido) y según su cadencia.
        Facturación mensual neta esperada (clientes mensuales): <span className="strong">{fmtUSD(activeTotal)}</span>
      </p>

      {form && (
        <div className="form-card">
          <div className="form-grid">
            <Field label="Nombre del cliente">
              <input value={form.name} placeholder="Ej. Pete, GB/BD"
                onChange={e => setForm({ ...form, name: e.target.value })} />
            </Field>
            <MoneyFields form={form} setForm={setForm} eurRate={eurRate} hideRate />
            <Field label="¿Quién lo recibe habitualmente?">
              <PartnerSelect settings={db.settings} value={form.receivedBy}
                onChange={v => setForm({ ...form, receivedBy: v })} />
            </Field>
            <Field label="Fecha de inicio">
              <input type="date" value={form.startDate || ''} onChange={e => setStartDate(e.target.value)} />
            </Field>
            <Field label={Number(form.billingEvery) === 0 ? 'Mes del cobro (único)' : '1er cobro (mes vencido)'}>
              <input type="month" value={form.firstChargeMonth || ''}
                onChange={e => setForm({ ...form, firstChargeMonth: e.target.value })} />
            </Field>
            <Field label="Cadencia de cobro">
              <select value={form.billingEvery} onChange={e => setForm({ ...form, billingEvery: e.target.value })}>
                {CADENCES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
          </div>

          <div className="form-grid" style={{ marginTop: 14 }}>
            <Field label="Razón social / LLC (para invoices)">
              <input value={form.billingName || ''} placeholder="Ej. GLOBAL REAL ESTATE INVESTMENTS LLC"
                onChange={e => setForm({ ...form, billingName: e.target.value })} />
            </Field>
            <Field label="Dirección de facturación">
              <textarea rows={2} value={form.billingAddress || ''} placeholder={'95 Merrick Way, Suite 300\nCoral Gables, FL 33134'}
                onChange={e => setForm({ ...form, billingAddress: e.target.value })} />
            </Field>
          </div>

          <DeductionsEditor
            deductions={form.deductions}
            onChange={d => setForm({ ...form, deductions: d })}
            payment={{ ...form, exchangeRate: eurRate }}
          />

          <div className="form-actions">
            <button className="btn" onClick={save}
              disabled={!form.name.trim() || !form.amount || Number(form.amount) <= 0 || (Number(form.billingEvery) === 0 && !form.firstChargeMonth)}>
              {form.id ? 'Guardar cambios' : 'Crear cliente'}
            </button>
            <button className="btn secondary" onClick={() => setForm(null)}>Cancelar</button>
            <span className="muted" style={{ marginLeft: 'auto', fontSize: 14 }}>
              Fee neto estimado: <span className="strong">
                {fmtUSD(paymentNetUSD({ ...form, amount: Number(form.amount) || 0, exchangeRate: eurRate, deductions: form.deductions.map(d => ({ ...d, value: Number(d.value) || 0 })) }))}
              </span>
            </span>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: '6px 12px' }}>
        {db.clients.length === 0 ? (
          <div className="empty">No hay clientes cargados. Creá el primero con su fee mensual y sus deducciones habituales.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th className="num">Fee</th>
                <th className="num">Neto est.</th>
                <th>Recibe</th>
                <th>Inicio</th>
                <th>1er cobro</th>
                <th>Cadencia</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {db.clients.map(c => (
                <tr key={c.id} style={c.active ? {} : { opacity: 0.55 }}>
                  <td>
                    <div className="strong">{c.name}</div>
                    {c.billingName && <div className="muted small">{c.billingName}</div>}
                  </td>
                  <td className="num">
                    {fmtMoney(c.amount, c.currency)}
                    {c.currency === 'EUR' && <div className="muted small">≈ {fmtUSD(paymentGrossUSD(withRate(c)))}</div>}
                  </td>
                  <td className="num strong">
                    {fmtUSD(paymentNetUSD(withRate(c)))}
                    {c.deductions?.length > 0 && (
                      <div className="muted small">{c.deductions.map(d => `${d.label || 'ded.'} ${d.type === 'percent' ? d.value + '%' : fmtUSD(d.value)}`).join(', ')}</div>
                    )}
                  </td>
                  <td>{partnerName(db.settings, c.receivedBy)}</td>
                  <td className="muted small">{c.startDate ? fmtDate(c.startDate) : '—'}</td>
                  <td className="muted small">{c.firstChargeMonth ? monthLabel(c.firstChargeMonth) : '—'}</td>
                  <td className="muted small">{cadenceLabel(c.billingEvery || 1)}</td>
                  <td>
                    <span className={`badge ${c.active ? 'settled' : 'inactive'}`}>
                      {c.active ? 'Activo' : 'De baja'}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="btn ghost sm" onClick={() => toggleActive(c)} title={c.active ? 'Dar de baja' : 'Reactivar'}>
                        {c.active ? '⏸' : '▶'}
                      </button>
                      <button className="btn ghost sm" title="Editar"
                        onClick={() => setForm({ ...c, amount: String(c.amount), exchangeRate: '', billingEvery: c.billingEvery || 1, deductions: (c.deductions || []).map(d => ({ ...d, value: String(d.value) })) })}>✎</button>
                      <button className="btn ghost sm" title="Eliminar" onClick={() => remove(c)}>🗑</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="section-title">
        <h2>Generar cobros de un mes</h2>
      </div>
      <div className="card" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="muted">El mes actual se genera solo al abrir la app. Para otro mes:</span>
        <input type="month" value={month} onChange={e => setMonth(e.target.value)}
          style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', color: 'var(--text)', padding: '8px 10px', borderRadius: 2, fontFamily: 'inherit' }} />
        <button className="btn secondary" onClick={() => run(() => api.generateClientPayments(month), `Cobros de ${monthLabel(month)} generados`)}>
          Generar
        </button>
      </div>
    </>
  )
}
