import React, { useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import '../styles/axiona.css'
import '../styles/public.css'

const LoginPage: React.FC = () => {
  // The landing page's "Create an account" opens the sign-up form
  const [isLogin, setIsLogin] = useState(!useLocation().state?.signUp)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const { login, register } = useAuth()
  const navigate = useNavigate()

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
    } finally {
      setLoading(false)
    }
  }

  const switchTo = (toLogin: boolean) => {
    if (toLogin === isLogin) return
    setIsLogin(toLogin)
    setError('')
  }

  return (
    <div className="ax pub pub-login">
      <Link className="ax-logo" to="/"><span aria-hidden="true">A</span>Axiona</Link>

      <main>
        <h1>{isLogin ? 'Log in' : 'Create your account'}</h1>

        <form onSubmit={handleEmailAuth}>
          {error && <p className="ax-notice ax-notice-bad" role="alert">{error}</p>}

          {!isLogin && (
            <div className="ax-field">
              <label htmlFor="fullName">Full name</label>
              <input id="fullName" name="fullName" className="ax-input" type="text" required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
          )}

          <div className="ax-field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" className="ax-input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>

          <div className="ax-field">
            <label htmlFor="password">Password</label>
            <div className="pub-password">
              <input
                id="password"
                name="password"
                className="ax-input"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isLogin ? undefined : 8}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                aria-describedby={isLogin ? undefined : 'password-hint'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff aria-hidden="true" size={20} /> : <Eye aria-hidden="true" size={20} />}
              </button>
            </div>
            {!isLogin && <small id="password-hint" className="ax-soft">At least 8 characters</small>}
          </div>

          <button type="submit" className="ax-btn ax-btn-main" disabled={loading}>
            {loading ? (isLogin ? 'Logging in…' : 'Creating your account…') : (isLogin ? 'Log in' : 'Create account')}
          </button>
        </form>

        <p>
          {isLogin ? 'New to Axiona?' : 'Already have an account?'}{' '}
          <button type="button" className="ax-cite" onClick={() => switchTo(!isLogin)}>{isLogin ? 'Create an account' : 'Log in'}</button>
        </p>
      </main>
    </div>
  )
}

export default LoginPage
