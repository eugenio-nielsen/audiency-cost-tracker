import React, { useEffect, useState, useCallback } from 'react'
import { api, setAppKey } from './api.js'
import Dashboard from './views/Dashboard.jsx'
import Clients from './views/Clients.jsx'
import Payments from './views/Payments.jsx'
import Expenses from './views/Expenses.jsx'
import FixedCosts from './views/FixedCosts.jsx'
import Settlements from './views/Settlements.jsx'
import Invoice from './views/Invoice.jsx'
import Settings from './views/Settings.jsx'

// Evita que un error en una vista deje toda la pantalla en blanco
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }) }
  render() {
    if (this.state.error) {
      return (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="empty">
            Algo falló al mostrar esta sección: {String(this.state.error.message || this.state.error)}
            <div style={{ marginTop: 12 }}>
              <button className="btn secondary sm" onClick={() => location.reload()}>Recargar la app</button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

const TABS = [
  { id: 'dashboard', label: 'Resumen' },
  { id: 'clients', label: 'Clientes' },
  { id: 'payments', label: 'Pagos' },
  { id: 'expenses', label: 'Costos y Gastos' },
  { id: 'fixed', label: 'Costos Fijos' },
  { id: 'settlements', label: 'Liquidaciones' },
  { id: 'invoice', label: 'Invoice' },
  { id: 'settings', label: 'Configuración' }
]

// Pantalla de acceso para el deploy online (APP_PASSWORD en el servidor)
function Login({ onSubmit }) {
  const [key, setKey] = useState('')
  return (
    <div className="layout" style={{ maxWidth: 420, paddingTop: 90 }}>
      <div className="brand" style={{ justifyContent: 'center', marginBottom: 24 }}>
        <div className="logo">A</div>
        <div>
          <h1>A. Cost Tracker<span className="ast">*</span></h1>
          <div className="sub">Audiency · Costos & Liquidaciones</div>
        </div>
      </div>
      <div className="card">
        <div className="field">
          <label>Contraseña</label>
          <input type="password" value={key} autoFocus
            onChange={e => setKey(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && key && onSubmit(key)} />
        </div>
        <div className="form-actions">
          <button className="btn" style={{ width: '100%' }} disabled={!key} onClick={() => onSubmit(key)}>
            Entrar
          </button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [db, setDb] = useState(null)
  const [tab, setTab] = useState('dashboard')
  const [toast, setToast] = useState(null)
  const [needsKey, setNeedsKey] = useState(false)

  const loadState = useCallback(() => {
    api.state()
      .then(db => { setDb(db); setNeedsKey(false) })
      .catch(err => {
        if (err.status === 401) {
          setNeedsKey(wasAsking => {
            if (wasAsking) {
              setToast({ msg: 'Contraseña incorrecta' })
              setTimeout(() => setToast(null), 3000)
            }
            return true
          })
        } else setToast({ msg: err.message })
      })
  }, [])

  useEffect(() => { loadState() }, [loadState])

  // Ejecuta una acción de API que devuelve el estado completo actualizado
  const run = useCallback(async (fn, okMsg) => {
    try {
      const next = await fn()
      setDb(next)
      if (okMsg) {
        setToast({ msg: okMsg, ok: true })
        setTimeout(() => setToast(null), 2500)
      }
      return true
    } catch (err) {
      setToast({ msg: err.message })
      setTimeout(() => setToast(null), 4000)
      return false
    }
  }, [])

  if (needsKey) {
    return (
      <>
        <Login onSubmit={key => { setAppKey(key); loadState() }} />
        {toast && <div className={`toast ${toast.ok ? 'ok' : ''}`}>{toast.msg}</div>}
      </>
    )
  }

  if (!db) return <div className="layout"><div className="empty">Cargando…</div></div>

  const props = { db, run, goTo: setTab }

  return (
    <div className="layout">
      <div className="header">
        <div className="brand">
          <div className="logo">A</div>
          <div>
            <h1>A. Cost Tracker<span className="ast">*</span></h1>
            <div className="sub">Audiency · Costos & Liquidaciones</div>
          </div>
        </div>
        <nav className="nav">
          {TABS.map(t => (
            <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      <ErrorBoundary resetKey={tab}>
        {tab === 'dashboard' && <Dashboard {...props} />}
        {tab === 'clients' && <Clients {...props} />}
        {tab === 'payments' && <Payments {...props} />}
        {tab === 'expenses' && <Expenses {...props} />}
        {tab === 'fixed' && <FixedCosts {...props} />}
        {tab === 'settlements' && <Settlements {...props} />}
        {tab === 'invoice' && <Invoice {...props} />}
        {tab === 'settings' && <Settings {...props} />}
      </ErrorBoundary>

      {toast && <div className={`toast ${toast.ok ? 'ok' : ''}`}>{toast.msg}</div>}
    </div>
  )
}
