import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { ticketTypes, merchItems, mealSlots } from '@/datasource/data.js'

// Stock total disponible pour un article (sans tenir compte du panier).
// - Pass 1 jour : le stock est géré JOUR PAR JOUR (quantityLeftByDay)
// - Autres pass : quantityLeft
// - Merch : stock de la variante (taille + couleur)
function stockOf(type, itemId, options = {}) {
  if (type === 'ticket') {
    const ticket = ticketTypes.find((t) => t._id === itemId)
    if (!ticket) return 0
    if (ticket.quantityLeftByDay) {
      return options.day ? (ticket.quantityLeftByDay[options.day] ?? 0) : 0
    }
    return ticket.quantityLeft ?? 0
  }
  if (type === 'item') {
    // Merch : le stock est celui de la variante (taille + couleur) choisie
    const item = merchItems.find((m) => m._id === itemId)
    const variant = item?.variants?.find(
      (v) => v.size === (options.size ?? null) && v.color === (options.color ?? null)
    )
    return variant ? variant.stock : 0
  }
  if (type === 'meal') {
    // Repas : le stock est le nombre de couverts restants sur le créneau de retrait choisi
    const slot = mealSlots.find((s) => s._id === options.slotId)
    return slot ? slot.seatsLeft : 0
  }
  return 0
}

export const useCartStore = defineStore('cart', () => {
  const lines = ref([])

  // Quantité déjà dans le panier pour un article.
  // Les options servent de filtre : { day } pour un pass 1 jour, { size, color } pour le merch.
  // Sans options, on compte toutes les lignes de l'article.
  function quantityInCart(type, itemId, options = {}) {
    // Repas : un créneau a un nombre de couverts commun à TOUS les plats du créneau
    if (type === 'meal' && options.slotId) {
      return lines.value
        .filter((l) => l.type === 'meal' && l.options?.slotId === options.slotId)
        .reduce((sum, l) => sum + l.quantity, 0)
    }
    return lines.value
      .filter(
        (l) =>
          l.type === type &&
          l.itemId === itemId &&
          Object.entries(options).every(([key, value]) => l.options?.[key] === value)
      )
      .reduce((sum, l) => sum + l.quantity, 0)
  }

  // Stock encore disponible (stock - ce qui est déjà dans le panier)
  function remainingStock(type, itemId, options = {}) {
    return stockOf(type, itemId, options) - quantityInCart(type, itemId, options)
  }

  // Quantité maximale que PEUT atteindre une ligne du panier
  function maxForLine(line) {
    const others = quantityInCart(line.type, line.itemId, line.options) - line.quantity
    return Math.max(0, stockOf(line.type, line.itemId, line.options) - others)
  }

  function addItem(type, item, options = {}, quantity = 1) {
    const allowed = Math.min(quantity, remainingStock(type, item._id, options))
    if (allowed < 1) return

    const existing = lines.value.find(
      (l) =>
        l.type === type &&
        l.itemId === item._id &&
        JSON.stringify(l.options) === JSON.stringify(options)
    )
    if (existing) {
      existing.quantity += allowed
    } else {
      lines.value.push({
        type,
        itemId: item._id,
        name: item.name,
        unitPrice: item.price,
        quantity: allowed,
        options,
      })
    }
  }

  // Fixe la quantité d'une ligne (entre 1 et le stock disponible)
  function setQuantity(index, quantity) {
    const line = lines.value[index]
    if (!line) return
    const max = Math.max(1, maxForLine(line))
    line.quantity = Math.min(Math.max(1, Math.floor(quantity) || 1), max)
  }

  function increaseLine(index) {
    const line = lines.value[index]
    if (line) setQuantity(index, line.quantity + 1)
  }

  function decreaseLine(index) {
    const line = lines.value[index]
    if (line) setQuantity(index, line.quantity - 1)
  }

  function removeLine(index) {
    lines.value.splice(index, 1)
  }

  function clear() {
    lines.value = []
  }

  const total = computed(() => lines.value.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0))
  const count = computed(() => lines.value.reduce((sum, l) => sum + l.quantity, 0))

  return {lines,total,count,addItem,removeLine,clear,quantityInCart,remainingStock,maxForLine,setQuantity,increaseLine,decreaseLine,}
})