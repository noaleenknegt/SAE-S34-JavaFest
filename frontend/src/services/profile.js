import {
  users,
  mealReservations,
  orders as seedOrders,
  mealSlots,
  meals,
  merchOrders,
  merchItems,
  personalPlannings,
  performances,
  providers,
  locations,
} from '@/datasource/data.js'
import { requireAuthenticatedUser } from './session.js'
import { getTicketsForUser, getMealPickupsForUser } from './orders.js'
import { readJsonStorage } from './storage.js'

/** Retourne les informations et activités du seul festivalier connecté. */
export async function getMyProfile(userId) {
  const session = requireAuthenticatedUser(userId)
  const user = users.find((entry) => entry._id === session.user._id)
  if (!user || user.role !== 'public') {
    throw new Error('Profil festivalier introuvable.')
  }

  const tickets = await getTicketsForUser(userId)
  const mealPickups = await getMealPickupsForUser(userId)

  const myMealReservations = mealReservations
    .filter((reservation) => reservation.userId === userId)
    .map((reservation) => {
      const slot = mealSlots.find((entry) => entry._id === reservation.slotId)
      return {
        ...reservation,
        slot,
        items: reservation.items.map((line) => ({
          ...line,
          meal: meals.find((meal) => meal._id === line.mealId),
        })),
        provider: providers.find((provider) => provider._id === slot?.providerId),
      }
    })

  const myMerchOrders = merchOrders
    .filter((order) => order.userId === userId)
    .map((order) => ({
      ...order,
      items: order.items.map((line) => ({
        ...line,
        product: merchItems.find((product) => product._id === line.itemId),
      })),
    }))

  // Les achats récents du panier sont enregistrés dans le stockage des commandes.
  // Le type `item` correspond au merchandising dans le panier actuel.
  const storedOrders = readJsonStorage('javafest_orders_v1', seedOrders)
  const merchFromCheckout = storedOrders
    .filter((order) => order.userId === userId)
    .map((order) => ({ ...order, items: (order.items || []).filter((line) => line.type === 'item') }))
    .filter((order) => order.items.length > 0)
    .map((order) => ({
      _id: order._id,
      userId: order.userId,
      total: order.items.reduce((sum, line) => sum + Number(line.unitPrice || 0) * Number(line.quantity || 0), 0),
      status: order.status,
      date: order.createdAt,
      items: order.items.map((line) => ({
        ...line,
        size: line.options?.size ?? null,
        color: line.options?.color ?? null,
        product: merchItems.find((product) => product._id === line.itemId),
      })),
    }))
  myMerchOrders.push(...merchFromCheckout)

  const planning = personalPlannings.find((entry) => entry.userId === userId)
  const myPerformances = (planning?.performanceIds || [])
    .map((performanceId) => {
      const performance = performances.find((entry) => entry._id === performanceId)
      if (!performance) return null
      const artist = providers.find((entry) => entry._id === performance.artistId)
      const location = locations.find((entry) => entry._id === performance.locationId)
      return { ...performance, artist, location }
    })
    .filter(Boolean)
    .sort((a, b) => a.start.localeCompare(b.start))

  return { user: { _id: user._id, name: user.name, login: user.login, email: user.email }, tickets, mealPickups, mealReservations: myMealReservations, merchOrders: myMerchOrders, performances: myPerformances }
}
