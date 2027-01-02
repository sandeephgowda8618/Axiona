const TOKEN_KEY = 'auth_token'

export const SESSION_EXPIRED_EVENT = 'axiona:session-expired'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const saveToken = (token: string) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

/** Drop the token and let AuthContext return the user to the login page. */
export const expireSession = () => {
  if (!getToken()) return
  clearToken()
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
}

/** fetch for the Axiona API: adds the login token and ends the session on 401. */
export const authFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const headers = new Headers(options.headers)
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(url, { ...options, headers })
  if (response.status === 401 && token) expireSession()
  return response
}
