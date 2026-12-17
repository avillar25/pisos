import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'

const CORS_PROXY = 'https://api.allorigins.win/get?url='

async function parsearIdealista(url) {
  try {
    const res = await fetch(CORS_PROXY + encodeURIComponent(url))
    if (!res.ok) throw new Error('Error de red')
    const data = await res.json()
    const html = data.contents

    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')

    // Título
    const titulo =
      doc.querySelector('h1.main-info__title')?.textContent?.trim() ||
      doc.querySelector('[class*="main-info__title"]')?.textContent?.trim() ||
      doc.querySelector('h1')?.textContent?.trim() ||
      ''

    // Precio
    let precio = null
    const precioEl =
      doc.querySelector('.info-data-price') ||
      doc.querySelector('[class*="price"]') ||
      doc.querySelector('span.price')
    if (precioEl) {
      const txt = precioEl.textContent.replace(/[^\d]/g, '')
      if (txt) precio = parseInt(txt, 10)
    }

    // Zona / dirección
    const zona =
      doc.querySelector('.main-info__title-minor')?.textContent?.trim() ||
      doc.querySelector('[class*="main-info__title-minor"]')?.textContent?.trim() ||
      ''

    // Foto
    const foto =
      doc.querySelector('img.detail-image__image')?.src ||
      doc.querySelector('[class*="detail-image"] img')?.src ||
      doc.querySelector('.multimediaGallery img')?.src ||
      ''

    return { titulo, precio, zona, foto }
  } catch {
    return null
  }
}

export default function AnadirPiso() {
  const navigate = useNavigate()
  const [url, setUrl] = useState('')
  const [cargando, setCargando] = useState(false)
  const [form, setForm] = useState({
    titulo: '',
    zona: '',
    precio: '',
    foto: '',
    notas: ''
  })
  const [modoManual, setModoManual] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function intentarParsear() {
    if (!url.trim()) return
    setCargando(true)
    setError('')
    const datos = await parsearIdealista(url.trim())
    setCargando(false)
    setModoManual(true)
    if (datos && (datos.titulo || datos.precio)) {
      setForm({
        titulo: datos.titulo || '',
        zona: datos.zona || '',
        precio: datos.precio?.toString() || '',
        foto: datos.foto || '',
        notas: ''
      })
    } else {
      setError('No he podido obtener los datos automáticamente. Rellénalo a mano.')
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
            <div className="url-row">
              <input
                type="url"
                placeholder="https://www.idealista.com/inmueble/..."
                value={url}
                onChange={e => setUrl(e.target.value)}
                disabled={cargando}
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={intentarParsear}
                disabled={!url.trim() || cargando}
              >
                {cargando ? '...' : 'Cargar datos'}
              </button>
            </div>
            <span className="form-hint">Pega el enlace e intento rellenar los datos automáticamente</span>
          </div>

          {!modoManual && !cargando && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setModoManual(true)}
            >
              Rellenar a mano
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
