import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import { useAuthStore } from '@/stores/auth.js'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue') },
    { path: '/mon-espace', name: 'mon-espace', component: () => import('@/views/MySpaceView.vue'), meta: { requiresAuth: true } },
    { path: '/billets', name: 'billets', component: () => import('@/views/TicketsView.vue') },
    { path: '/restauration', name: 'restauration', component: () => import('@/views/FoodView.vue') },
    { path: '/merch', name: 'merch', component: () => import('@/views/MerchView.vue') },
    { path: '/panier', name: 'panier', component: () => import('@/views/CartView.vue') },
    {
      path: '/paiement',
      name: 'paiement',
      component: () => import('@/views/CheckoutView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mon-billet',
      name: 'mon-billet',
      component: () => import('@/views/MyTicketView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mon-billet/:orderId',
      name: 'mon-billet-detail',
      component: () => import('@/views/MyTicketView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/espace-prestataire',
      name: 'espace-prestataire',
      component: () => import('@/views/ProviderSpaceView.vue'),
      meta: { requiresAuth: true, requiresRole: 'prestataire' },
    },
    { path: '/contact', name: 'contact', component: () => import('@/views/ContactView.vue') },
  ],
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  auth.syncFromStorage()

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    }
  }
  if (to.meta.requiresRole && auth.user?.role !== to.meta.requiresRole) {
    return { name: 'home' }
  }
  return true
})

export default router
