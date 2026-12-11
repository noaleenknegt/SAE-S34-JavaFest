<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { getMyProfile } from '@/services/profile.js'
import { localize } from '@/i18n'
import { useI18n } from 'vue-i18n'

const auth = useAuthStore()
const router = useRouter()
const { t, locale } = useI18n()
const profile = ref(null)
const loading = ref(true)
const error = ref('')
const activeTab = ref('overview')

const fullName = computed(() => profile.value ? localize(profile.value.user.name, locale.value) : '')
const allMeals = computed(() => profile.value ? [...profile.value.mealReservations, ...profile.value.mealPickups.map((pickup) => ({ ...pickup, fromOrder: true }))] : [])
const money = (value) => new Intl.NumberFormat(locale.value === 'fr' ? 'fr-FR' : 'en-US', { style: 'currency', currency: 'EUR' }).format(Number(value || 0))
const date = (value) => new Intl.DateTimeFormat(locale.value === 'fr' ? 'fr-FR' : 'en-US', { dateStyle: 'long' }).format(new Date(value))
const time = (value) => new Intl.DateTimeFormat(locale.value === 'fr' ? 'fr-FR' : 'en-US', { hour: '2-digit', minute: '2-digit' }).format(new Date(value))

function nameOf(value) { return value ? localize(value, locale.value) : '—' }

async function loadProfile() {
  if (!auth.isAuthenticated || !auth.user?._id) {
    router.replace({ name: 'login', query: { redirect: '/mon-espace' } })
    return
  }
  loading.value = true
  error.value = ''
  try {
    profile.value = await getMyProfile(auth.user._id)
  } catch (err) {
    error.value = err?.message || t('mySpace.loadErrorFallback')
  } finally {
    loading.value = false
  }
}

async function logout() {
  await auth.logout()
  router.push('/')
}

onMounted(loadProfile)
</script>

