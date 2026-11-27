<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth.js'
import { getTicketsForUser, getTicketByOrder } from '@/services/orders.js'
import TicketCard from '@/components/TicketCard.vue'
import { festival } from '@/datasource/data.js'

const route = useRoute()
const auth = useAuthStore()
const { t } = useI18n()

const loading = ref(false)
const errorState = ref('') // '' | 'access_denied' | 'generic'
const tickets = ref([])
const currentOrder = ref(null)
const printingTicketId = ref(null)

const requestedOrderId = computed(() => {
  const param = route.params.orderId
  return typeof param === 'string' && param.trim() ? param.trim() : ''
})

const isNewPurchase = computed(() => route.query.new === '1')
const isMerchOnlyOrder = computed(() => route.query.merchOnly === '1')

async function loadTickets() {
  if (!auth.isAuthenticated || !auth.user?._id) {
    tickets.value = []
    currentOrder.value = null
    return
  }

  loading.value = true
  errorState.value = ''
  currentOrder.value = null

  try {
    if (requestedOrderId.value) {
      const result = await getTicketByOrder(auth.user._id, requestedOrderId.value)
      currentOrder.value = result.order
      tickets.value = result.tickets
    } else {
      tickets.value = await getTicketsForUser(auth.user._id)
    }
  } catch (err) {
    tickets.value = []
    currentOrder.value = null
    if (err?.code === 'TICKET_NOT_FOUND' || err?.code === 'FORBIDDEN') {
      errorState.value = 'access_denied'
    } else {
      errorState.value = 'generic'
    }
  } finally {
    loading.value = false
  }
}

async function handlePrintAll() {
  printingTicketId.value = null
  await nextTick()
  window.print()
}

async function handlePrintSingle(ticketId) {
  printingTicketId.value = ticketId
  await nextTick()
  window.print()
}

function resetPrintFilter() {
  printingTicketId.value = null
}

let printMediaQuery = null

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('afterprint', resetPrintFilter)
    if (window.matchMedia) {
      printMediaQuery = window.matchMedia('print')
      printMediaQuery.addEventListener?.('change', (e) => {
        if (!e.matches) resetPrintFilter()
      })
    }
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('afterprint', resetPrintFilter)
    printMediaQuery?.removeEventListener?.('change', resetPrintFilter)
  }
})

watch(
  [() => auth.user?._id, requestedOrderId],
  () => {
    loadTickets()
  },
  { immediate: true }
)
</script>

