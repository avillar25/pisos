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

  function getVariacion(piso) {
    if (!piso.historial || piso.historial.length < 2) return null
    const primero = piso.historial[0].precio
    const ultimo = piso.historial[piso.historial.length - 1].precio
    const diff = ultimo - primero
    const pct = ((diff / primero) * 100).toFixed(1)
    return { diff, pct }
  }

  function diasDesdeActualizacion(piso) {
    if (!piso.historial || piso.historial.length === 0) return null
    const fechaUlt = new Date(piso.historial[piso.historial.length - 1].fecha)
    return Math.floor((new Date() - fechaUlt) / (1000 * 60 * 60 * 24))
  }

  if (loading) return <div className="loading-screen"><div className="spinner" /></div>

  // Stats globales
  const conHistorial = pisos.filter(p => p.historial?.length >= 2)
  const bajaron = conHistorial.filter(p => {
    const v = getVariacion(p); return v && v.diff < 0
  }).length
  const subieron = conHistorial.filter(p => {
    const v = getVariacion(p); return v && v.diff > 0
  }).length
  const totalAhorro = conHistorial.reduce((acc, p) => {
    const v = getVariacion(p)
    return acc + (v && v.diff < 0 ? Math.abs(v.diff) : 0)
  }, 0)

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
            <h2>Sin pisos guardados</h2>
            <p>Añade el primero para empezar a seguir los precios</p>
            <Link to="/anadir" className="btn-primary">+ Añadir piso</Link>
          </div>
        ) : (
          <>
            {/* Stats rápidas */}
            {pisos.length > 0 && (
              <div className="stats-row">
                <div className="stat-chip">
                  <span>{pisos.length}</span> {pisos.length === 1 ? 'piso' : 'pisos'}
                </div>
                {bajaron > 0 && (
                  <div className="stat-chip chip-baja">
                    ▼ {bajaron} {bajaron === 1 ? 'bajó' : 'bajaron'} de precio
                  </div>
                )}
                {subieron > 0 && (
                  <div className="stat-chip chip-sube">
                    ▲ {subieron} {subieron === 1 ? 'subió' : 'subieron'} de precio
                  </div>
                )}
                {totalAhorro > 0 && (
                  <div className="stat-chip chip-baja">
                    💰 {formatPrecio(totalAhorro)} de bajada total
                  </div>
                )}
              </div>
            )}

            <div className="pisos-grid">
              {pisos.map(piso => {
                const variacion = getVariacion(piso)
                const dias = diasDesdeActualizacion(piso)
                const precioActual = piso.historial?.[piso.historial.length - 1]?.precio ?? piso.precioInicial

                return (
                  <Link to={`/piso/${piso.id}`} key={piso.id} className="piso-card">
                    <div className="piso-foto">
                      {piso.foto
                        ? <img src={piso.foto} alt={piso.titulo} loading="lazy" />
                        : <div className="piso-foto-empty">🏠</div>
                      }
                      {variacion && (
                        <span className={`piso-foto-badge ${variacion.diff < 0 ? 'badge-baja' : 'badge-sube'}`}>
                          {variacion.diff < 0 ? '▼' : '▲'} {Math.abs(variacion.pct)}%
                        </span>
                      )}
                    </div>
                    <div className="piso-info">
                      <h3 className="piso-titulo">{piso.titulo || 'Sin título'}</h3>
                      {piso.zona && <p className="piso-zona">📍 {piso.zona}</p>}
                      <div className="piso-precio-row">
                        <span className="piso-precio-actual">{formatPrecio(precioActual)}</span>
                        {variacion && precioActual !== piso.precioInicial && (
                          <span className="piso-precio-inicial">{formatPrecio(piso.precioInicial)}</span>
                        )}
                      </div>
                      <div className="piso-meta">
                        <span>Añadido {new Date(piso.creadoEn?.toDate?.() ?? piso.creadoEn).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>
                        {dias !== null && (
                          <span className={dias > 25 ? 'meta-aviso' : ''}>
                            {dias === 0 ? 'Hoy' : `Hace ${dias}d`}{dias > 25 ? ' ⚠️' : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
