import React, { useState } from 'react'
import { api } from '../api.js'
import { paymentGrossUSD, paymentDeductionsUSD, paymentNetUSD } from '../../../shared/settle.js'
import { fmtUSD, fmtMoney, fmtDate, today, monthLabel, partnerName } from '../util.js'
import { Field, PartnerSelect, StatusBadge, MoneyFields, DeductionsEditor } from '../components/common.jsx'

const emptyForm = settings => ({
  date: today(),
  client: '',
  description: '',
  currency: 'USD',
  amount: '',
  exchangeRate: '',
  deductions: [],
  receivedBy: settings.partners[0].id
})

// Convierte un pago guardado al formato del formulario (números como strings)
const toForm = (p, extra = {}) => ({
  ...p,
  amount: String(p.amount),
  exchangeRate: p.exchangeRate ? String(p.exchangeRate) : '',
  deductions: (p.deductions || []).map(d => ({ ...d, value: String(d.value) })),
  ...extra
})

export default function Payments({ db, run }) {
  const [form, setForm] = useState(null) // null cerrado · {receiving:true} = registrar cobro
  const [monthFilter, setMonthFilter] = useState('all')
  const clients = [...new Set(db.payments.map(p => p.client).filter(Boolean))]

  const save = async () => {
    const payload = { ...form, amount: Number(form.amount), exchangeRate: Number(form.exchangeRate) || null }
    let action, msg
    if (form.receiving) { action = () => api.receivePayment(payload); msg = 'Cobro registrado' }
    else if (form.id) { action = () => api.updatePayment(payload); msg = 'Pago actualizado' }
    else { action = () => api.createPayment(payload); msg = 'Pago registrado' }
    const ok = await run(action, msg)
    if (ok) setForm(null)
  }

  const remove = p => {
    if (!confirm(`¿Eliminar el pago de ${p.client || 'este cliente'} por ${fmtMoney(p.amount, p.currency)}?`)) return
    run(() => api.deletePayment(p.id), 'Pago eliminado')
  }

  const unreceive = p => {
    if (!confirm(`¿Revertir el cobro de ${p.client}? Vuelve a "por cobrar" sin fecha.`)) return
    run(() => api.unreceivePayment(p.id), 'Cobro revertido')
  }

  const months = [...new Set(db.payments.map(p => p.month).filter(Boolean))].sort().reverse()
  let list = [...db.payments].sort((a, b) => (b.date || b.month + '-99').localeCompare(a.date || a.month + '-99'))
  if (monthFilter !== 'all') list = list.filter(p => p.month === monthFilter)

  return (
    <>
      <div className="section-title">
        <h2>Pagos que ingresan</h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select value={monthFilter} onChange={e => setMonthFilter(e.target.value)}
            style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)', padding: '8px 10px', borderRadius: 2, fontFamily: 'inherit' }}>
            <option value="all">Todos los meses</option>
            {months.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          {!form && <button className="btn" onClick={() => setForm(emptyForm(db.settings))}>+ Pago manual</button>}
        </div>
      </div>

      <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>
        Los fees de los clientes aparecen acá cada mes como <span className="badge expected">Por cobrar</span>.
        Cuando entra la plata, usá <span className="strong">Registrar cobro</span> para ponerle la fecha.
      </p>

      {form && (
        <div className="form-card">
          {form.receiving && (
            <p style={{ margin: '0 0 14px', fontFamily: 'var(--serif)', fontSize: 17, fontWeight: 700 }}>
              Registrar cobro de {form.client} · {monthLabel(form.month)}
            </p>
          )}
          <div className="form-grid">
            <Field label={form.receiving ? 'Fecha en que entró la plata' : 'Fecha de ingreso'}>
              <input type="date" value={form.date || ''} onChange={e => setForm({ ...form, date: e.target.value })} />
            </Field>
            {!form.receiving && (
              <Field label="Cliente">
                <input list="clients" value={form.client} placeholder="Nombre del cliente"
                  onChange={e => setForm({ ...form, client: e.target.value })} />
                <datalist id="clients">{clients.map(c => <option key={c} value={c} />)}</datalist>
              </Field>
            )}
            <Field label="Detalle (opcional)">
              <input value={form.description} placeholder="Ej. Fee mensual julio"
                onChange={e => setForm({ ...form, description: e.target.value })} />
            </Field>
            <MoneyFields form={form} setForm={setForm} eurRate={db.settings.eurRate} />
            <Field label="¿Quién lo recibe?">
              <PartnerSelect settings={db.settings} value={form.receivedBy}
                onChange={v => setForm({ ...form, receivedBy: v })} />
            </Field>
          </div>

          <DeductionsEditor
            deductions={form.deductions}
            onChange={d => setForm({ ...form, deductions: d })}
            payment={form}
          />

          <div className="form-actions">
            <button className="btn" onClick={save}
              disabled={((form.receiving || form.status !== 'expected') && !form.date) || !form.amount || Number(form.amount) <= 0 || (form.currency === 'EUR' && !Number(form.exchangeRate))}>
              {form.receiving ? 'Confirmar cobro' : form.id ? 'Guardar cambios' : 'Registrar pago'}
            </button>
            <button className="btn secondary" onClick={() => setForm(null)}>Cancelar</button>
            <span className="muted" style={{ marginLeft: 'auto', fontSize: 14 }}>
              Neto en USD: <span className="strong">
                {fmtUSD(paymentNetUSD({ ...form, amount: Number(form.amount) || 0, exchangeRate: Number(form.exchangeRate) || 1, deductions: form.deductions.map(d => ({ ...d, value: Number(d.value) || 0 })) }))}
              </span>
            </span>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: '6px 12px' }}>
        {list.length === 0 ? (
          <div className="empty">No hay pagos en este mes. Los fees de clientes activos se generan solos; también podés cargar un pago manual.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Mes</th>
                <th>Cobrado</th>
                <th>Cliente / Detalle</th>
                <th>Recibe</th>
                <th className="num">Bruto</th>
                <th className="num">Deducciones</th>
                <th className="num">Neto USD</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map(p => (
                <tr key={p.id}>
                  <td className="muted small">{monthLabel(p.month)}</td>
                  <td className="muted small">{p.date ? fmtDate(p.date) : '—'}</td>
                  <td>
                    <div className="strong">{p.client || '—'}</div>
                    {p.description && <div className="muted small">{p.description}</div>}
                  </td>
                  <td>{partnerName(db.settings, p.receivedBy)}</td>
                  <td className="num">
                    {fmtMoney(p.amount, p.currency)}
                    {p.currency === 'EUR' && (
                      <div className="muted small">TC {p.exchangeRate} → {fmtUSD(paymentGrossUSD(p))}</div>
                    )}
                  </td>
                  <td className="num" style={{ color: 'var(--red)' }}>
                    {paymentDeductionsUSD(p) > 0 ? `-${fmtUSD(paymentDeductionsUSD(p))}` : '—'}
                    {p.deductions?.length > 0 && (
                      <div className="muted small">{p.deductions.map(d => d.label || 'deducción').join(', ')}</div>
                    )}
                  </td>
                  <td className="num strong">{fmtUSD(paymentNetUSD(p))}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td>
                    <div className="row-actions">
                      {p.status === 'expected' && (
                        <>
                          <button className="btn sm" onClick={() => setForm(toForm(p, { receiving: true, date: today() }))}>
                            Registrar cobro
                          </button>
                          <button className="btn ghost sm" title="Editar" onClick={() => setForm(toForm(p))}>✎</button>
                          <button className="btn ghost sm" title="Eliminar" onClick={() => remove(p)}>🗑</button>
                        </>
                      )}
                      {p.status === 'pending' && (
                        <>
                          {p.clientId && (
                            <button className="btn ghost sm" title="Revertir cobro (vuelve a por cobrar)" onClick={() => unreceive(p)}>↩</button>
                          )}
                          <button className="btn ghost sm" title="Editar" onClick={() => setForm(toForm(p))}>✎</button>
                          <button className="btn ghost sm" title="Eliminar" onClick={() => remove(p)}>🗑</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}
