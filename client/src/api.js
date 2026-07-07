export const getAppKey = () => localStorage.getItem('appKey') || ''
export const setAppKey = key => localStorage.setItem('appKey', key)

async function req(url, method = 'GET', body) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  const key = getAppKey()
  if (key) headers['x-app-key'] = key
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `Error ${res.status}`)
    err.status = res.status
    throw err
  }
  return data
}

export const api = {
  state: () => req('/api/state'),
  saveSettings: s => req('/api/settings', 'PUT', s),

  createClient: c => req('/api/clients', 'POST', c),
  updateClient: c => req(`/api/clients/${c.id}`, 'PUT', c),
  deleteClient: id => req(`/api/clients/${id}`, 'DELETE'),
  generateClientPayments: month => req('/api/clients/generate', 'POST', { month }),

  createPayment: p => req('/api/payments', 'POST', p),
  updatePayment: p => req(`/api/payments/${p.id}`, 'PUT', p),
  deletePayment: id => req(`/api/payments/${id}`, 'DELETE'),
  receivePayment: p => req(`/api/payments/${p.id}/receive`, 'POST', p),
  unreceivePayment: id => req(`/api/payments/${id}/unreceive`, 'POST', {}),

  createExpense: e => req('/api/expenses', 'POST', e),
  updateExpense: e => req(`/api/expenses/${e.id}`, 'PUT', e),
  deleteExpense: id => req(`/api/expenses/${id}`, 'DELETE'),

  createFixedCost: t => req('/api/fixed-costs', 'POST', t),
  updateFixedCost: t => req(`/api/fixed-costs/${t.id}`, 'PUT', t),
  deleteFixedCost: id => req(`/api/fixed-costs/${id}`, 'DELETE'),
  generateFixedCosts: month => req('/api/fixed-costs/generate', 'POST', { month }),

  createSettlement: s => req('/api/settlements', 'POST', s),
  annulSettlement: id => req(`/api/settlements/${id}`, 'DELETE')
}
