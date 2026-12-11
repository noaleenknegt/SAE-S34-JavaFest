import {
  festival,
  meals,
  mealSlots,
  merchItems,
  orders as seedOrders,
  tickets as seedTickets,
  ticketTypes,
} from '../datasource/data.js'
import { ServiceError, requireAuthenticatedUser } from './session.js'
import { readJsonStorage, writeJsonStorage, removeStorage } from './storage.js'

const ORDERS_STORAGE_KEY = 'javafest_orders_v1'
const TICKETS_STORAGE_KEY = 'javafest_tickets_v1'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const DEFAULT_DAYS_BY_SCOPE = {
  '2-jours': ['2027-07-09', '2027-07-10'],
  '3-jours': ['2027-07-09', '2027-07-10', '2027-07-11'],
  '4-jours': ['2027-07-08', '2027-07-09', '2027-07-10', '2027-07-11'],
}

function cloneData(value) {
  return JSON.parse(JSON.stringify(value))
}

function loadStore() {
  let storedOrders = readJsonStorage(ORDERS_STORAGE_KEY, null)
  let storedTickets = readJsonStorage(TICKETS_STORAGE_KEY, null)

  if (!Array.isArray(storedOrders)) {
    storedOrders = cloneData(seedOrders)
    writeJsonStorage(ORDERS_STORAGE_KEY, storedOrders)
  }
  if (!Array.isArray(storedTickets)) {
    storedTickets = cloneData(seedTickets)
    writeJsonStorage(TICKETS_STORAGE_KEY, storedTickets)
  }

  return { orders: storedOrders, tickets: storedTickets }
}

function saveStore(orders, tickets) {
  writeJsonStorage(ORDERS_STORAGE_KEY, orders)
  writeJsonStorage(TICKETS_STORAGE_KEY, tickets)
}

export function resetOrdersStore() {
  removeStorage(ORDERS_STORAGE_KEY)
  removeStorage(TICKETS_STORAGE_KEY)
}

function generateUniqueTicketCode(existingTickets) {
  const usedCodes = new Set(existingTickets.map((t) => t.code || t.qrCode))
  for (let attempt = 0; attempt < 100; attempt++) {
    let suffix = ''
    for (let i = 0; i < 4; i++) {
      suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
    }
    const candidate = `JF27-${suffix}`
    if (!usedCodes.has(candidate)) {
      return candidate
    }
  }
  return `JF27-${Date.now().toString(36).slice(-4).toUpperCase()}`
}

