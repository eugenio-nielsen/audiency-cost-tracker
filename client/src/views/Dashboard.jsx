import React from 'react'
import { computeSettlement, paymentNetUSD, expenseUSD } from '../../../shared/settle.js'
import { fmtUSD, fmtDate, monthLabel, partnerName } from '../util.js'
import { StatusBadge } from '../components/common.jsx'

export default function Dashboard({ db, goTo }) {
  const pendingPayments = db.payments.filter(p => p.status === 'pending')
  const pendingExpenses = db.expenses.filter(e => e.status === 'pending')
  const expectedPayments = db.payments.filter(p => p.status === 'expected')
  const expectedTotal = expectedPayments.reduce((s, p) => s + paymentNetUSD(p), 0)
  const preview = computeSettlement(pendingPayments, pendingExpenses, db.settings)

  // Los pagos "por cobrar" no tienen fecha todavía: ordenar por fecha o mes
  const sortKey = p => p.date || `${p.month || ''}-99`
  const recentPayments = [...db.payments].sort((a, b) => sortKey(b).localeCompare(sortKey(a))).slice(0, 5)
  const recentExpenses = [...db.expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)

  return (
    <>
      <div className="grid-stats">
        <div className="stat red link" onClick={() => goTo('payments')} title="Ver pagos">
          <div className="label">Por cobrar</div>
          <div className="value">{fmtUSD(expectedTotal)}</div>
          <div className="detail">{expectedPayments.length} fee(s) esperando fecha de cobro</div>
        </div>
        <div className="stat green link" onClick={() => goTo('payments')} title="Ver pagos">
          <div className="label">Cobrado sin liquidar</div>
          <div className="value">{fmtUSD(preview.totals.net)}</div>
          <div className="detail">{pendingPayments.length} pago(s) · neto después de deducciones</div>
        </div>
        <div className="stat red link" onClick={() => goTo('expenses')} title="Ver costos y gastos">
          <div className="label">Costos y gastos pendientes</div>
          <div className="value">{fmtUSD(preview.totals.expenses)}</div>
          <div className="detail">{pendingExpenses.length} ítem(s) sin liquidar</div>
        </div>
        <div className="stat accent link" onClick={() => goTo('settlements')} title="Ver liquidaciones">
          <div className="label">Ganancia a repartir</div>
          <div className="value">{fmtUSD(preview.profit)}</div>
          <div className="detail">
            {db.settings.partners.map((p, i) =>
              `${p.name}: ${fmtUSD(preview.per[i].share)}`
            ).join(' · ')}
          </div>
        </div>
        <div className="stat link" onClick={() => goTo('settlements')} title="Ver liquidaciones">
          <div className="label">Si liquidan hoy</div>
          <div className="value" style={{ fontSize: 17 }}>
            {preview.transfer
              ? `${preview.transfer.from} → ${preview.transfer.to}`
              : 'Sin transferencia'}
          </div>
          <div className="detail">
            {preview.transfer ? `Transferir ${fmtUSD(preview.transfer.amount)}` : 'Las cuentas están equilibradas'}
          </div>
        </div>
      </div>

      {(pendingPayments.length > 0 || pendingExpenses.length > 0) && (
        <div style={{ marginTop: 16 }}>
          <button className="btn" onClick={() => goTo('settlements')}>
            Ir a liquidar →
          </button>
        </div>
      )}

      <div className="section-title">
        <h2>Últimos pagos</h2>
        <span className="hint">los 5 más recientes</span>
      </div>
      <div className="card" style={{ padding: '6px 12px' }}>
        {recentPayments.length === 0 ? (
          <div className="empty">Todavía no hay pagos cargados. Empezá desde la pestaña Pagos.</div>
        ) : (
          <table>
            <tbody>
              {recentPayments.map(p => (
                <tr key={p.id}>
                  <td className="muted small" style={{ width: 90 }}>{p.date ? fmtDate(p.date) : monthLabel(p.month)}</td>
                  <td><span className="strong">{p.client || p.description || 'Pago'}</span></td>
                  <td className="muted small">Recibe {partnerName(db.settings, p.receivedBy)}</td>
                  <td className="num strong">{fmtUSD(paymentNetUSD(p))}</td>
                  <td style={{ width: 100, textAlign: 'right' }}><StatusBadge status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="section-title">
        <h2>Últimos costos y gastos</h2>
        <span className="hint">los 5 más recientes</span>
      </div>
      <div className="card" style={{ padding: '6px 12px' }}>
        {recentExpenses.length === 0 ? (
          <div className="empty">Sin gastos registrados. Cargá costos fijos o gastos variables.</div>
        ) : (
          <table>
            <tbody>
              {recentExpenses.map(e => (
                <tr key={e.id}>
                  <td className="muted small" style={{ width: 90 }}>{fmtDate(e.date)}</td>
                  <td><span className="strong">{e.name}</span></td>
                  <td className="muted small">Paga {partnerName(db.settings, e.paidBy)}</td>
                  <td className="num strong" style={{ color: 'var(--red)' }}>-{fmtUSD(expenseUSD(e))}</td>
                  <td style={{ width: 100, textAlign: 'right' }}><StatusBadge status={e.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}