<template>
  <main class="mt-page">
    <!-- Hero banner -->
    <section class="mt-hero mt-no-print">
      <div class="mt-hero-orbit mt-orbit-one" aria-hidden="true"></div>
      <div class="mt-hero-orbit mt-orbit-two" aria-hidden="true"></div>
      <div class="mt-hero-content">
        <p class="mt-eyebrow">
          <span class="mt-live-dot" aria-hidden="true"></span>
          {{ t('myTickets.heroEyebrow', { year: festival.edition }) }}
        </p>
        <h1 class="mt-hero-title">
          <template v-if="requestedOrderId">
            {{ t('myTickets.orderTitle') }} <span>{{ requestedOrderId }}</span>
          </template>
          <template v-else>
            {{ t('myTickets.heroTitle') }} <span>{{ t('myTickets.heroTitleAccent') }}</span>
          </template>
        </h1>
        <p class="mt-hero-sub">
          {{ t('myTickets.heroSub', { name: auth.displayName }) }}
        </p>
      </div>
      <span class="mt-hero-spark" aria-hidden="true">✳</span>
    </section>

    <div class="mt-container">
      <!-- Confirmation banners -->
      <div v-if="isNewPurchase && !errorState" class="mt-banner-success mt-no-print" role="status">
        <span class="mt-banner-icon" aria-hidden="true">✓</span>
        <div>
          <strong>{{ t('myTickets.newOrderTitle') }}</strong>
          <p>{{ t('myTickets.newOrderDesc') }}</p>
        </div>
      </div>

      <div v-if="isMerchOnlyOrder" class="mt-banner-info mt-no-print" role="status">
        <span class="mt-banner-icon" aria-hidden="true">ℹ</span>
        <div>
          <strong>{{ t('myTickets.merchOrderTitle', { orderId: route.query.order || '' }) }}</strong>
          <p>{{ t('myTickets.merchOrderDesc') }}</p>
        </div>
      </div>

      <!-- Toolbar when viewing tickets or detail -->
      <div v-if="!loading && (requestedOrderId || tickets.length > 0)" class="mt-toolbar mt-no-print">
        <div class="mt-toolbar-left">
          <RouterLink v-if="requestedOrderId" to="/mon-billet" class="mt-back-link">
            {{ t('myTickets.backToAll') }}
          </RouterLink>
          <span v-else class="mt-count-pill">
            {{ t('myTickets.ticketsCount', { count: tickets.length }, tickets.length) }}
          </span>
        </div>

        <div v-if="tickets.length > 0" class="mt-toolbar-right">
          <button type="button" class="mt-btn-print-all" @click="handlePrintAll">
            <span aria-hidden="true">⎙</span>
            <span>{{ t('myTickets.printAll') }}</span>
          </button>
          <RouterLink to="/billets" class="mt-btn-buy-more">
            {{ t('myTickets.buyAnother') }} <span aria-hidden="true">↗</span>
          </RouterLink>
        </div>
      </div>

      <!-- Loading -->
      <section v-if="loading" class="mt-state-card" role="status">
        <p>{{ t('myTickets.loading') }}</p>
      </section>

      <!-- Access denied / Not found -->
      <section v-else-if="errorState === 'access_denied'" class="mt-state-card mt-state-error" role="alert">
        <div class="mt-state-icon" aria-hidden="true">!</div>
        <h2>{{ t('myTickets.notFoundTitle') }}</h2>
        <p>{{ t('myTickets.notFoundDesc') }}</p>
        <div class="mt-state-actions">
          <RouterLink to="/mon-billet" class="mt-btn-primary">
            {{ t('myTickets.backToAll') }}
          </RouterLink>
          <RouterLink to="/billets" class="mt-btn-secondary">
            {{ t('myTickets.goToTickets') }} <span aria-hidden="true">↗</span>
          </RouterLink>
        </div>
      </section>

      <!-- Generic error -->
      <section v-else-if="errorState === 'generic'" class="mt-state-card mt-state-error" role="alert">
        <div class="mt-state-icon" aria-hidden="true">!</div>
        <h2>{{ t('myTickets.errorTitle') }}</h2>
        <p>{{ t('myTickets.errorDesc') }}</p>
        <div class="mt-state-actions">
          <button type="button" class="mt-btn-primary" @click="loadTickets">
            {{ t('myTickets.retry') }}
          </button>
        </div>
      </section>

      <!-- Empty state -->
      <section v-else-if="tickets.length === 0" class="mt-state-card mt-no-print">
        <div class="mt-state-icon mt-state-icon-warm" aria-hidden="true">✳</div>
        <p class="mt-state-eyebrow">{{ t('myTickets.emptyEyebrow') }}</p>
        <h2>{{ requestedOrderId ? t('myTickets.emptyOrderTitle') : t('myTickets.emptyTitle') }}</h2>
        <p>{{ requestedOrderId ? t('myTickets.emptyOrderDesc') : t('myTickets.emptyDesc') }}</p>
        <div class="mt-state-actions">
          <RouterLink to="/billets" class="mt-btn-primary">
            {{ t('myTickets.goToTickets') }} <span aria-hidden="true">↗</span>
          </RouterLink>
          <RouterLink v-if="requestedOrderId" to="/mon-billet" class="mt-btn-secondary">
            {{ t('myTickets.backToAll') }}
          </RouterLink>
        </div>
      </section>

      <!-- Ticket list -->
      <section v-else class="mt-ticket-list" :aria-label="t('myTickets.listAria')">
        <TicketCard
          v-for="ticket in tickets"
          :key="ticket._id"
          :ticket="ticket"
          :show-detail-link="!requestedOrderId"
          :is-print-hidden="printingTicketId !== null && printingTicketId !== ticket._id"
          @print="handlePrintSingle"
        />
      </section>
    </div>

    <footer class="site-footer mt-footer mt-no-print">
      <RouterLink class="footer-brand" to="/">{{ t('footer.brand') }}<span>✳</span></RouterLink>
      <p>{{ t('footer.text') }}</p>
      <span>{{ t('footer.copyright', { year: festival.edition }) }}</span>
    </footer>
  </main>
