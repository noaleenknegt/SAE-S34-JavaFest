import { readJsonStorage, writeJsonStorage, removeStorage } from './storage.js'

const SESSION_STORAGE_KEY = 'javafest_session_v1'

export class ServiceError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'ServiceError'
    this.code = code
    this.status = status
  }
}

export function generateSessionId() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID()
  }
  const randA = Math.random().toString(36).slice(2, 10)
  const randB = Math.random().toString(36).slice(2, 10)
  return `jf-${Date.now().toString(36)}-${randA}-${randB}`
}

export function getSession() {
  const session = readJsonStorage(SESSION_STORAGE_KEY, null)
  if (!session || !session.sessionId || !session.user?._id) {
    return null
  }
  return session
}

export function setSession(session) {
  writeJsonStorage(SESSION_STORAGE_KEY, session)
  return session
}

export function clearSession() {
  removeStorage(SESSION_STORAGE_KEY)
}

/**
 * Contrôle centralisé d'authentification et de droits côté front (S3).
 * Mimique la vérification de session et de propriété effectuée par l'API en S4.
 */
export function requireAuthenticatedUser(expectedUserId = null) {
  const session = getSession()
  if (!session) {
    throw new ServiceError('UNAUTHORIZED', 'Authentication required.', 401)
  }
  if (expectedUserId !== null && session.user._id !== expectedUserId) {
    throw new ServiceError('FORBIDDEN', 'Access denied for this user.', 403)
  }
  return session
}

/**
 * Contrôle centralisé d'accès prestataire côté front (S3).
 * Vérifie que la session active appartient au rôle "prestataire" et correspond
 * au prestataire ciblé (aucune fuite entre stands, et accès interdit aux admins).
 */
export function requireProviderUser(expectedProviderId = null) {
  const session = getSession()
  if (!session) {
    throw new ServiceError('UNAUTHORIZED', 'Authentication required.', 401)
  }
  if (session.user.role !== 'prestataire' || !session.user.providerId) {
    throw new ServiceError('FORBIDDEN', 'Provider role required.', 403)
  }
  if (expectedProviderId !== null && session.user.providerId !== expectedProviderId) {
    throw new ServiceError('FORBIDDEN', 'Access denied for this provider.', 403)
  }
  return session
}