<template>
  <main class="space-page">
    <section class="space-hero">
      <div>
        <p class="eyebrow">{{ t('mySpace.eyebrow') }}</p>
        <h1>{{ t('mySpace.title') }}</h1>
        <p>{{ t('mySpace.subtitle') }}</p>
      </div>
      <div v-if="profile" class="profile-chip"><span class="avatar">{{ fullName.charAt(0) }}</span><span>{{ fullName }}</span></div>
    </section>

    <p v-if="loading" class="state">{{ t('mySpace.loading') }}</p>
    <section v-else-if="error" class="state error-state"><h2>{{ t('mySpace.errorTitle') }}</h2><p>{{ error }}</p><button @click="loadProfile">{{ t('mySpace.retry') }}</button></section>

    <template v-else-if="profile">
      <section class="profile-card">
        <div class="section-heading"><div><p class="eyebrow">{{ t('mySpace.accountEyebrow') }}</p><h2>{{ t('mySpace.accountTitle') }}</h2></div><button class="logout" @click="logout">{{ t('mySpace.logoutBtn') }}</button></div>
        <div class="profile-grid">
          <div><span>{{ t('mySpace.fields.fullName') }}</span><strong>{{ fullName }}</strong></div>
          <div><span>{{ t('mySpace.fields.email') }}</span><strong>{{ profile.user.email }}</strong></div>
          <div><span>{{ t('mySpace.fields.login') }}</span><strong>{{ profile.user.login }}</strong></div>
        </div>
      </section>

      <nav class="space-tabs" :aria-label="t('mySpace.tabsAria')">
        <button :class="{ active: activeTab === 'overview' }" @click="activeTab = 'overview'">{{ t('mySpace.tabs.overview') }}</button>
        <button :class="{ active: activeTab === 'tickets' }" @click="activeTab = 'tickets'">{{ t('mySpace.tabs.tickets', { count: profile.tickets.length }) }}</button>
        <button :class="{ active: activeTab === 'orders' }" @click="activeTab = 'orders'">{{ t('mySpace.tabs.orders') }}</button>
        <button :class="{ active: activeTab === 'planning' }" @click="activeTab = 'planning'">{{ t('mySpace.tabs.planning', { count: profile.performances.length }) }}</button>
      </nav>

      <section v-if="activeTab === 'overview'" class="content-grid">
        <article class="summary-card"><span class="summary-icon">▣</span><strong>{{ profile.tickets.length }}</strong><span>{{ t('mySpace.summary.tickets', profile.tickets.length) }}</span><button @click="activeTab = 'tickets'">{{ t('mySpace.summary.viewTickets') }}</button></article>
        <article class="summary-card"><span class="summary-icon">♨</span><strong>{{ profile.mealReservations.length + profile.mealPickups.length }}</strong><span>{{ t('mySpace.summary.meals', profile.mealReservations.length + profile.mealPickups.length) }}</span><button @click="activeTab = 'orders'">{{ t('mySpace.summary.viewMeals') }}</button></article>
        <article class="summary-card"><span class="summary-icon">✳</span><strong>{{ profile.merchOrders.length }}</strong><span>{{ t('mySpace.summary.merch', profile.merchOrders.length) }}</span><button @click="activeTab = 'orders'">{{ t('mySpace.summary.viewOrders') }}</button></article>
        <article class="summary-card"><span class="summary-icon">♫</span><strong>{{ profile.performances.length }}</strong><span>{{ t('mySpace.summary.performances', profile.performances.length) }}</span><button @click="activeTab = 'planning'">{{ t('mySpace.summary.viewPlanning') }}</button></article>
      </section>

      <section v-if="activeTab === 'tickets' || activeTab === 'overview'" class="data-section">
        <div class="section-heading"><div><p class="eyebrow">{{ t('mySpace.ticketsSection.eyebrow') }}</p><h2>{{ t('mySpace.ticketsSection.title') }}</h2></div><RouterLink to="/mon-billet">{{ t('mySpace.ticketsSection.viewLink') }}</RouterLink></div>
        <p v-if="!profile.tickets.length" class="empty">{{ t('mySpace.ticketsSection.empty') }}</p>
        <article v-for="ticket in profile.tickets" :key="ticket._id" class="list-card">
          <div><strong>{{ nameOf(ticket.passName) }}</strong><span>{{ t('mySpace.ticketsSection.meta', { orderNumber: ticket.orderNumber, code: ticket.code }) }}</span></div>
          <div class="right"><strong>{{ money(ticket.totalPrice) }}</strong><span>{{ ticket.validDays.map(date).join(' · ') }}</span></div>
        </article>
      </section>

      <section v-if="activeTab === 'orders' || activeTab === 'overview'" class="data-section">
        <div class="section-heading"><div><p class="eyebrow">{{ t('mySpace.ordersSection.mealsEyebrow') }}</p><h2>{{ t('mySpace.ordersSection.mealsTitle') }}</h2></div><RouterLink to="/mon-billet">{{ t('mySpace.ordersSection.pickupsLink') }}</RouterLink></div>
        <p v-if="!profile.mealReservations.length && !profile.mealPickups.length" class="empty">{{ t('mySpace.ordersSection.mealsEmpty') }}</p>
        <article v-for="reservation in profile.mealReservations" :key="reservation._id" class="list-card">
          <div><strong>{{ reservation.items.map(line => `${line.quantity} × ${nameOf(line.meal?.name)}`).join(', ') }}</strong><span>{{ t('mySpace.ordersSection.mealMeta', { provider: nameOf(reservation.provider?.name), status: reservation.status }) }}</span></div>
          <div class="right"><strong>{{ money(reservation.total) }}</strong><span v-if="reservation.slot">{{ date(reservation.slot.start) }} · {{ time(reservation.slot.start) }}</span></div>
        </article>
        <div class="section-heading merch-heading"><div><p class="eyebrow">{{ t('mySpace.ordersSection.merchEyebrow') }}</p><h2>{{ t('mySpace.ordersSection.merchTitle') }}</h2></div></div>
        <p v-if="!profile.merchOrders.length" class="empty">{{ t('mySpace.ordersSection.merchEmpty') }}</p>
        <article v-for="order in profile.merchOrders" :key="order._id" class="list-card">
          <div><strong>{{ order.items.map(line => `${line.quantity} × ${nameOf(line.product?.name)}`).join(', ') }}</strong><span>{{ t('mySpace.ordersSection.merchMeta', { orderId: order._id, status: order.status }) }}<template v-for="line in order.items" :key="line.itemId">{{ line.size ? t('mySpace.ordersSection.sizeSuffix', { size: line.size }) : '' }}{{ line.color ? t('mySpace.ordersSection.colorSuffix', { color: line.color }) : '' }}</template></span></div>
          <div class="right"><strong>{{ money(order.total) }}</strong><span>{{ date(order.date) }}</span></div>
        </article>
      </section>

      <section v-if="activeTab === 'planning' || activeTab === 'overview'" class="data-section">
        <div class="section-heading"><div><p class="eyebrow">{{ t('mySpace.planningSection.eyebrow') }}</p><h2>{{ t('mySpace.planningSection.title') }}</h2></div></div>
        <p v-if="!profile.performances.length" class="empty">{{ t('mySpace.planningSection.empty') }}</p>
        <article v-for="performance in profile.performances" :key="performance._id" class="list-card schedule-card">
          <div class="schedule-date"><strong>{{ date(performance.start) }}</strong><span>{{ time(performance.start) }} – {{ time(performance.end) }}</span></div>
          <div><strong>{{ nameOf(performance.artist?.name) }}</strong><span>{{ nameOf(performance.location?.name) }}</span></div>
        </article>
      </section>
    </template>
  </main>