</template>

<style scoped>
.mt-page {
  min-height: calc(100vh - 86px);
  display: flex;
  flex-direction: column;
  background: #fffaf4;
  color: #20172b;
  font-family: 'DM Sans', sans-serif;
}

.mt-hero {
  position: relative;
  width: min(1240px, calc(100% - 40px));
  margin: 0 auto 32px;
  padding: 42px 48px;
  overflow: hidden;
  border-radius: 12px;
  color: #fffaf4;
  background: radial-gradient(ellipse at 78% 30%, rgba(255, 170, 93, 0.38), transparent 30%),
    radial-gradient(ellipse at 92% 85%, rgba(241, 109, 78, 0.62), transparent 35%),
    linear-gradient(118deg, #291b3b 0%, #43284e 52%, #a44852 100%);
}

.mt-hero::before {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0.14;
  background-image: radial-gradient(#fff 0.7px, transparent 0.7px);
  background-size: 8px 8px;
  mask-image: linear-gradient(90deg, #000, transparent 75%);
  pointer-events: none;
}

.mt-hero-orbit {
  position: absolute;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 50%;
  pointer-events: none;
}

.mt-orbit-one {
  width: 440px;
  height: 440px;
  right: -80px;
  top: -120px;
}

.mt-orbit-two {
  width: 300px;
  height: 300px;
  right: 60px;
  top: -30px;
  border-style: dashed;
}

.mt-hero-content {
  position: relative;
  z-index: 2;
  max-width: 720px;
}

.mt-eyebrow {
  margin: 0 0 12px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 2.2px;
  text-transform: uppercase;
}

.mt-live-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  margin: 0 8px 1px 0;
  border-radius: 50%;
  background: #ffcb65;
  box-shadow: 0 0 0 5px rgba(255, 203, 101, 0.2);
}

.mt-hero-title {
  margin: 0;
  font: 700 clamp(34px, 5vw, 52px) / 1.05 'Space Grotesk', sans-serif;
  letter-spacing: -1.8px;
}

.mt-hero-title span {
  color: #ffbd70;
}

.mt-hero-sub {
  margin: 12px 0 0;
  color: #eee1e8;
  font-size: 14px;
  line-height: 1.6;
}

.mt-hero-spark {
  position: absolute;
  right: 6%;
  top: 50%;
  transform: translateY(-50%);
  font-size: 132px;
  color: rgba(255, 255, 255, 0.1);
  pointer-events: none;
  line-height: 1;
}

.mt-container {
  width: min(1140px, calc(100% - 40px));
  margin: 0 auto;
  flex: 1;
  padding-bottom: 64px;
}

.mt-banner-success,
.mt-banner-info {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 16px 20px;
  border-radius: 12px;
  margin-bottom: 24px;
}

.mt-banner-success {
  background: #eaf6ef;
  border: 1px solid #9dd9b5;
  color: #164e2b;
}

.mt-banner-info {
  background: #fdf3e7;
  border: 1px solid #f5cb92;
  color: #6b3b0e;
}

.mt-banner-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #20172b;
  color: #ffcb65;
  font-weight: 800;
  font-size: 14px;
}

.mt-banner-success p,
.mt-banner-info p {
  margin: 4px 0 0;
  font-size: 13px;
}

.mt-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 24px;
}

