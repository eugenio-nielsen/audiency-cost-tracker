import React, { useState, useMemo, useEffect } from 'react'
import { api } from '../api.js'
import { computeSettlement, paymentNetUSD, expenseUSD } from '../../../shared/settle.js'
import { fmtUSD, fmtDate, thisMonth, monthLabel, partnerName } from '../util.js'

// Panel con el detalle del cálculo de una liquidación (preview o histórica)
function CalcPanel({ calc }) {
  return (
    <div>
      <div className="calc-line"><span>Ingresos brutos</span><span>{fmtUSD(calc.totals.gross)}</span></div>
      <div className="calc-line"><span>Deducciones (impuestos/fees)</span><span className="neg">-{fmtUSD(calc.totals.deductions)}</span></div>
      <div className="calc-line"><span>Ingresos netos</span><span className="pos">{fmtUSD(calc.totals.net)}</span></div>
      <div className="calc-line"><span>Costos y gastos</span><span className="neg">-{fmtUSD(calc.totals.expenses)}</span></div>
      <div className="calc-line total"><span>Ganancia a repartir</span><span>{fmtUSD(calc.profit)}</span></div>

      {calc.per.map(x => (
        <div key={x.partnerId} style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--border)' }}>
          <div className="calc-line"><span className="strong">{x.name} ({x.sharePct}%)</span><span className="strong">{fmtUSD(x.share)}</span></div>
          <div className="calc-line small muted"><span>Recibió en su cuenta</span><span>{fmtUSD(x.received)}</span></div>
          <div className="calc-line small muted"><span>Pagó de costos</span><span>-{fmtUSD(x.paid)}</span></div>
        </div>
      ))}

      {calc.transfer ? (
        <div className="transfer-box">
          <div className="who">{calc.transfer.from} le transfiere a {calc.transfer.to}</div>
          <div className="amt">{fmtUSD(calc.transfer.amount)}</div>
        </div>
      ) : (
        <div className="transfer-box balanced">
          <div className="who">Cuentas equilibradas: no hace falta transferencia</div>
        </div>
      )}
    </div>
  )
}

