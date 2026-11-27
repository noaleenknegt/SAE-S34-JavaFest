import { readJsonStorage, writeJsonStorage } from './storage.js'

export const CART_STORAGE_PREFIX = 'javafest_cart_v1'

export function cartKey(userId) {
  return `${CART_STORAGE_PREFIX}:${userId ? String(userId) : 'guest'}`
}

function isValidLine(l) {
  return (
    l &&
    typeof l === 'object' &&
    typeof l.type === 'string' &&
    l.itemId !== undefined &&
    Number.isFinite(l.unitPrice) &&
    Number.isFinite(l.quantity) &&
    l.quantity > 0
  )
}

export function loadCart(userId) {
  const saved = readJsonStorage(cartKey(userId), [])
  return Array.isArray(saved) ? saved.filter(isValidLine) : []
}

export function saveCart(userId, lines) {
  writeJsonStorage(cartKey(userId), Array.isArray(lines) ? lines : [])
}

function sameLine(a, b) {
  return (
    a.type === b.type &&
    a.itemId === b.itemId &&
    JSON.stringify(a.options ?? {}) === JSON.stringify(b.options ?? {})
  )
}

export function mergeLines(base, extra) {
  const result = base.map((l) => ({ ...l }))
  for (const line of extra) {
    const existing = result.find((l) => sameLine(l, line))
    if (existing) existing.quantity += line.quantity
    else result.push({ ...line })
  }
  return result
}

/** Fusionne le panier invité dans celui de l'utilisateur, vide l'invité, retourne le panier fusionné. */
export function mergeGuestIntoUser(userId) {
  if (!userId) return loadCart(null)
  const guest = loadCart(null)
  const merged = guest.length ? mergeLines(loadCart(userId), guest) : loadCart(userId)
  if (guest.length) {
    saveCart(userId, merged)
    saveCart(null, [])
  }
  return merged
}
