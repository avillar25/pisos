import { useState, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { db, storage, auth } from '../firebase'

async function subirFotoAStorage(dataUrl) {
  if (!dataUrl || !dataUrl.startsWith('data:')) return ''
  try {
    const res = await fetch(dataUrl)
    const blob = await res.blob()
    const uid = auth.currentUser?.uid || 'anon'
    const nombre = `fotos/${uid}/${Date.now()}.jpg`
    const storageRef = ref(storage, nombre)
    await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' })
    return await getDownloadURL(storageRef)
  } catch {
    return ''
  }
}

// Extrae datos de la URL de Idealista sin hacer fetch
function parsearURLIdealista(urlRaw) {
  try {
    const url = new URL(urlRaw.trim())
    const partes = url.pathname.split('/').filter(Boolean)
    const slug = partes[2] || ''
    const tiposVivienda = ['piso', 'apartamento', 'casa', 'chalet', 'estudio', 'duplex', 'atico', 'local', 'oficina', 'nave']
    const acciones = ['en-venta', 'en-alquiler']

    let resto = slug
    let tipo = ''
    for (const t of tiposVivienda) {
      if (resto.startsWith(t + '-')) {
        tipo = t.charAt(0).toUpperCase() + t.slice(1)
        resto = resto.slice(t.length + 1)
        break
      }
    }
    for (const a of acciones) {
      if (resto.startsWith(a + '-en-')) {
        resto = resto.slice(a.length + 4)
        break
      }
    }

    const direccion = resto
      .replace(/-/g, ' ')
      .replace(/\b(de|del|la|el|les|los|las|en|i|y)\b/gi, w => w.toLowerCase())
      .replace(/\b\w/g, c => c.toUpperCase())
      .trim()

    const palabras = direccion.split(' ')
    let zona = ''
    let titulo = tipo || 'Piso'

    if (palabras.length >= 3) {
      zona = palabras.slice(-2).join(', ')
      const callePartes = palabras.slice(0, -2).join(' ')
      titulo = callePartes ? `${tipo} en ${callePartes}`.trim() : `${tipo} en ${zona}`.trim()
    } else if (palabras.length > 0) {
      zona = direccion
      titulo = `${tipo} en ${zona}`.trim()
    }

    return { titulo, zona, precio: '', foto: '' }
  } catch {
    return null
  }
}

// Parsea el texto extraído del PDF de Idealista
// Estructura real del PDF:
//   "Casa o chalet independiente en venta en Nucli Urbà"  ← título (línea con tipo de inmueble)
//   "Segur de Calafell, Calafell"                         ← zona (línea siguiente al título)
//   "420.000 € 2.295 €/m²"                               ← precio (línea con €)
//   "Garaje incluido 4 hab. 183 m² parcela de 500 m²"    ← características
function parsearTextoPDF(texto) {
  const lineas = texto.split('\n').map(l => l.trim()).filter(Boolean)

  let titulo = ''
  let zona = ''
  let precio = ''
  let habitaciones = ''
  let metros = ''
  let idxTitulo = -1

  const tiposVivienda = ['Piso', 'Apartamento', 'Casa', 'Chalet', 'Ático', 'Dúplex', 'Duplex', 'Estudio', 'Local', 'Oficina', 'Nave']

  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i]

    // Título: línea que empieza por tipo de inmueble y contiene "en venta" o "en alquiler"
    if (!titulo) {
      const esTipo = tiposVivienda.some(t => l.toLowerCase().startsWith(t.toLowerCase()))
      const esAnuncio = /en venta|en alquiler/i.test(l)
      if (esTipo && esAnuncio && l.length < 150) {
        titulo = l
        idxTitulo = i
      }
    }

    // Zona: línea inmediatamente después del título (formato "Barrio, Ciudad" o "Ciudad")
    if (!zona && idxTitulo >= 0 && i === idxTitulo + 1) {
      // La zona suele ser una línea corta sin números ni €
      if (!l.match(/\d+\s*€/) && !l.match(/\d+\s*m²/i) && l.length < 80) {
        zona = l
      }
    }

    // Precio: buscar el PRIMER número grande seguido de €
    // "420.000 €" → separador de miles con punto (ES), hay que multiplicar bien
    // Ignorar precios por m² (el segundo €/m²)
    if (!precio) {
      // Coger todos los precios de la línea y quedarse con el más grande (el total, no el €/m²)
      const matches = [...l.matchAll(/([\d.]+)\s*€/g)]
      if (matches.length > 0) {
        const nums = matches
          .map(m => parseInt(m[1].replace(/\./g, ''), 10))
          .filter(n => n > 50000 && n < 50000000) // precio total razonable
        if (nums.length > 0) {
          precio = Math.max(...nums).toString()
        }
      }
    }

    // Habitaciones
    if (!habitaciones) {
      const mHab = l.match(/(\d+)\s*(hab\.|habitaciones?)/i)
      if (mHab) habitaciones = mHab[1]
    }

    // Metros construidos (el primero que aparezca, antes de "útiles")
    if (!metros) {
      const mM2 = l.match(/(\d+)\s*m²\s*construidos/i) || l.match(/(\d+)\s*m²(?!\s*útiles)/i)
      if (mM2) metros = mM2[1]
    }
  }

  // Enriquecer título con hab y m² si los tenemos y no están ya
  if (titulo && (habitaciones || metros) && !titulo.includes('hab')) {
    const extras = [habitaciones ? `${habitaciones} hab.` : '', metros ? `${metros} m²` : ''].filter(Boolean).join(', ')
    titulo = `${titulo} — ${extras}`
  }

  return { titulo, zona, precio, foto: '' }
}

