import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { API_BASE_URL } from '../config/api'
import { UserProfile } from '../services/api'
import { SESSION_EXPIRED_EVENT, authFetch, clearToken, getToken, saveToken } from '../services/session'

interface AuthContextType {
  user: UserProfile | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, fullName: string) => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  logout: () => void
  updateRoadmapCompleted: (completed: boolean) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

const roadmapKey = (userId: string) => `roadmap_completed_${userId}`

const request = async (path: string, options: RequestInit = {}) => {
  const response = await authFetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json' }
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || body.message || 'Something went wrong. Please try again.')
  return body
}

const hasRoadmap = async (userId: string): Promise<boolean> => {
  if (localStorage.getItem(roadmapKey(userId)) === 'true') return true
  const response = await authFetch(`${API_BASE_URL}/pipeline/roadmap/${userId}`).catch(() => null)
  return response?.ok ?? false
}

const toProfile = async (account: any): Promise<UserProfile> => ({
  id: account.id,
  fullName: account.fullName,
  email: account.email,
  avatar: account.avatarUrl || undefined,
  role: account.isAdmin ? 'Admin' : 'Student',
  isAdmin: !!account.isAdmin,
  coursesCompleted: 0,
  streakDays: 0,
  totalNotes: 0,
  weeklyActivity: '0h',
  joinedDate: account.createdAt,
  lastActive: new Date().toISOString(),
  roadmapCompleted: await hasRoadmap(account.id),
  preferences: { theme: 'light', notifications: true, language: 'en' }
})

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Restore the session after a page reload
  useEffect(() => {
    const restore = async () => {
      if (getToken()) {
        try {
          setUser(await toProfile((await request('/auth/me')).user))
        } catch (error) {
          console.warn('Could not restore the session:', error)
        }
      }
      setIsLoading(false)
    }
    restore()

    const onExpired = () => setUser(null)
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  const startSession = async (path: string, credentials: Record<string, string>) => {
    clearToken()
    const { token, user: account } = await request(path, { method: 'POST', body: JSON.stringify(credentials) })
    saveToken(token)
    setUser(await toProfile(account))
  }

  const login = (email: string, password: string) => startSession('/auth/login', { email, password })

  const register = (email: string, password: string, fullName: string) =>
    startSession('/auth/register', { email, password, fullName })

  const changePassword = async (currentPassword: string, newPassword: string) => {
    const { token } = await request('/auth/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword })
    })
    saveToken(token)
  }

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  const updateRoadmapCompleted = (completed: boolean) => {
    if (!user) return
    setUser({ ...user, roadmapCompleted: completed })
    localStorage.setItem(roadmapKey(user.id), JSON.stringify(completed))
  }

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isLoading,
      login,
      register,
      changePassword,
      logout,
      updateRoadmapCompleted
    }}>
      {children}
    </AuthContext.Provider>
  )
}
