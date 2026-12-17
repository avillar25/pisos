import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore'
import { signOut } from 'firebase/auth'
import { auth, db } from '../firebase'

export default function Home() {
  const [pisos, setPisos] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const q = query(collection(db, 'pisos'), orderBy('creadoEn', 'desc'))
    const unsub = onSnapshot(q, (snap) => {
      setPisos(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      setLoading(false)
    })
    return unsub
  }, [])

  function formatPrecio(precio) {
    return precio?.toLocaleString('es-ES') + ' €'
  }

  function getDiferencia(piso) {
    if (!piso.historial || piso.historial.length < 2) return null
    const primero = piso.historial[0].precio
    const ultimo = piso.historial[piso.historial.length - 1].precio
    const diff = ultimo - primero
    const pct = ((diff / primero) * 100).toFixed(1)
    return { diff, pct }
  }

  function diasDesdeUltimaActualizacion(piso) {
    if (!piso.historial || piso.historial.length === 0) return null
    const ultimo = piso.historial[piso.historial.length - 1].fecha
    const ahora = new Date()
    const fechaUlt = new Date(ultimo)
    return Math.floor((ahora - fechaUlt) / (1000 * 60 * 60 * 24))
  }

  if (loading) return <div className="loading-screen"><div className="spinner" /></div>

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-left">
          <span className="header-logo">🏠</span>
          <h1>Mis Pisos</h1>
        </div>
        <div className="header-right">
          <Link to="/anadir" className="btn-primary">+ Añadir piso</Link>
          <button className="btn-ghost" onClick={() => signOut(auth)}>Salir</button>
        </div>
      </header>

      <main className="main-content">
        {pisos.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🏘️</div>
            <h2>No tienes pisos guardados</h2>
            <p>Añade el primero pegando un enlace de Idealista</p>
            <Link to="/anadir" className="btn-primary">Añadir piso</Link>
          </div>
        ) : (
          <div className="pisos-grid">
            {pisos.map(piso => {
              const dif = getDiferencia(piso)
              const dias = diasDesdeUltimaActualizacion(piso)
              const precioActual = piso.historial?.[piso.historial.length - 1]?.precio ?? piso.precioInicial
              return (
                <Link to={`/piso/${piso.id}`} key={piso.id} className="piso-card">
                  {piso.foto && (
                    <div className="piso-foto">
                      <img src={piso.foto} alt={piso.titulo} />
                    </div>
                  )}
                  {!piso.foto && (
                    <div className="piso-foto piso-foto-empty">🏠</div>
                  )}
                  <div className="piso-info">
                    <h3 className="piso-titulo">{piso.titulo || 'Sin título'}</h3>
                    <p className="piso-zona">{piso.zona || '—'}</p>
                    <div className="piso-precio-row">
                      <span className="piso-precio-actual">{formatPrecio(precioActual)}</span>
                      {dif && (
                        <span className={`piso-badge ${dif.diff < 0 ? 'badge-baja' : dif.diff > 0 ? 'badge-sube' : 'badge-igual'}`}>
                          {dif.diff < 0 ? '▼' : dif.diff > 0 ? '▲' : '—'} {Math.abs(dif.pct)}%
                        </span>
                      )}
                    </div>
                    <div className="piso-meta">
                      <span>Inicial: {formatPrecio(piso.precioInicial)}</span>
                      {dias !== null && (
                        <span className={dias > 25 ? 'meta-aviso' : ''}>
                          {dias === 0 ? 'Actualizado hoy' : `Hace ${dias} días`}
                          {dias > 25 ? ' ⚠️' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