function generateOrderId(existingOrders) {
  let maxSeq = 0
  for (const order of existingOrders) {
    const match = String(order._id || '').match(/JF-2027-(\d+)/)
    if (match) {
      maxSeq = Math.max(maxSeq, Number.parseInt(match[1], 10))
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(4, '0')
  return `JF-2027-${nextSeq}`
}

function resolveValidDays(ticketType, rawDay) {
  if (Array.isArray(rawDay) && rawDay.length > 0) {
    return rawDay
  }
  if (typeof rawDay === 'string' && rawDay.trim()) {
    return [rawDay.trim()]
  }
  if (ticketType?.scope && DEFAULT_DAYS_BY_SCOPE[ticketType.scope]) {
    return DEFAULT_DAYS_BY_SCOPE[ticketType.scope]
  }
  if (Array.isArray(ticketType?.day) && ticketType.day.length > 0) {
    return ticketType.day
  }
  if (typeof ticketType?.day === 'string' && ticketType.day.trim()) {
    return [ticketType.day.trim()]
  }
  return []
}

function resolvePassName(ticket, ticketType) {
  if (ticketType?.name) {
    return {
      fr: ticketType.name.fr || String(ticketType.name),
      en: ticketType.name.en || String(ticketType.name),
    }
  }
  if (ticket.passName && typeof ticket.passName === 'object') {
    return ticket.passName
  }
  return {
    fr: ticket.passName || 'Pass Festival',
    en: ticket.passName || 'Festival Pass',
  }
}

function enrichTicket(ticket, orderMap) {
  const ticketType = ticketTypes.find((tt) => tt._id === ticket.ticketTypeId) || null
  const order = orderMap.get(ticket.orderId) || null
  const code = ticket.code || ticket.qrCode
  const quantity = Math.max(1, Number(ticket.quantity) || 1)
  const unitPrice = Number(ticket.unitPrice ?? ticketType?.price ?? 0)
  const totalPrice = Number(ticket.totalPrice ?? unitPrice * quantity)

  return {
    ...ticket,
    code,
    qrCode: ticket.qrCode || code,
    orderId: ticket.orderId,
    orderNumber: order?.orderNumber || ticket.orderId,
    orderStatus: order?.status || 'confirmed',
    passCode: ticketType?.code || ticket.passCode || 'PASS',
    passName: resolvePassName(ticket, ticketType),
    scope: ticketType?.scope || ticket.scope || null,
    validDays:
      Array.isArray(ticket.validDays) && ticket.validDays.length > 0
        ? ticket.validDays
        : resolveValidDays(ticketType, ticket.day),
    quantity,
    unitPrice,
    totalPrice,
    edition: ticket.edition || festival.edition,
    festivalName: ticket.festivalName || festival.name,
    location: ticket.location || festival.address,
  }
}

/**
 * Crée une commande et génère les billets associés pour l'utilisateur connecté.
 * Interface unique S3 (remplaçable par POST /orders en S4).
 */
export async function createOrder(userId, cartLines, options = {}) {
  const session = requireAuthenticatedUser(userId)

  if (!Array.isArray(cartLines) || cartLines.length === 0) {
    throw new ServiceError('EMPTY_CART', 'Cart is empty.', 400)
  }

  const { orders, tickets } = loadStore()
  const nowIso = new Date().toISOString()
  const orderId = generateOrderId(orders)

  const holderName =
    (typeof options.holderName === 'string' && options.holderName.trim()) ||
    (typeof session.user.name === 'string'
      ? session.user.name
      : session.user.name?.fr || session.user.login)
  const holderEmail =
    (typeof options.holderEmail === 'string' && options.holderEmail.trim()) ||
    session.user.email ||
    ''

  const normalizedLines = []
  const createdTickets = []
  let orderTotal = 0

  // Phase 1 : validation de TOUTES les lignes (cumul des quantités par stock),
  // les mutations de stock sont appliquées seulement en phase 2 (atomicité).
  const demand = new Map()
  const stockMutations = []
  function reserve(key, qty, available, apply) {
    const total = (demand.get(key) || 0) + qty
    if (total > available) {
      throw new ServiceError('OUT_OF_STOCK', 'Not enough stock remaining.', 409)
    }
    demand.set(key, total)
    stockMutations.push(() => apply(qty))
  }

  for (const line of cartLines) {
    const qty = Math.max(1, Number.parseInt(line.quantity, 10) || 1)

    if (line.type === 'ticket') {
      const ticketType = ticketTypes.find((tt) => tt._id === line.itemId)
      if (!ticketType) {
        throw new ServiceError('INVALID_TICKET_TYPE', `Unknown pass: ${line.itemId}`, 400)
      }
      const byDay = ticketType.quantityLeftByDay
      const requestedDay = typeof line.options?.day === 'string' ? line.options.day.trim() : ''
      if (byDay) {
        if (!requestedDay) {
          throw new ServiceError('MISSING_DAY', 'Day selection is required for this pass.', 400)
        }
        reserve(
          `ticket:${ticketType._id}:${requestedDay}`,
          qty,
          Number(byDay[requestedDay] ?? 0),
          (n) => {
            byDay[requestedDay] = Math.max(0, (byDay[requestedDay] ?? 0) - n)
          }
        )
      } else if (typeof ticketType.quantityLeft === 'number') {
        reserve(`ticket:${ticketType._id}`, qty, ticketType.quantityLeft, (n) => {
          ticketType.quantityLeft = Math.max(0, ticketType.quantityLeft - n)
        })
      }

      const unitPrice = Number(ticketType.price ?? line.unitPrice ?? 0)
      const totalPrice = unitPrice * qty
      const chosenDay = line.options?.day ?? null
      const validDays = resolveValidDays(ticketType, chosenDay)

      if (ticketType.scope === '1-jour' && validDays.length === 0) {
        throw new ServiceError('MISSING_DAY', 'Day selection is required for 1-day pass.', 400)
      }

      const code = generateUniqueTicketCode([...tickets, ...createdTickets])
      const ticketRecord = {
        _id: `t-${Date.now().toString(36)}-${createdTickets.length + 1}`,
        orderId,
        ticketTypeId: ticketType._id,
        userId,
        holderName,
        holderEmail,
        day: chosenDay,
        validDays,
        quantity: qty,
        unitPrice,
        totalPrice,
        code,
        qrCode: code,
        purchaseDate: nowIso,
        edition: festival.edition,
        festivalName: festival.name,
        location: festival.address,
        used: false,
      }

      createdTickets.push(ticketRecord)
      orderTotal += totalPrice
      normalizedLines.push({
        type: 'ticket',
        itemId: ticketType._id,
        quantity: qty,
        unitPrice,
        options: line.options || {},
      })
    } else if (line.type === 'meal') {
      const meal = meals.find((m) => m._id === line.itemId)
      const slot = mealSlots.find((s) => s._id === line.options?.slotId)
      if (!meal) {
        throw new ServiceError('INVALID_MEAL', `Unknown dish: ${line.itemId}`, 400)
      }
      if (!slot || slot.providerId !== meal.providerId) {
        throw new ServiceError('MISSING_SLOT', 'A valid pickup slot is required.', 400)
      }
      // Les couverts d'un créneau sont partagés entre tous les plats retirés à cette heure
      reserve(`slot:${slot._id}`, qty, slot.seatsLeft, (n) => {
        slot.seatsLeft = Math.max(0, slot.seatsLeft - n)
      })

      const unitPrice = Number(meal.price)
      orderTotal += unitPrice * qty
      normalizedLines.push({
        type: 'meal',
        itemId: meal._id,
        quantity: qty,
        unitPrice,
        options: { providerId: meal.providerId, slotId: slot._id },
      })
    } else {
      const merchItem = merchItems.find((m) => m._id === line.itemId)
      if (merchItem) {
        const size = line.options?.size ?? null
        const color = line.options?.color ?? null
        const variant = merchItem.variants?.find((v) => v.size === size && v.color === color)
        if (!variant) {
          throw new ServiceError('OUT_OF_STOCK', 'Unknown product variant.', 409)
        }
        reserve(`item:${merchItem._id}:${size}:${color}`, qty, variant.stock, (n) => {
          variant.stock = Math.max(0, variant.stock - n)
        })
      }

      const unitPrice = Number(line.unitPrice ?? 0)
      orderTotal += unitPrice * qty
      normalizedLines.push({
        type: line.type || 'item',
        itemId: line.itemId,
        quantity: qty,
        unitPrice,
        options: line.options || {},
      })
    }
  }

  // Phase 2 : toutes les lignes sont valides, on décrémente les stocks
  stockMutations.forEach((mutate) => mutate())

  const orderRecord = {
    _id: orderId,
    orderNumber: orderId,
    userId,
    holderName,
    holderEmail,
    items: normalizedLines,
    total: orderTotal,
    status: 'confirmed',
    createdAt: nowIso,
  }

  const nextOrders = [orderRecord, ...orders]
  const nextTickets = [...createdTickets, ...tickets]
  saveStore(nextOrders, nextTickets)

  const orderMap = new Map(nextOrders.map((o) => [o._id, o]))
  return {
    order: orderRecord,
    tickets: createdTickets.map((t) => enrichTicket(t, orderMap)),
  }
}

/**
 * Retourne exclusivement les billets de l'utilisateur authentifié.
 * Interface unique S3 (remplaçable par GET /tickets en S4).
 */
export async function getTicketsForUser(userId) {
  requireAuthenticatedUser(userId)

  const { orders, tickets } = loadStore()
  const orderMap = new Map(orders.map((o) => [o._id, o]))

  return tickets
    .filter((ticket) => ticket.userId === userId)
    .map((ticket) => enrichTicket(ticket, orderMap))
    .sort((a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime())
}

/**
 * Retourne la commande et les billets associés uniquement si elle appartient à userId.
 * Ne divulgue aucune information sur l'existence d'une commande appartenant à un tiers.
 * Interface unique S3 (remplaçable par GET /orders/:orderId/tickets en S4).
 */
export async function getTicketByOrder(userId, orderId) {
  requireAuthenticatedUser(userId)

  const normalizedOrderId = typeof orderId === 'string' ? orderId.trim() : ''
  if (!normalizedOrderId) {
    throw new ServiceError('TICKET_NOT_FOUND', 'Ticket not found or access denied.', 404)
  }

  const { orders, tickets } = loadStore()
  const order = orders.find(
    (o) => (o._id === normalizedOrderId || o.orderNumber === normalizedOrderId) && o.userId === userId
  )

  if (!order) {
    throw new ServiceError('TICKET_NOT_FOUND', 'Ticket not found or access denied.', 404)
  }

  const orderMap = new Map(orders.map((o) => [o._id, o]))
  const matchingTickets = tickets
    .filter((t) => t.orderId === order._id && t.userId === userId)
    .map((t) => enrichTicket(t, orderMap))

  return {
    order,
    tickets: matchingTickets,
  }
}

/**
 * Retourne les retraits de repas (stand + créneau) des commandes de l'utilisateur.
 * Si orderId est fourni, ne retourne que ceux de cette commande.
 * Interface unique S3 (remplaçable par GET /commandes en S4).
 */
export async function getMealPickupsForUser(userId, orderId = '') {
  requireAuthenticatedUser(userId)

  const { orders } = loadStore()
  const pickups = []

  for (const order of orders) {
    if (order.userId !== userId) continue
    if (orderId && order._id !== orderId) continue

    const bySlot = new Map()
    for (const item of order.items || []) {
      if (item.type !== 'meal') continue
      const meal = meals.find((m) => m._id === item.itemId)
      const slot = mealSlots.find((s) => s._id === item.options?.slotId)
      if (!meal || !slot) continue

      if (!bySlot.has(slot._id)) {
        bySlot.set(slot._id, {
          orderId: order._id,
          providerId: slot.providerId,
          slotId: slot._id,
          start: slot.start,
          end: slot.end,
          lines: [],
          total: 0,
        })
      }
      const pickup = bySlot.get(slot._id)
      pickup.lines.push({ mealId: meal._id, name: meal.name, quantity: item.quantity, unitPrice: item.unitPrice })
      pickup.total += item.quantity * item.unitPrice
    }
    pickups.push(...bySlot.values())
  }

  return pickups.sort((a, b) => a.start.localeCompare(b.start))
}