.mt-toolbar-left,
.mt-toolbar-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.mt-count-pill {
  font: 700 15px 'Space Grotesk', sans-serif;
  color: #20172b;
}

.mt-back-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid #dfd1c5;
  background: #ffffff;
  color: #20172b;
  font: 700 13px 'DM Sans', sans-serif;
  text-decoration: none;
}

.mt-back-link:hover {
  border-color: #ed6b4b;
  color: #b74429;
}

.mt-btn-print-all,
.mt-btn-buy-more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 10px 18px;
  border-radius: 8px;
  font: 700 13px 'DM Sans', sans-serif;
  cursor: pointer;
  text-decoration: none;
  transition: transform 0.15s ease, background 0.15s ease;
}

.mt-btn-print-all {
  background: #20172b;
  color: #fffaf4;
  border: 1px solid #20172b;
}

.mt-btn-print-all:hover {
  background: #37234a;
  transform: translateY(-1px);
}

.mt-btn-buy-more {
  background: #ffcb65;
  color: #20172b;
  border: 1px solid #e6b24c;
}

.mt-btn-buy-more:hover {
  background: #f5be52;
  transform: translateY(-1px);
}

.mt-ticket-list {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* --- State cards (empty / error) --- */
.mt-state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-radius: 14px;
  padding: 56px 28px;
  box-shadow: 0 8px 24px rgba(32, 23, 43, 0.04);
}

.mt-state-icon {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 28px;
  font-weight: 800;
  margin-bottom: 18px;
  background: #fde8e8;
  color: #9b1c1c;
}

.mt-state-icon-warm {
  background: #f9e8dc;
  color: #b74429;
}

.mt-state-eyebrow {
  margin: 0 0 8px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: #b74429;
}

.mt-state-card h2 {
  margin: 0 0 10px;
  font: 700 clamp(22px, 3vw, 30px) 'Space Grotesk', sans-serif;
  letter-spacing: -0.8px;
}

.mt-state-card p {
  max-width: 480px;
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: #6d5d55;
}

.mt-state-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 26px;
}

.mt-btn-primary,
.mt-btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 48px;
  padding: 12px 22px;
  border-radius: 8px;
  font: 700 13px 'DM Sans', sans-serif;
  text-decoration: none;
  cursor: pointer;
}

.mt-btn-primary {
  background: #20172b;
  color: #fffaf4;
  border: 1px solid #20172b;
}

.mt-btn-primary span {
  color: #ffcb65;
}

.mt-btn-secondary {
  background: #fffaf4;
  color: #20172b;
  border: 1px solid #d7bfb0;
}

.mt-footer {
  margin-top: auto;
  border-top: 1px solid #eadfd5;
  padding: 28px 0 32px;
  width: min(1140px, calc(100% - 40px));
  margin-left: auto;
  margin-right: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.footer-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: 700 15px 'Space Grotesk', sans-serif;
  color: #20172b;
  text-decoration: none;
}

.footer-brand span {
  color: #ed6b4b;
}

.mt-footer p,
.mt-footer > span {
  color: #8e7a70;
  font-size: 11px;
  margin: 0;
}

@media (max-width: 760px) {
  .mt-hero {
    width: calc(100% - 24px);
    padding: 30px 22px;
    margin-bottom: 22px;
  }

  .mt-hero-spark {
    display: none;
  }

  .mt-container {
    width: calc(100% - 24px);
  }

  .mt-footer {
    width: calc(100% - 24px);
    flex-wrap: wrap;
  }
}
</style>

<style>
@media print {
  @page {
    margin: 12mm;
  }

  body {
    background: #ffffff !important;
  }

  .site-header,
  .mt-no-print {
    display: none !important;
  }

  .mt-page {
    min-height: auto !important;
    background: #ffffff !important;
  }

  .mt-container {
    width: 100% !important;
    max-width: none !important;
    padding: 0 !important;
  }
}
</style>
