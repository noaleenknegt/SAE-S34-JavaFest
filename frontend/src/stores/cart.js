import { ref, computed, watch } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from '@/stores/auth.js'
import { loadCart, saveCart, mergeGuestIntoUser } from '@/services/cartStorage.js'

export const useCartStore = defineStore('cart', () => {
  const auth = useAuthStore()
  let ownerId = auth.user?._id || null
  const lines = ref(loadCart(ownerId))
  let switching = false

  // Persiste dans le panier du propriétaire courant uniquement
  watch(
    lines,
    (next) => {
      if (!switching) saveCart(ownerId, next)
    },
    { deep: true, flush: 'sync' }
  )

  function loadForUser(userId) {
    const id = userId || null
    switching = true
    try {
      lines.value = id && !ownerId ? mergeGuestIntoUser(id) : loadCart(id)
      ownerId = id
    } finally {
      switching = false
    }
  }

  watch(
    () => auth.user?._id || null,
    (id) => {
      if (id !== ownerId) loadForUser(id)
    },
    { flush: 'sync' }
  )

  // Session restaurée : fusionne un éventuel panier invité
  if (ownerId) {
    const merged = mergeGuestIntoUser(ownerId)
    lines.value = merged
  }

  function addItem(type, item, options = {}, quantity = 1) {
    const existing = lines.value.find(
      (l) =>
        l.type === type &&
        l.itemId === item._id &&
        JSON.stringify(l.options) === JSON.stringify(options)
    )
    if (existing) {
      existing.quantity += quantity
    } else {
      lines.value.push({
        type,
        itemId: item._id,
        name: item.name,
        unitPrice: item.price,
        quantity,
        options,
      })
    }
  }

  function removeLine(index) {
    lines.value.splice(index, 1)
  }

  function clear() {
    lines.value = []
  }

  function quantityInCart(type, itemId) {
    return lines.value
      .filter((l) => l.type === type && l.itemId === itemId)
      .reduce((sum, l) => sum + l.quantity, 0)
  }

  const total = computed(() => lines.value.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0))
  const count = computed(() => lines.value.reduce((sum, l) => sum + l.quantity, 0))

  return { lines, total, count, addItem, removeLine, clear, quantityInCart, loadForUser }
})
