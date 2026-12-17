import { useState } from 'react'
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth'
import { auth } from '../firebase'

export default function Login() {
  const [modo, setModo] = useState('login') // 'login' | 'registro'
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (modo === 'registro') {
      if (pass !== pass2) {
        setError('Las contraseñas no coinciden')
        return
      }
      if (pass.length < 6) {
        setError('La contraseña debe tener al menos 6 caracteres')
        return
      }
    }

    setLoading(true)
    try {
      if (modo === 'login') {
        await signInWithEmailAndPassword(auth, email, pass)
      } else {
        await createUserWithEmailAndPassword(auth, email, pass)
      }
    } catch (err) {
      const msgs = {
        'auth/user-not-found': 'No existe ninguna cuenta con este email',
        'auth/wrong-password': 'Contraseña incorrecta',
        'auth/invalid-credential': 'Email o contraseña incorrectos',
        'auth/email-already-in-use': 'Ya existe una cuenta con este email',
        'auth/invalid-email': 'Email no válido',
        'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
      }
      setError(msgs[err.code] || 'Error desconocido')
      setLoading(false)
    }
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-logo">🏠</div>
        <h1>Pisos</h1>
        <p className="login-subtitle">Histórico de precios</p>

        <div className="tab-row">
          <button
            className={`tab-btn ${modo === 'login' ? 'active' : ''}`}
            onClick={() => { setModo('login'); setError('') }}
          >
            Entrar
          </button>
          <button
            className={`tab-btn ${modo === 'registro' ? 'active' : ''}`}
            onClick={() => { setModo('registro'); setError('') }}
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          <div className="form-group">
            <label>Contraseña</label>
            <input
              type="password"
              value={pass}
              onChange={e => setPass(e.target.value)}
              required
              autoComplete={modo === 'registro' ? 'new-password' : 'current-password'}
            />
          </div>
          {modo === 'registro' && (
            <div className="form-group">
              <label>Repite la contraseña</label>
              <input
                type="password"
                value={pass2}
                onChange={e => setPass2(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>
          )}
          {error && <p className="error-msg">{error}</p>}
          <button type="submit" className="btn-primary" disabled={loading} style={{ width: '100%' }}>
            {loading ? '...' : modo === 'login' ? 'Entrar' : 'Crear cuenta'}
          </button>
        </form>
      </div>
    </div>
  )
}
