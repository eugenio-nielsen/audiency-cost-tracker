import React, { useState } from 'react'
import { api } from '../api.js'
import { expenseUSD } from '../../../shared/settle.js'
import { fmtUSD, fmtMoney, thisMonth, partnerName } from '../util.js'
import { Field, PartnerSelect, MoneyFields } from '../components/common.jsx'

const emptyForm = settings => ({
  name: '',
  currency: 'USD',
  amount: '',
  exchangeRate: '',
  paidBy: settings.partners[0].id,
  dayOfMonth: 1,
  active: true
})

export default function FixedCosts({ db, run }) {
  const [form, setForm] = useState(null)
  const [month, setMonth] = useState(thisMonth())
  const eurRate = db.settings.eurRate
  // Las plantillas en EUR se estiman con la cotización global vigente
  const withRate = t => ({ ...t, exchangeRate: t.currency === 'EUR' ? eurRate : null })

  const save = async () => {
    const payload = { ...form, amount: Number(form.amount), exchangeRate: null }
    const ok = await run(
      () => (form.id ? api.updateFixedCost(payload) : api.createFixedCost(payload)),
      form.id ? 'Costo fijo actualizado' : 'Costo fijo creado'
    )
    if (ok) setForm(null)
  }

  const remove = t => {
    if (!confirm(`¿Eliminar la plantilla "${t.name}"? Las instancias ya generadas no se borran.`)) return
    run(() => api.deleteFixedCost(t.id), 'Plantilla eliminada')
  }

  const toggleActive = t => run(() => api.updateFixedCost({ ...t, active: !t.active }))

  const monthlyTotal = db.fixedCostTemplates
    .filter(t => t.active)
    .reduce((s, t) => s + expenseUSD(withRate(t)), 0)

  return (
    <>
      <div className="section-title">
        <h2>Plantillas de costos fijos mensuales</h2>
        {!form && <button className="btn" onClick={() => setForm(emptyForm(db.settings))}>+ Nuevo costo fijo</button>}
      </div>

      <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>
        Cada mes el sistema genera automáticamente estos costos en "Costos y Gastos".
        Total mensual activo: <span className="strong" style={{ color: 'var(--red)' }}>{fmtUSD(monthlyTotal)}</span>
      </p>

      {form && (
        <div className="form-card">
          <div className="form-grid">
            <Field label="Nombre">
              <input value={form.name} placeholder="Ej. Adobe, hosting, sueldo editor"
                onChange={e => setForm({ ...form, name: e.target.value })} />
            </Field>
            <MoneyFields form={form} setForm={setForm} eurRate={eurRate} hideRate />
            <Field label="¿Quién lo paga?">
              <PartnerSelect settings={db.settings} value={form.paidBy}
                onChange={v => setForm({ ...form, paidBy: v })} />
            </Field>
            <Field label="Día del mes en que se paga">
              <input type="number" min="1" max="28" value={form.dayOfMonth}
                onChange={e => setForm({ ...form, dayOfMonth: e.target.value })} />
            </Field>
          </div>
          <div className="form-actions">
            <button className="btn" onClick={save}
              disabled={!form.name.trim() || !form.amount || Number(form.amount) <= 0}>
              {form.id ? 'Guardar cambios' : 'Crear costo fijo'}
            </button>
            <button className="btn secondary" onClick={() => setForm(null)}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: '6px 12px' }}>
        {db.fixedCostTemplates.length === 0 ? (
          <div className="empty">No hay costos fijos definidos. Creá el primero: suscripciones, sueldos, herramientas, etc.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th className="num">Monto</th>
                <th>Paga</th>
                <th>Día</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {db.fixedCostTemplates.map(t => (
                <tr key={t.id}>
                  <td className="strong">{t.name}</td>
                  <td className="num">
                    {fmtMoney(t.amount, t.currency)}
                    {t.currency === 'EUR' && <div className="muted small">≈ {fmtUSD(expenseUSD(withRate(t)))}</div>}
                  </td>
                  <td>{partnerName(db.settings, t.paidBy)}</td>
                  <td className="muted">{t.dayOfMonth}</td>
                  <td>
                    <span className={`badge ${t.active ? 'settled' : 'inactive'}`}>
                      {t.active ? 'Activo' : 'Pausado'}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="btn ghost sm" onClick={() => toggleActive(t)} title={t.active ? 'Pausar' : 'Activar'}>
                        {t.active ? '⏸' : '▶'}
                      </button>
                      <button className="btn ghost sm" title="Editar"
                        onClick={() => setForm({ ...t, amount: String(t.amount), exchangeRate: t.exchangeRate ? String(t.exchangeRate) : '' })}>✎</button>
                      <button className="btn ghost sm" title="Eliminar" onClick={() => remove(t)}>🗑</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="section-title">
        <h2>Generar instancias de un mes</h2>
      </div>
      <div className="card" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="muted">El mes actual se genera solo al abrir la app. Para otro mes:</span>
        <input type="month" value={month} onChange={e => setMonth(e.target.value)}
          style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', color: 'var(--text)', padding: '8px 10px', borderRadius: 8, fontFamily: 'inherit' }} />
        <button className="btn secondary" onClick={() => run(() => api.generateFixedCosts(month), `Costos fijos de ${month} generados`)}>
          Generar
        </button>
      </div>
    </>
  )
}