function NewSettlement({ db, run, onDone }) {
  const pendingPayments = db.payments.filter(p => p.status === 'pending')
  const pendingExpenses = db.expenses.filter(e => e.status === 'pending')

  const [month, setMonth] = useState(thisMonth())
  const [payIds, setPayIds] = useState(new Set())
  const [expIds, setExpIds] = useState(new Set())
  const [note, setNote] = useState('')

  // Al elegir el mes se preseleccionan sus pagos cobrados y gastos pendientes;
  // lo de otros meses queda visible para sumarlo a mano si hace falta.
  useEffect(() => {
    setPayIds(new Set(pendingPayments.filter(p => p.month === month).map(p => p.id)))
    setExpIds(new Set(pendingExpenses.filter(e => (e.date || '').slice(0, 7) === month).map(e => e.id)))
  }, [month])

  const toggle = (set, setSet, id) => {
    const next = new Set(set)
    next.has(id) ? next.delete(id) : next.add(id)
    setSet(next)
  }

  const selPays = pendingPayments.filter(p => payIds.has(p.id))
  const selExps = pendingExpenses.filter(e => expIds.has(e.id))
  const calc = useMemo(
    () => computeSettlement(selPays, selExps, db.settings),
    [payIds, expIds, db]
  )

  const confirmSettle = async () => {
    const t = calc.transfer
      ? `${calc.transfer.from} → ${calc.transfer.to}: ${fmtUSD(calc.transfer.amount)}`
      : 'sin transferencia'
    if (!confirm(`Liquidación de ${monthLabel(month)}: ${selPays.length} pago(s) y ${selExps.length} gasto(s).\nGanancia: ${fmtUSD(calc.profit)} (${t}).\n\n¿Confirmar liquidación?`)) return
    const ok = await run(
      () => api.createSettlement({ paymentIds: [...payIds], expenseIds: [...expIds], note, month }),
      'Liquidación creada'
    )
    if (ok) onDone()
  }

  return (
    <div className="settle-grid">
      <div>
        <div className="card" style={{ marginBottom: 14, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="strong" style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>Mes a liquidar</span>
          <input type="month" value={month} onChange={e => setMonth(e.target.value)}
            style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', color: 'var(--text)', padding: '8px 10px', borderRadius: 2, fontFamily: 'inherit' }} />
          <span className="muted small">Se preseleccionan los cobros y gastos de {monthLabel(month)}. Podés sumar o sacar ítems de otros meses abajo.</span>
        </div>

        <div className="card" style={{ padding: '10px 6px', marginBottom: 14 }}>
          <div className="section-title" style={{ margin: '4px 12px 8px' }}>
            <h2>Pagos cobrados a incluir</h2>
            <span className="hint">{selPays.length} de {pendingPayments.length}</span>
          </div>
          {pendingPayments.length === 0 && <div className="empty">No hay pagos cobrados sin liquidar. Los "por cobrar" no entran hasta registrar su fecha de cobro.</div>}
          {pendingPayments.map(p => (
            <label className="check-row" key={p.id} style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={payIds.has(p.id)} onChange={() => toggle(payIds, setPayIds, p.id)} />
              <div className="grow">
                <span className="strong">{p.client || p.description || 'Pago'}</span>
                <span className="muted small"> · {monthLabel(p.month)} · cobrado {fmtDate(p.date)} · recibe {partnerName(db.settings, p.receivedBy)}</span>
              </div>
              <span className="strong">{fmtUSD(paymentNetUSD(p))}</span>
            </label>
          ))}
        </div>

        <div className="card" style={{ padding: '10px 6px' }}>
          <div className="section-title" style={{ margin: '4px 12px 8px' }}>
            <h2>Costos y gastos a incluir</h2>
            <span className="hint">{selExps.length} de {pendingExpenses.length}</span>
          </div>
          {pendingExpenses.length === 0 && <div className="empty">No hay gastos pendientes.</div>}
          {pendingExpenses.map(e => (
            <label className="check-row" key={e.id} style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={expIds.has(e.id)} onChange={() => toggle(expIds, setExpIds, e.id)} />
              <div className="grow">
                <span className="strong">{e.name}</span>
                <span className="muted small"> · {fmtDate(e.date)} · paga {partnerName(db.settings, e.paidBy)}</span>
              </div>
              <span className="strong" style={{ color: 'var(--red)' }}>-{fmtUSD(expenseUSD(e))}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Cálculo de la liquidación</h2>
        <CalcPanel calc={calc} />
        <div className="field" style={{ marginTop: 14 }}>
          <label>Nota (opcional)</label>
          <input value={note} placeholder="Ej. Corte primera quincena julio" onChange={e => setNote(e.target.value)} />
        </div>
        <div className="form-actions">
          <button className="btn" onClick={confirmSettle} disabled={selPays.length === 0 && selExps.length === 0}>
            Confirmar liquidación
          </button>
          <button className="btn secondary" onClick={onDone}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}

export default function Settlements({ db, run }) {
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState(null)

  const pendingCount = db.payments.filter(p => p.status === 'pending').length +
    db.expenses.filter(e => e.status === 'pending').length

  const annul = s => {
    if (!confirm(`¿Anular la liquidación #${s.number} del ${fmtDate(s.date)}?\nLos pagos y gastos incluidos vuelven a estado pendiente.`)) return
    run(() => api.annulSettlement(s.id), 'Liquidación anulada')
  }

  if (creating) {
    return (
      <>
        <div className="section-title"><h2>Nueva liquidación</h2></div>
        <NewSettlement db={db} run={run} onDone={() => setCreating(false)} />
      </>
    )
  }

  const sorted = [...db.settlements].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return (
    <>
      <div className="section-title">
        <h2>Liquidaciones</h2>
        <button className="btn" onClick={() => setCreating(true)} disabled={pendingCount === 0}>
          + Nueva liquidación {pendingCount > 0 ? `(${pendingCount} ítems pendientes)` : ''}
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="card"><div className="empty">
          Todavía no hicieron ninguna liquidación. Cuando haya pagos ingresados, creá un corte para dividir la ganancia.
        </div></div>
      ) : (
        sorted.map(s => {
          const pays = db.payments.filter(p => s.paymentIds.includes(p.id))
          const exps = db.expenses.filter(e => s.expenseIds.includes(e.id))
          return (
            <div className="card settlement-card" key={s.id}>
              <div className="settlement-head" onClick={() => setOpenId(openId === s.id ? null : s.id)}>
                <div>
                  <span className="strong">Liquidación #{s.number}</span>
                  {s.month && <span className="strong" style={{ fontFamily: 'var(--serif)' }}> · {monthLabel(s.month)}</span>}
                  <span className="muted"> · corte del {fmtDate(s.date)}</span>
                  {s.note && <span className="muted small"> · {s.note}</span>}
                  <div className="muted small">{s.paymentIds.length} pago(s), {s.expenseIds.length} gasto(s)</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="strong" style={{ color: 'var(--accent)' }}>Ganancia: {fmtUSD(s.calc.profit)}</div>
                  <div className="muted small">
                    {s.calc.transfer
                      ? `${s.calc.transfer.from} → ${s.calc.transfer.to}: ${fmtUSD(s.calc.transfer.amount)}`
                      : 'Sin transferencia'}
                  </div>
                </div>
              </div>

              {openId === s.id && (
                <div className="settlement-detail">
                  <div className="settle-grid">
                    <div>
                      <div className="muted small strong" style={{ marginBottom: 6 }}>PAGOS INCLUIDOS</div>
                      {pays.map(p => (
                        <div className="calc-line small" key={p.id}>
                          <span>{fmtDate(p.date)} · {p.client || p.description || 'Pago'} ({partnerName(db.settings, p.receivedBy)}){p.currency === 'EUR' && ` · €${p.amount} a TC ${p.exchangeRate}`}</span>
                          <span>{fmtUSD(paymentNetUSD(p))}</span>
                        </div>
                      ))}
                      <div className="muted small strong" style={{ margin: '12px 0 6px' }}>GASTOS INCLUIDOS</div>
                      {exps.map(e => (
                        <div className="calc-line small" key={e.id}>
                          <span>{fmtDate(e.date)} · {e.name} ({partnerName(db.settings, e.paidBy)}){e.currency === 'EUR' && ` · €${e.amount} a TC ${e.exchangeRate}`}</span>
                          <span className="neg">-{fmtUSD(expenseUSD(e))}</span>
                        </div>
                      ))}
                      {exps.length === 0 && <div className="muted small">—</div>}
                      {s.eurRate && (
                        <div className="muted small" style={{ marginTop: 12 }}>
                          Cotización EUR de referencia al momento del corte: {s.eurRate} USD
                        </div>
                      )}
                    </div>
                    <div>
                      <CalcPanel calc={s.calc} />
                      <div style={{ marginTop: 12, textAlign: 'right' }}>
                        <button className="btn danger sm" onClick={ev => { ev.stopPropagation(); annul(s) }}>
                          Anular liquidación
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })
      )}
    </>
  )
}