async function leerPDF(archivo) {
  const { getDocument, GlobalWorkerOptions, OPS } = await import('pdfjs-dist')
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.mjs', import.meta.url).toString()

  const arrayBuffer = await archivo.arrayBuffer()
  const pdf = await getDocument({ data: arrayBuffer }).promise
  let textoCompleto = ''
  let fotoDataUrl = ''

  for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
    const page = await pdf.getPage(i)

    // Extraer texto respetando saltos de línea reales
    const content = await page.getTextContent()
    let lineaActual = ''
    for (const item of content.items) {
      if (item.str) lineaActual += item.str
      if (item.hasEOL) {
        textoCompleto += lineaActual.trim() + '\n'
        lineaActual = ''
      }
    }
    if (lineaActual.trim()) textoCompleto += lineaActual.trim() + '\n'

    // Extraer la primera imagen grande de la página 1 como foto del piso
    if (i === 1 && !fotoDataUrl) {
      try {
        const ops = await page.getOperatorList()
        const objs = page.commonObjs
        for (let j = 0; j < ops.fnArray.length; j++) {
          if (ops.fnArray[j] === OPS.paintImageXObject || ops.fnArray[j] === OPS.paintJpegXObject) {
            const imgName = ops.argsArray[j][0]
            await new Promise(resolve => {
              page.objs.get(imgName, (img) => {
                if (img && img.bitmap && img.width > 200 && img.height > 150) {
                  try {
                    // Redimensionar a max 600px para no superar límite de Firestore
                    const maxW = 600
                    const scale = Math.min(1, maxW / img.width)
                    const canvas = document.createElement('canvas')
                    canvas.width = Math.round(img.width * scale)
                    canvas.height = Math.round(img.height * scale)
                    const ctx = canvas.getContext('2d')
                    ctx.drawImage(img.bitmap, 0, 0, canvas.width, canvas.height)
                    fotoDataUrl = canvas.toDataURL('image/jpeg', 0.75)
                  } catch { /* ignorar */ }
                }
                resolve()
              })
            })
            if (fotoDataUrl) break
          }
        }
      } catch { /* si falla la extracción de imagen, continuar sin foto */ }
    }
  }

  return { texto: textoCompleto, foto: fotoDataUrl }
}

