// Motor de cálculo compartido entre servidor y cliente.
// Todos los montos se normalizan a USD.

export function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

// Monto bruto de un pago en USD (convierte EUR con el tipo de cambio del pago)
export function paymentGrossUSD(p) {
  const amount = Number(p.amount) || 0
  if (p.currency === 'EUR') return round2(amount * (Number(p.exchangeRate) || 1))
  return round2(amount)
}

// Monto en USD de una deducción aplicada sobre el bruto
export function deductionUSD(d, grossUSD) {
  const value = Number(d.value) || 0
  if (d.type === 'percent') return round2(grossUSD * value / 100)
  return round2(value)
}

export function paymentDeductionsUSD(p) {
  const gross = paymentGrossUSD(p)
  return round2((p.deductions || []).reduce((sum, d) => sum + deductionUSD(d, gross), 0))
}

// Neto que realmente queda del pago después de impuestos/comisiones
export function paymentNetUSD(p) {
  return round2(paymentGrossUSD(p) - paymentDeductionsUSD(p))
}

// Monto de un gasto/costo en USD
export function expenseUSD(e) {
  const amount = Number(e.amount) || 0
  if (e.currency === 'EUR') return round2(amount * (Number(e.exchangeRate) || 1))
  return round2(amount)
}

// Calcula una liquidación: cuánto le corresponde a cada socio y quién
// le transfiere a quién para quedar equilibrados.
//
// Lógica: cada socio tiene una "posición" = (pagos netos que recibió en su
// cuenta) - (costos que pagó de su bolsillo). La ganancia total se reparte
// según settings.split. Quien quedó con posición por encima de su parte
// le transfiere la diferencia al otro.
export function computeSettlement(payments, expenses, settings) {
  const partners = settings.partners
  const split = settings.split || partners.map(() => 100 / partners.length)

  const totals = { gross: 0, deductions: 0, net: 0, expenses: 0 }
  const per = partners.map((p, i) => ({
    partnerId: p.id,
    name: p.name,
    received: 0,
    paid: 0,
    sharePct: split[i],
    share: 0,
    balance: 0
  }))
  const byId = Object.fromEntries(per.map(x => [x.partnerId, x]))

  for (const p of payments) {
    totals.gross = round2(totals.gross + paymentGrossUSD(p))
    totals.deductions = round2(totals.deductions + paymentDeductionsUSD(p))
    const net = paymentNetUSD(p)
    totals.net = round2(totals.net + net)
    if (byId[p.receivedBy]) byId[p.receivedBy].received = round2(byId[p.receivedBy].received + net)
  }

  for (const e of expenses) {
    const amt = expenseUSD(e)
    totals.expenses = round2(totals.expenses + amt)
    if (byId[e.paidBy]) byId[e.paidBy].paid = round2(byId[e.paidBy].paid + amt)
  }

  const profit = round2(totals.net - totals.expenses)

  for (const x of per) {
    x.share = round2(profit * x.sharePct / 100)
    x.balance = round2(x.received - x.paid - x.share)
  }

  // Con 2 socios: el de balance positivo le transfiere al otro.
  let transfer = null
  const over = per.find(x => x.balance > 0.005)
  const under = per.find(x => x.balance < -0.005)
  if (over && under) {
    transfer = { fromId: over.partnerId, from: over.name, toId: under.partnerId, to: under.name, amount: round2(over.balance) }
  }

  return { totals, profit, per, transfer }
}
