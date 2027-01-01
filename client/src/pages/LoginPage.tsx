import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import type { Greeter } from '../landing3d/greeter'
import '../styles/student-landing.css'
import '../styles/login.css'

const LoginPage: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [focused, setFocused] = useState<'fullName' | 'email' | 'password' | null>(null)
  const [sceneReady, setSceneReady] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const greeter = useRef<Greeter | null>(null)

  const { login, register } = useAuth()
  const navigate = useNavigate()

  // The 3D student loads after the form, and the page works without him
  useEffect(() => {
    const loadingScene = new AbortController()
    let mine: Greeter | null = null
    import('../landing3d/greeter')
      .then(({ createGreeter }) => loadingScene.signal.aborted ? null : createGreeter({
        canvas: canvas.current!,
        signal: loadingScene.signal,
        onFailed: () => setSceneReady(false)
      }))
      .then(created => {
        if (!created) return
        if (loadingScene.signal.aborted) return created.release()
        mine = greeter.current = created
        setSceneReady(true)
      })
      .catch(reason => {
        if (!loadingScene.signal.aborted) console.warn('The 3D student is off:', reason)
      })
    return () => {
      loadingScene.abort()
      mine?.release()
      greeter.current = null
    }
  }, [])

  // He follows the typing, and covers his eyes while a hidden password is typed
  useEffect(() => {
    const typed = focused === 'email' ? email : focused === 'fullName' ? fullName : focused === 'password' ? password : null
    greeter.current?.set({
      look: typed === null ? null : Math.min(typed.length / 30, 1),
      hide: focused === 'password' && !showPassword,
      busy: loading
    })
  }, [focused, email, fullName, password, showPassword, loading, sceneReady])

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      setError('Please fill in all fields')
      return
    }

    if (!isLogin && !fullName) {
      setError('Please enter your full name')
      return
    }

    setLoading(true)
    setError('')

    try {
      if (isLogin) {
        await login(email, password)
      } else {
        await register(email, password, fullName)
      }
      navigate('/dashboard')
    } catch (error: any) {
      setError(error.message || 'Authentication failed')
      greeter.current?.react('no')
    } finally {
      setLoading(false)
    }
  }

  const switchTo = (toLogin: boolean) => {
    if (toLogin === isLogin) return
    setIsLogin(toLogin)
    setError('')
    greeter.current?.react('hop')
  }

  const watch = (field: 'fullName' | 'email' | 'password') => ({
    onFocus: () => setFocused(field),
    onBlur: () => setFocused(null)
  })

  return (
    <div className="sl sl-login">
      <div className="sl-login-panel">
        <Link className="sl-logo" to="/"><span aria-hidden="true">A</span>Axiona</Link>

        <main>
          <h1>{isLogin ? 'Welcome back' : 'Create your account'}</h1>

          <div className="sl-tabs" role="group" aria-label="Log in or sign up">
            <button type="button" aria-pressed={isLogin} onClick={() => switchTo(true)}>Log in</button>
            <button type="button" aria-pressed={!isLogin} onClick={() => switchTo(false)}>Sign up</button>
          </div>

          <form onSubmit={handleEmailAuth}>
            {error && <p className="sl-error" role="alert">{error}</p>}

            {!isLogin && (
              <div className="sl-field">
                <label htmlFor="fullName">Full name</label>
                <input id="fullName" name="fullName" type="text" required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} {...watch('fullName')} />
              </div>
            )}

            <div className="sl-field">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} {...watch('email')} />
            </div>

            <div className="sl-field">
              <label htmlFor="password">Password</label>
              <div className="sl-password">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isLogin ? undefined : 8}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  aria-describedby={isLogin ? undefined : 'password-hint'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  {...watch('password')}
                />
                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onMouseDown={(e) => e.preventDefault()} onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
              {!isLogin && <p id="password-hint" className="sl-hint">At least 8 characters</p>}
            </div>

            <button type="submit" className="sl-btn sl-btn-big" disabled={loading}>
              {loading ? (isLogin ? 'Logging in…' : 'Creating your account…') : (isLogin ? 'Log in' : 'Create account')}
            </button>
          </form>

          <p className="sl-legal">
            By continuing, you agree to our <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.
          </p>
        </main>
      </div>

      <div className="sl-login-scene" aria-hidden="true">
        <canvas ref={canvas} className={sceneReady ? 'sl-shown' : ''} />
      </div>
    </div>
  )
}

export default LoginPage
