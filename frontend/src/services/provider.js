import {
  contactMessages as seedContactMessages,
  festival,
  footfallRecords,
  guestbookMessages,
  locations,
  mealReservations,
  meals,
  mealSlots,
  merchItems,
  merchOrders,
  performances,
  providers,
  users,
} from '../datasource/data.js'
import { ServiceError, requireProviderUser } from './session.js'
import { readJsonStorage, removeStorage, writeJsonStorage } from './storage.js'

const CONTACT_MESSAGES_STORAGE_KEY = 'javafest_provider_contacts_v1'

function cloneData(value) {
  return JSON.parse(JSON.stringify(value))
}

function loadContactMessages() {
  let stored = readJsonStorage(CONTACT_MESSAGES_STORAGE_KEY, null)
  if (!Array.isArray(stored)) {
    stored = cloneData(seedContactMessages)
    writeJsonStorage(CONTACT_MESSAGES_STORAGE_KEY, stored)
  }
  return stored
}

function saveContactMessages(messages) {
  writeJsonStorage(CONTACT_MESSAGES_STORAGE_KEY, messages)
}

export function resetProviderStore() {
  removeStorage(CONTACT_MESSAGES_STORAGE_KEY)
}

function sanitizeOwner(user) {
  if (!user) return null
  return {
    _id: user._id,
    name: cloneData(user.name),
    login: user.login,
    email: user.email,
    role: user.role,
    providerId: user.providerId ?? null,
  }
}

function findProviderOrThrow(providerId) {
  const normalizedId = typeof providerId === 'string' ? providerId.trim() : ''
  const provider = providers.find((p) => p._id === normalizedId)
  if (!provider) {
    throw new ServiceError('PROVIDER_NOT_FOUND', 'Provider stand not found.', 404)
  }
  return provider
}

function sortByDateDesc(a, b) {
  return new Date(b.date || b.start || 0).getTime() - new Date(a.date || a.start || 0).getTime()
}

function sortByStartAsc(a, b) {
  return new Date(a.start || 0).getTime() - new Date(b.start || 0).getTime()
}

/**
 * Retourne les informations du stand du prestataire authentifié.
 * Interface unique S3 (remplaçable par GET /api/prestataires/:id/stand en S4).
 */
export async function getProviderStand(providerId) {
  requireProviderUser(providerId)

  const provider = findProviderOrThrow(providerId)
  const location = provider.locationId
    ? locations.find((l) => l._id === provider.locationId) || null
    : null
  const owner = users.find((u) => u._id === provider.ownerId) || null

  return {
    provider: cloneData(provider),
    location: location ? cloneData(location) : null,
    owner: sanitizeOwner(owner),
    festival: {
      name: festival.name,
      edition: festival.edition,
      startDate: festival.startDate,
      endDate: festival.endDate,
      address: festival.address,
      openingHours: cloneData(festival.openingHours),
    },
  }
}

/**
 * Retourne exclusivement les demandes et activités associées au prestataire authentifié.
 * Interface unique S3 (remplaçable par GET /api/prestataires/:id/demandes en S4).
 */
