import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'

// Extrae datos de la URL de Idealista sin hacer fetch
// Ejemplo: /inmueble/12345678/piso-en-venta-en-carrer-de-provenca-eixample-barcelona/
function parsearURLIdealista(urlRaw) {
  try {
    const url = new URL(urlRaw.trim())
    const partes = url.pathname.split('/').filter(Boolean)
    // partes[0] = 'inmueble', partes[1] = id, partes[2] = slug
    const slug = partes[2] || ''

    // El slug tiene forma: piso-en-venta-en-carrer-de-provenca-eixample-barcelona
    // Quitamos el tipo y la acción del principio
    const tiposVivienda = ['piso', 'apartamento', 'casa', 'chalet', 'estudio', 'duplex', 'atico', 'local', 'oficina', 'nave']
    const acciones = ['en-venta', 'en-alquiler']

    let resto = slug

    // Detectar tipo de inmueble
    let tipo = ''
    for (const t of tiposVivienda) {
      if (resto.startsWith(t + '-')) {
        tipo = t.charAt(0).toUpperCase() + t.slice(1)
        resto = resto.slice(t.length + 1)
        break
      }
    }

    // Quitar la acción (en-venta, en-alquiler)
    for (const a of acciones) {
      if (resto.startsWith(a + '-en-')) {
        resto = resto.slice(a.length + 4) // quitar "en-venta-en-" o "en-alquiler-en-"
        break
      }
    }

    // Lo que queda es la dirección/zona: carrer-de-provenca-eixample-barcelona
    // Convertimos guiones a espacios y capitalizamos
    const direccion = resto
      .replace(/-/g, ' ')
      .replace(/\b(de|del|la|el|les|los|las|en|i|y)\b/gi, w => w.toLowerCase())
      .replace(/\b\w/g, c => c.toUpperCase())
      .trim()

    // La zona suele ser las últimas 1-2 palabras (barrio + ciudad)
    // Intentamos separar dirección de zona cogiendo las últimas palabras mayúsculas
    const palabras = direccion.split(' ')
    let zona = ''
    let titulo = tipo || 'Piso'

    if (palabras.length >= 3) {
      // Las últimas 2 palabras suelen ser barrio + ciudad
      zona = palabras.slice(-2).join(', ')
      const callePartes = palabras.slice(0, -2).join(' ')
      if (callePartes) titulo = `${tipo} en ${callePartes}`.trim()
      else titulo = `${tipo} en ${zona}`.trim()
    } else if (palabras.length > 0) {
      zona = direccion
      titulo = `${tipo} en ${zona}`.trim()
    }

    return { titulo, zona, precio: '', foto: '' }
  } catch {
    return null
  }
}

export default function AnadirPiso() {
  const navigate = useNavigate()
  const [url, setUrl] = useState('')
  const [form, setForm] = useState({ titulo: '', zona: '', precio: '', foto: '', notas: '' })
  const [modoManual, setModoManual] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  function handleUrlChange(e) {
    const val = e.target.value
    setUrl(val)
    setError('')
    setInfo('')

    if (!val.trim()) return

    // Intentar parsear la URL al instante, sin botón
    const datos = parsearURLIdealista(val)
    if (datos && (datos.titulo || datos.zona)) {
      setForm(f => ({
        ...f,
        titulo: datos.titulo || f.titulo,
        zona: datos.zona || f.zona,
      }))
      setModoManual(true)
      setInfo('✓ Datos extraídos de la URL. Solo falta el precio.')
    } else if (val.includes('idealista.com')) {
      // URL de Idealista pero no pudimos parsear el slug
      setModoManual(true)
      setInfo('URL añadida. Rellena los datos a mano.')
    }
  }

  async function guardar(e) {
    e.preventDefault()
    if (!form.precio || isNaN(Number(form.precio))) {
      setError('El precio es obligatorio')
      return
    }
    setGuardando(true)
    setError('')
    try {
      const precio = Number(form.precio)
      const hoy = new Date().toISOString().split('T')[0]
      await addDoc(collection(db, 'pisos'), {
        url: url.trim(),
        titulo: form.titulo.trim(),
        zona: form.zona.trim(),
        foto: form.foto.trim(),
        notas: form.notas.trim(),
        precioInicial: precio,
        historial: [{ precio, fecha: hoy }],
        creadoEn: serverTimestamp()
      })
      navigate('/')
    } catch {
      setError('Error al guardar. Inténtalo de nuevo.')
      setGuardando(false)
    }
  }

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-left">
          <Link to="/" className="btn-ghost">← Volver</Link>
          <h1>Añadir piso</h1>
        </div>
      </header>

      <main className="main-content">
        <div className="form-card">

          <div className="form-group">
            <label>URL de Idealista</label>
            <input
              type="url"
              placeholder="https://www.idealista.com/inmueble/..."
              value={url}
              onChange={handleUrlChange}
            />
            {info && <span className="form-hint form-hint-ok">{info}</span>}
            {!info && <span className="form-hint">Pega el enlace — extraigo título y zona automáticamente</span>}
          </div>

          {!modoManual && (
            <button type="button" className="btn-ghost" onClick={() => setModoManual(true)}>
              Rellenar a mano sin URL
            </button>
          )}

          {error && <p className="error-msg">{error}</p>}

          {modoManual && (
            <form onSubmit={guardar}>
              <div className="form-group">
                <label>Título / Descripción</label>
                <input
                  type="text"
                  placeholder="Piso 3 hab, 90m², Barcelona"
                  value={form.titulo}
                  onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label>Zona / Barrio</label>
                <input
                  type="text"
                  placeholder="Eixample, Barcelona"
                  value={form.zona}
                  onChange={e => setForm(f => ({ ...f, zona: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label>Precio inicial (€) *</label>
                <input
                  type="number"
                  placeholder="250000"
                  value={form.precio}
                  onChange={e => setForm(f => ({ ...f, precio: e.target.value }))}
                  required
                  min="0"
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label>URL de foto (opcional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={form.foto}
                  onChange={e => setForm(f => ({ ...f, foto: e.target.value }))}
                />
              </div>

              {form.foto && (
                <div className="foto-preview">
                  <img src={form.foto} alt="Vista previa" onError={e => e.target.style.display = 'none'} />
                </div>
              )}

              <div className="form-group">
                <label>Notas (opcional)</label>
                <textarea
                  placeholder="Observaciones sobre el piso..."
                  value={form.notas}
                  onChange={e => setForm(f => ({ ...f, notas: e.target.value }))}
                  rows={3}
                />
              </div>

              <div className="form-actions">
                <Link to="/" className="btn-ghost">Cancelar</Link>
                <button type="submit" className="btn-primary" disabled={guardando}>
                  {guardando ? 'Guardando...' : 'Guardar piso'}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