</template>

<style scoped>
.space-page{max-width:1180px;margin:0 auto;padding:54px 28px 90px;color:#251b30;min-height:70vh}.space-hero{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding:34px 38px;border-radius:22px;background:#281d35;color:#fffaf4;margin-bottom:26px}.eyebrow{font-size:10px;font-weight:800;letter-spacing:1.8px;color:#ed795b;margin:0 0 10px}.space-hero h1{font-size:clamp(34px,5vw,54px);letter-spacing:-2px;margin:0 0 8px}.space-hero p:last-child{margin:0;color:#e3dce8}.profile-chip{display:flex;align-items:center;gap:10px;font-weight:700;white-space:nowrap}.avatar{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#f07857;color:white;font-size:18px}.profile-card,.data-section{background:#fff;border:1px solid #eee5dd;border-radius:18px;padding:26px;margin-bottom:22px}.section-heading{display:flex;justify-content:space-between;align-items:center;gap:18px;margin-bottom:20px}.section-heading h2{font-size:22px;margin:0;letter-spacing:-.5px}.section-heading a{color:#d85f43;font-size:13px;font-weight:700;text-decoration:none}.logout{border:1px solid #e8dcd4;background:#fffaf4;border-radius:30px;padding:10px 15px;color:#a84b37;font-weight:700;cursor:pointer}.profile-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.profile-grid div{background:#fffaf5;padding:16px;border-radius:12px;min-width:0}.profile-grid span,.list-card span{display:block;color:#827987;font-size:12px;margin-bottom:6px}.profile-grid strong{overflow-wrap:anywhere}.space-tabs{display:flex;gap:8px;overflow-x:auto;padding:5px 0 18px;margin-bottom:6px}.space-tabs button{border:1px solid #e9dfd8;background:#fff;border-radius:30px;padding:11px 17px;white-space:nowrap;font-weight:700;color:#5c5262;cursor:pointer}.space-tabs button.active{background:#f07857;border-color:#f07857;color:white}.content-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:22px}.summary-card{background:#fff;border:1px solid #eee5dd;border-radius:16px;padding:20px;display:flex;flex-direction:column;align-items:flex-start;gap:7px}.summary-icon{font-size:22px;color:#ed795b}.summary-card strong{font-size:30px}.summary-card>span:nth-last-child(2){font-size:13px;color:#746b79}.summary-card button{border:0;background:none;color:#d85f43;padding:8px 0 0;font-weight:700;cursor:pointer}.data-section{padding:24px}.data-section>.section-heading:not(:first-child){margin-top:30px}.merch-heading{padding-top:18px;border-top:1px solid #eee5dd}.list-card{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:17px 0;border-top:1px solid #f0e9e3}.list-card>div:first-child{min-width:0}.list-card strong{display:block;margin-bottom:6px}.list-card span{margin:0;line-height:1.5}.right{text-align:right;flex-shrink:0}.empty,.state{padding:22px;background:#fffaf5;border-radius:12px;color:#766c7a}.state{margin:30px 0;text-align:center}.error-state button{border:0;border-radius:24px;background:#f07857;color:white;padding:10px 18px;cursor:pointer}.schedule-date{min-width:190px}.schedule-card{justify-content:flex-start}.schedule-card>div:last-child{padding-left:20px;border-left:2px solid #f07857}@media(max-width:800px){.content-grid{grid-template-columns:repeat(2,1fr)}.profile-grid{grid-template-columns:1fr 1fr}.space-hero{align-items:flex-start;flex-direction:column}}@media(max-width:520px){.space-page{padding:28px 16px 60px}.space-hero{padding:26px 22px}.profile-grid,.content-grid{grid-template-columns:1fr}.section-heading{align-items:flex-start;flex-direction:column}.list-card{align-items:flex-start;flex-direction:column}.right{text-align:left}.schedule-card>div:last-child{padding-left:0;border-left:0}}
</style>