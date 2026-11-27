import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import * as authService from '@/services/auth.js'
import i18n, { localize } from '@/i18n'

export const useAuthStore = defineStore('auth', () => {
  const initial = authService.getCurrentSession()
  const sessionId = ref(initial?.sessionId || null)
  const user = ref(initial?.user || null)

  const isAuthenticated = computed(() => Boolean(sessionId.value && user.value?._id))

  const displayName = computed(() => {
    if (!user.value) return ''
    if (typeof user.value.name === 'object') {
      return localize(user.value.name, i18n.global.locale.value)
    }
    return user.value.name || user.value.login || ''
  })

  function syncFromStorage() {
    const current = authService.getCurrentSession()
    sessionId.value = current?.sessionId || null
    user.value = current?.user || null
  }

  async function login({ login, password }) {
    const session = await authService.login(login, password)
    sessionId.value = session.sessionId
    user.value = session.user
    return session
  }

  async function logout() {
    await authService.logout()
    sessionId.value = null
    user.value = null
  }

  return {
    sessionId,
    user,
    isAuthenticated,
    displayName,
    syncFromStorage,
    login,
    logout,
  }
})
