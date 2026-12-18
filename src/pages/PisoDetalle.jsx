import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { doc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine
} from 'recharts'

export default function PisoDetalle() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [piso, setPiso] = useState(null)
  const [loading, setLoading] = useState(true)
  const [nuevoPrecio, setNuevoPrecio] = useState('')
  const [guardandoPrecio, setGuardandoPrecio] = useState(false)
  const [errorPrecio, setErrorPrecio] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    getDoc(doc(db, 'pisos', id)).then(snap => {
      if (snap.exists()) setPiso({ id: snap.id, ...snap.data() })
      setLoading(false)
    })
  }, [id])

  async function actualizarPrecio(e) {
    e.preventDefault()
    if (!nuevoPrecio || isNaN(Number(nuevoPrecio))) {
      setErrorPrecio('Introduce un precio válido')
      return
    }
    setGuardandoPrecio(true)
    setErrorPrecio('')
    const precio = Number(nuevoPrecio)
    const hoy = new Date().toISOString().split('T')[0]
    const historialActualizado = [
      ...(piso.historial || []),
      { precio, fecha: hoy }
    ]
    await updateDoc(doc(db, 'pisos', id), { historial: historialActualizado })
    setPiso(p => ({ ...p, historial: historialActualizado }))
    setNuevoPrecio('')
    setGuardandoPrecio(false)
  }

  async function eliminarPiso() {
    await deleteDoc(doc(db, 'pisos', id))
    navigate('/')
  }

  function formatPrecio(precio) {
    return precio?.toLocaleString('es-ES') + ' €'
  }

  if (loading) return <div className="loading-screen"><div className="spinner" /></div>
  if (!piso) return <div className="app-container"><p>Piso no encontrado</p></div>

  const historial = piso.historial || []
  const precioInicial = piso.precioInicial
  const precioActual = historial[historial.length - 1]?.precio ?? precioInicial
  const diferencia = precioActual - precioInicial
  const pct = precioInicial ? ((diferencia / precioInicial) * 100).toFixed(1) : 0

  const chartData = historial.map(h => ({
    fecha: h.fecha,
    precio: h.precio
  }))

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-left">
          <Link to="/" className="btn-ghost">← Volver</Link>
          <h1 className="header-titulo">{piso.titulo || 'Piso sin título'}</h1>
        </div>
        <div className="header-right">
        </div>
      </header>

      <main className="main-content detalle-layout">

        {/* Columna izquierda: info + foto */}
        <div className="detalle-left">
          <div className="detalle-foto">
            {piso.foto
              ? <img src={piso.foto} alt={piso.titulo} />
              : <div className="detalle-foto-empty">🏠</div>
            }
          </div>
          <div className="detalle-info-card">
            {piso.zona && <p className="detalle-zona">📍 {piso.zona}</p>}

            <div className="precios-row" style={{ gap: 6 }}>
              <div className="precio-box">
                <span className="precio-label">Precio inicial</span>
                <span className="precio-valor">{formatPrecio(precioInicial)}</span>
              </div>
              <div className="precio-box">
                <span className="precio-label">Precio actual</span>
                <span className="precio-valor precio-actual">{formatPrecio(precioActual)}</span>
              </div>
              <div className={`precio-box ${diferencia < 0 ? 'diff-baja-box' : diferencia > 0 ? 'diff-sube-box' : ''}`}>
                <span className="precio-label">Diferencia</span>
                <span className="precio-valor">
                  {diferencia === 0 ? '—' : (
                    <>
                      {diferencia < 0 ? '▼ ' : '▲ '}
                      {formatPrecio(Math.abs(diferencia))}
                      <small>({Math.abs(pct)}%)</small>
                    </>
                  )}
                </span>
              </div>
            </div>

            {piso.notas && (
              <div className="detalle-notas">
                <strong>Notas</strong>
                <p>{piso.notas}</p>
              </div>
            )}

            <div className="detalle-acciones" style={{ marginTop: 18 }}>
              {piso.url && (
                <a href={piso.url} target="_blank" rel="noopener noreferrer" className="btn-idealista">
                  🔗 Ver en Idealista
                </a>
              )}
              <button className="btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                Eliminar piso
              </button>
            </div>
          </div>
        </div>

        {/* Columna derecha: gráfica + historial + actualizar */}
        <div className="detalle-right">

          {/* Gráfica */}
          {chartData.length > 1 && (
            <div className="card grafica-card">
              <h2>Evolución del precio</h2>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="fecha" tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
                  <YAxis
                    domain={['auto', 'auto']}
                    tickFormatter={v => v.toLocaleString('es-ES')}
                    tick={{ fontSize: 12, fill: 'var(--text-muted)' }}
                    width={80}
                  />
                  <Tooltip
                    formatter={(v) => [v.toLocaleString('es-ES') + ' €', 'Precio']}
                    contentStyle={{ background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 8 }}
                  />
                  <ReferenceLine y={precioInicial} stroke="var(--accent-muted)" strokeDasharray="4 4" label={{ value: 'Inicial', fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Line
                    type="monotone"
                    dataKey="precio"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    dot={{ fill: 'var(--accent)', r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Historial de precios */}
          <div className="card">
            <h2>Historial de precios</h2>
            {historial.length === 0 ? (
              <p className="text-muted">Sin registros aún</p>
            ) : (
              <table className="historial-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Precio</th>
                    <th>Cambio</th>
                  </tr>
                </thead>
                <tbody>
                  {[...historial].reverse().map((h, i, arr) => {
                    const anterior = arr[i + 1]
                    const cambio = anterior ? h.precio - anterior.precio : null
                    return (
                      <tr key={h.fecha + h.precio}>
                        <td>{h.fecha}</td>
                        <td>{formatPrecio(h.precio)}</td>
                        <td>
                          {cambio === null ? (
                            <span className="badge badge-inicial">Inicial</span>
                          ) : cambio === 0 ? (
                            <span>—</span>
                          ) : (
                            <span className={cambio < 0 ? 'diff-baja' : 'diff-sube'}>
                              {cambio < 0 ? '▼' : '▲'} {Math.abs(cambio).toLocaleString('es-ES')} €
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Actualizar precio */}
          <div className="card">
            <h2>Actualizar precio</h2>
            <form onSubmit={actualizarPrecio} className="actualizar-form">
              <input
                type="number"
                placeholder="Nuevo precio en €"
                value={nuevoPrecio}
                onChange={e => setNuevoPrecio(e.target.value)}
                min="0"
              />
              <button type="submit" className="btn-primary" disabled={guardandoPrecio}>
                {guardandoPrecio ? 'Guardando...' : 'Guardar precio'}
              </button>
            </form>
            {errorPrecio && <p className="error-msg">{errorPrecio}</p>}
            <p className="form-hint">
              Entra en Idealista, mira el precio actual y anótalo aquí.
              Recomendado: una vez al mes.
            </p>
          </div>

        </div>
      </main>

      {/* Modal confirmar borrar */}
      {confirmDelete && (
        <div className="modal-overlay" onClick={() => setConfirmDelete(false)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <h2>¿Eliminar este piso?</h2>
            <p>Se borrará el piso y todo su histórico de precios. Esta acción no se puede deshacer.</p>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setConfirmDelete(false)}>Cancelar</button>
              <button className="btn-danger" onClick={eliminarPiso}>Eliminar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