export default function AnadirPiso() {
  const navigate = useNavigate()
  const [url, setUrl] = useState('')
  const [form, setForm] = useState({ titulo: '', zona: '', precio: '', foto: '', notas: '' })
  const [modoManual, setModoManual] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [cargandoPDF, setCargandoPDF] = useState(false)
  const inputPDF = useRef(null)

  function handleUrlChange(e) {
    const val = e.target.value
    setUrl(val)
    setError('')
    setInfo('')

    if (!val.trim()) return

    const datos = parsearURLIdealista(val)
    if (datos && (datos.titulo || datos.zona)) {
      setForm(f => ({ ...f, titulo: datos.titulo || f.titulo, zona: datos.zona || f.zona }))
      setModoManual(true)
      setInfo('✓ Título y zona extraídos de la URL. Añade el precio.')
    } else if (val.includes('idealista.com')) {
      setModoManual(true)
      setInfo('URL añadida. Rellena los datos a mano.')
    }
  }

  async function handlePDF(e) {
    const archivo = e.target.files[0]
    if (!archivo) return
    setCargandoPDF(true)
    setError('')
    setInfo('')
    try {
      const { texto, foto: fotoExtraida } = await leerPDF(archivo)
      const datos = parsearTextoPDF(texto)

      // Intentar extraer la URL limpia del pie de página del PDF
      if (!url) {
        const mUrl = texto.match(/https:\/\/www\.idealista\.com\/inmueble\/\d+\/[^\s?]*/i)
        if (mUrl) {
          try {
            const u = new URL(mUrl[0])
            setUrl(u.origin + u.pathname)
          } catch { /* ignorar */ }
        }
      }

      setForm(f => ({
        titulo: datos.titulo || f.titulo,
        zona: datos.zona || f.zona,
        precio: datos.precio || f.precio,
        foto: fotoExtraida || f.foto,
        notas: f.notas
      }))
      setModoManual(true)
      const campos = []
      if (datos.titulo) campos.push('título')
      if (datos.zona) campos.push('zona')
      if (datos.precio) campos.push('precio')
      if (fotoExtraida) campos.push('foto')
      if (campos.length > 0) {
        setInfo(`✓ Del PDF he extraído: ${campos.join(', ')}. Revisa y completa lo que falte.`)
      } else {
        setInfo('PDF leído pero no he encontrado los datos. Rellénalo a mano.')
      }
    } catch {
      setError('No he podido leer el PDF. Prueba a rellenarlo a mano.')
    } finally {
      setCargandoPDF(false)
      e.target.value = ''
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
      // Limpiar URL de parámetros de tracking
      let urlLimpia = url.trim()
      try { const u = new URL(urlLimpia); urlLimpia = u.origin + u.pathname } catch { /* ok */ }

      // Subir foto a Storage si es un dataURL del PDF
      let fotoFinal = form.foto
      if (form.foto?.startsWith('data:')) {
        setInfo('Subiendo foto...')
        fotoFinal = await subirFotoAStorage(form.foto)
      }

      await addDoc(collection(db, 'pisos'), {
        url: urlLimpia,
        foto: fotoFinal,
        titulo: form.titulo.trim(),
        zona: form.zona.trim(),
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

          {/* URL */}
          <div className="form-group">
            <label>URL de Idealista</label>
            <input
              type="url"
              placeholder="https://www.idealista.com/inmueble/..."
              value={url}
              onChange={handleUrlChange}
            />
          </div>

          {/* PDF */}
          <div className="form-group">
            <label>O sube el PDF del anuncio</label>
            <div className="pdf-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => inputPDF.current?.click()}
                disabled={cargandoPDF}
              >
                {cargandoPDF ? 'Leyendo PDF...' : '📄 Subir PDF de Idealista'}
              </button>
              <span className="form-hint" style={{ marginTop: 0 }}>
                Desde Idealista: Imprimir → Guardar como PDF
              </span>
            </div>
            <input
              ref={inputPDF}
              type="file"
              accept="application/pdf"
              onChange={handlePDF}
              style={{ display: 'none' }}
            />
          </div>

          {info && <p className="info-msg">{info}</p>}
          {error && <p className="error-msg">{error}</p>}

          {!modoManual && (
            <button type="button" className="btn-ghost" onClick={() => setModoManual(true)}>
              Rellenar a mano
            </button>
          )}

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
