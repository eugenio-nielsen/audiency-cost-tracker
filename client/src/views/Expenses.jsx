import React, { useState } from 'react'
import { api } from '../api.js'
import { expenseUSD } from '../../../shared/settle.js'
import { fmtUSD, fmtMoney, fmtDate, today, partnerName } from '../util.js'
import { Field, PartnerSelect, StatusBadge, MoneyFields } from '../components/common.jsx'

const emptyForm = settings => ({
  date: today(),
  name: '',
  type: 'variable',
  currency: 'USD',
  amount: '',
  exchangeRate: '',
  paidBy: settings.partners[0].id
})

export default function Expenses({ db, run }) {
  const [form, setForm] = useState(null)
  const [filter, setFilter] = useState('all')

  const save = async () => {
    const payload = { ...form, amount: Number(form.amount), exchangeRate: Number(form.exchangeRate) || null }
    const ok = await run(
      () => (form.id ? api.updateExpense(payload) : api.createExpense(payload)),
      form.id ? 'Gasto actualizado' : 'Gasto registrado'
    )
    if (ok) setForm(null)
  }

  const remove = e => {
    if (!confirm(`¿Eliminar "${e.name}" por ${fmtMoney(e.amount, e.currency)}?`)) return
    run(() => api.deleteExpense(e.id), 'Gasto eliminado')
  }

  let list = [...db.expenses].sort((a, b) => b.date.localeCompare(a.date))
  if (filter === 'pending') list = list.filter(e => e.status === 'pending')
  if (filter === 'fixed') list = list.filter(e => e.type === 'fixed')
  if (filter === 'variable') list = list.filter(e => e.type === 'variable')

  return (
    <>
      <div className="section-title">
        <h2>Costos y gastos</h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select value={filter} onChange={e => setFilter(e.target.value)}
            style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)', padding: '7px 10px', borderRadius: 8, fontFamily: 'inherit' }}>
            <option value="all">Todos</option>
            <option value="pending">Pendientes</option>
            <option value="fixed">Costos fijos</option>
            <option value="variable">Gastos variables</option>
          </select>
          {!form && <button className="btn" onClick={() => setForm(emptyForm(db.settings))}>+ Nuevo gasto</button>}
        </div>
      </div>

      {form && (
        <div className="form-card">
          <div className="form-grid">
            <Field label="Fecha">
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label="Concepto">
              <input value={form.name} placeholder="Ej. Publicidad Meta, freelance diseño"
                onChange={e => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Tipo">
              <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                <option value="variable">Gasto variable</option>
                <option value="fixed">Costo fijo (puntual)</option>
              </select>
            </Field>
            <MoneyFields form={form} setForm={setForm} eurRate={db.settings.eurRate} />
            <Field label="¿Quién lo paga?">
              <PartnerSelect settings={db.settings} value={form.paidBy}
                onChange={v => setForm({ ...form, paidBy: v })} />
            </Field>
          </div>
          <div className="form-actions">
            <button className="btn" onClick={save}
              disabled={!form.name.trim() || !form.amount || Number(form.amount) <= 0 || (form.currency === 'EUR' && !Number(form.exchangeRate))}>
              {form.id ? 'Guardar cambios' : 'Registrar gasto'}
            </button>
            <button className="btn secondary" onClick={() => setForm(null)}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: '6px 12px' }}>
        {list.length === 0 ? (
          <div className="empty">No hay gastos para mostrar. Los costos fijos mensuales se generan solos desde sus plantillas.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>Tipo</th>
                <th>Paga</th>
                <th className="num">Monto USD</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map(e => (
                <tr key={e.id}>
                  <td className="muted small">{fmtDate(e.date)}</td>
                  <td className="strong">{e.name}</td>
                  <td>
                    <span className={`badge ${e.type}`}>{e.type === 'fixed' ? 'Fijo' : 'Variable'}</span>
                  </td>
                  <td>{partnerName(db.settings, e.paidBy)}</td>
                  <td className="num strong" style={{ color: 'var(--red)' }}>
                    -{fmtUSD(expenseUSD(e))}
                    {e.currency === 'EUR' && <div className="muted small">{fmtMoney(e.amount, 'EUR')} · TC {e.exchangeRate}</div>}
                  </td>
                  <td><StatusBadge status={e.status} /></td>
                  <td>
                    {e.status === 'pending' && (
                      <div className="row-actions">
                        <button className="btn ghost sm" title="Editar"
                          onClick={() => setForm({ ...e, amount: String(e.amount), exchangeRate: e.exchangeRate ? String(e.exchangeRate) : '' })}>✎</button>
                        <button className="btn ghost sm" title="Eliminar" onClick={() => remove(e)}>🗑</button>
                      </div>
                    )}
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