export async function getProviderRequests(providerId) {
  requireProviderUser(providerId)

  const provider = findProviderOrThrow(providerId)
  const userMap = new Map(users.map((u) => [u._id, u]))
  const mealMap = new Map(meals.map((m) => [m._id, m]))
  const merchMap = new Map(merchItems.map((m) => [m._id, m]))
  const locationMap = new Map(locations.map((l) => [l._id, l]))

  const storedContacts = loadContactMessages()
  const providerContacts = storedContacts
    .filter((msg) => msg.providerId === provider._id)
    .map((msg) => cloneData(msg))
    .sort(sortByDateDesc)

  const providerSlots = mealSlots.filter((slot) => slot.providerId === provider._id)
  const slotMap = new Map(providerSlots.map((slot) => [slot._id, slot]))

  const providerMealReservations = mealReservations
    .filter((res) => slotMap.has(res.slotId))
    .map((res) => {
      const slot = slotMap.get(res.slotId)
      const customer = userMap.get(res.userId)
      return {
        ...cloneData(res),
        customerName: customer ? cloneData(customer.name) : res.userId,
        customerEmail: customer?.email || null,
        slotStart: slot?.start || null,
        slotEnd: slot?.end || null,
        items: (res.items || []).map((item) => {
          const meal = mealMap.get(item.mealId)
          return {
            mealId: item.mealId,
            name: meal ? cloneData(meal.name) : item.mealId,
            quantity: item.quantity,
            unitPrice: meal?.price ?? null,
          }
        }),
      }
    })
    .sort(sortByDateDesc)

  const providerGuestbook = guestbookMessages
    .filter((entry) => entry.artistId === provider._id)
    .map((entry) => cloneData(entry))
    .sort(sortByDateDesc)

  const hasBoutiqueService = Array.isArray(provider.services) && provider.services.includes('boutique')
  const providerMerchOrders = hasBoutiqueService
    ? merchOrders
        .map((order) => {
          const customer = userMap.get(order.userId)
          return {
            ...cloneData(order),
            customerName: customer ? cloneData(customer.name) : order.userId,
            customerEmail: customer?.email || null,
            items: (order.items || []).map((item) => {
              const merchItem = merchMap.get(item.itemId)
              return {
                ...cloneData(item),
                name: merchItem ? cloneData(merchItem.name) : item.itemId,
              }
            }),
          }
        })
        .sort(sortByDateDesc)
    : []

  const providerPerformances = performances
    .filter((perf) => perf.artistId === provider._id)
    .map((perf) => {
      const stage = locationMap.get(perf.locationId)
      return {
        ...cloneData(perf),
        locationName: stage ? cloneData(stage.name) : perf.locationId,
      }
    })
    .sort(sortByStartAsc)

  const footfallTotal = footfallRecords
    .filter((rec) => rec.providerId === provider._id)
    .reduce((sum, rec) => sum + (Number(rec.count) || 0), 0)

  const unreadContacts = providerContacts.filter((msg) => !msg.read).length
  const totalRequests =
    providerContacts.length +
    providerMealReservations.length +
    providerGuestbook.length +
    providerMerchOrders.length

  return {
    contactMessages: providerContacts,
    mealReservations: providerMealReservations,
    guestbookMessages: providerGuestbook,
    merchOrders: providerMerchOrders,
    performances: providerPerformances,
    summary: {
      totalRequests,
      unreadContacts,
      mealReservationsCount: providerMealReservations.length,
      guestbookCount: providerGuestbook.length,
      merchOrdersCount: providerMerchOrders.length,
      performancesCount: providerPerformances.length,
      footfallTotal,
    },
  }
}

/**
 * Retourne le tableau de bord complet du stand (informations + demandes associées).
 * Interface unique S3 (remplaçable par GET /api/prestataires/:id/espace en S4).
 */
export async function getProviderDashboard(providerId) {
  const [stand, requests] = await Promise.all([
    getProviderStand(providerId),
    getProviderRequests(providerId),
  ])
  return {
    ...stand,
    requests,
  }
}

/**
 * Marque un message de contact du prestataire comme lu ou non lu.
 * Interface unique S3 (remplaçable par PATCH /api/prestataires/:id/demandes/contact/:messageId en S4).
 */
export async function markContactMessageRead(providerId, messageId, read = true) {
  requireProviderUser(providerId)

  const normalizedMessageId = typeof messageId === 'string' ? messageId.trim() : ''
  const messages = loadContactMessages()
  const target = messages.find(
    (msg) => msg._id === normalizedMessageId && msg.providerId === providerId
  )

  if (!target) {
    throw new ServiceError('MESSAGE_NOT_FOUND', 'Contact message not found.', 404)
  }

  target.read = Boolean(read)
  saveContactMessages(messages)
  return cloneData(target)
}
