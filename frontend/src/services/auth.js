import { users } from '../datasource/data.js'
import {
  ServiceError,
  clearSession,
  generateSessionId,
  getSession,
  setSession,
} from './session.js'

function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    login: user.login,
    email: user.email,
    role: user.role,
    providerId: user.providerId ?? null,
  }
}

/**
 * Authentifie un utilisateur depuis la source de données locale (S3).
 * Interface alignée sur future route POST /auth/login (S4).
 */
export async function login(loginOrEmail, password) {
  const identifier = typeof loginOrEmail === 'string' ? loginOrEmail.trim() : ''
  const secret = typeof password === 'string' ? password : ''

  if (!identifier || !secret) {
    throw new ServiceError('INVALID_CREDENTIALS', 'Missing credentials.', 400)
  }

  const matched = users.find((u) => {
    const matchesLogin = u.login === identifier
    const matchesEmail = u.email && u.email.toLowerCase() === identifier.toLowerCase()
    return (matchesLogin || matchesEmail) && u.password === secret
  })

  if (!matched) {
    throw new ServiceError('INVALID_CREDENTIALS', 'Invalid login or password.', 401)
  }

  const session = {
    sessionId: generateSessionId(),
    user: sanitizeUser(matched),
    createdAt: new Date().toISOString(),
  }

  setSession(session)
  return session
}

/**
 * Ferme la session courante (aligné sur POST /auth/logout en S4).
 */
export async function logout() {
  clearSession()
}

/**
 * Retourne la session active (aligné sur GET /auth/me en S4).
 */
export function getCurrentSession() {
  return getSession()
}
