// Abstraction de stockage clé/valeur (localStorage navigateur + fallback mémoire pour tests/SSR)
const memoryFallback = new Map()

function getNativeStorage() {
  try {
    if (
      typeof globalThis !== 'undefined' &&
      globalThis.localStorage &&
      typeof globalThis.localStorage.getItem === 'function' &&
      typeof globalThis.localStorage.setItem === 'function' &&
      typeof globalThis.localStorage.removeItem === 'function'
    ) {
      return globalThis.localStorage
    }
  } catch {
    // localStorage bloqué (navigation privée stricte / environnement restreint)
  }
  return null
}

export function readStorage(key) {
  const native = getNativeStorage()
  if (native) {
    return native.getItem(key)
  }
  return memoryFallback.has(key) ? memoryFallback.get(key) : null
}

export function writeStorage(key, value) {
  const native = getNativeStorage()
  if (native) {
    native.setItem(key, value)
    return
  }
  memoryFallback.set(key, String(value))
}

export function removeStorage(key) {
  const native = getNativeStorage()
  if (native) {
    native.removeItem(key)
    return
  }
  memoryFallback.delete(key)
}

export function readJsonStorage(key, fallback = null) {
  const raw = readStorage(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function writeJsonStorage(key, value) {
  writeStorage(key, JSON.stringify(value))
}
