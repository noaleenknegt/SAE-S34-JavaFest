<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth.js'
import { localize } from '@/i18n'
import {
  getProviderDashboard,
  markContactMessageRead,
} from '@/services/provider.js'
import {
  formatCalendarDay,
  formatDateTime,
  formatPrice,
  getLocaleTag,
} from '@/utils/formatters.js'

const router = useRouter()
const auth = useAuthStore()
const { t, locale } = useI18n()

const loading = ref(false)
const errorState = ref('') // '' | 'forbidden' | 'generic'
const dashboard = ref(null)
const activeTab = ref('all') // 'all' | 'contact' | 'meals' | 'merch' | 'guestbook'
const updatingMessageId = ref(null)

const provider = computed(() => dashboard.value?.provider || null)
const location = computed(() => dashboard.value?.location || null)
const owner = computed(() => dashboard.value?.owner || null)
const festivalInfo = computed(() => dashboard.value?.festival || null)
const requests = computed(() => dashboard.value?.requests || null)
const summary = computed(() => requests.value?.summary || null)

const isPrestataire = computed(
  () => auth.isAuthenticated && auth.user?.role === 'prestataire' && Boolean(auth.user?.providerId)
)

const contactMessages = computed(() => requests.value?.contactMessages || [])
const mealReservations = computed(() => requests.value?.mealReservations || [])
const merchOrders = computed(() => requests.value?.merchOrders || [])
const guestbookMessages = computed(() => requests.value?.guestbookMessages || [])
const performances = computed(() => requests.value?.performances || [])

const providerName = computed(() => localize(provider.value?.name, locale.value))
const providerGenre = computed(() => localize(provider.value?.genre, locale.value))
const providerDescription = computed(() => localize(provider.value?.description, locale.value))

const needsEntries = computed(() => {
  const needs = provider.value?.needs
  if (!needs || typeof needs !== 'object') return []
  return Object.entries(needs).map(([key, value]) => {
    if (key === 'minAreaM2') {
      return {
        key,
        active: true,
        label: t('providerSpace.locationSection.needs.minAreaM2', { value }),
      }
    }
    if (key === 'gabarit') {
      return {
        key,
        active: true,
        label: t('providerSpace.locationSection.needs.gabarit', { value }),
      }
    }
    const baseLabel = t(`providerSpace.locationSection.needs.${key}`)
    const stateLabel = value
      ? t('providerSpace.locationSection.booleanYes')
      : t('providerSpace.locationSection.booleanNo')
    return {
      key,
      active: Boolean(value),
      label: `${baseLabel} · ${stateLabel}`,
    }
  })
})

const availableTabs = computed(() => {
  const total = summary.value?.totalRequests ?? 0
  const tabs = [
    { id: 'all', label: t('providerSpace.requestsSection.tabs.all', { count: total }) },
    {
      id: 'contact',
      label: t('providerSpace.requestsSection.tabs.contact', {
        count: contactMessages.value.length,
      }),
    },
  ]

  if (
    provider.value?.type === 'restauration' ||
    provider.value?.services?.includes('reservation-repas') ||
    mealReservations.value.length > 0
  ) {
    tabs.push({
      id: 'meals',
      label: t('providerSpace.requestsSection.tabs.meals', {
        count: mealReservations.value.length,
      }),
    })
  }

  if (provider.value?.services?.includes('boutique') || merchOrders.value.length > 0) {
    tabs.push({
      id: 'merch',
      label: t('providerSpace.requestsSection.tabs.merch', {
        count: merchOrders.value.length,
      }),
    })
  }

  if (
    provider.value?.type === 'artiste' ||
    provider.value?.services?.includes('livre-or') ||
    guestbookMessages.value.length > 0
  ) {
    tabs.push({
      id: 'guestbook',
      label: t('providerSpace.requestsSection.tabs.guestbook', {
        count: guestbookMessages.value.length,
      }),
    })
  }

  return tabs
})

const showContactBlock = computed(
  () =>
    (activeTab.value === 'all' && contactMessages.value.length > 0) ||
    activeTab.value === 'contact'
)
const showMealsBlock = computed(
  () =>
    (activeTab.value === 'all' && mealReservations.value.length > 0) ||
    activeTab.value === 'meals'
)
const showMerchBlock = computed(
  () =>
    (activeTab.value === 'all' && merchOrders.value.length > 0) ||
    activeTab.value === 'merch'
)
const showGuestbookBlock = computed(
  () =>
    (activeTab.value === 'all' && guestbookMessages.value.length > 0) ||
    activeTab.value === 'guestbook'
)

function formatTimeRange(startIso, endIso) {
  if (!startIso) return ''
  const startDate = new Date(startIso)
  const endDate = endIso ? new Date(endIso) : null
  if (Number.isNaN(startDate.getTime())) return String(startIso)

  const tag = getLocaleTag(locale.value)
  const dayLabel = formatCalendarDay(startIso.slice(0, 10), locale.value, 'short')
  const timeFmt = new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit' })
  const startTime = timeFmt.format(startDate)
  const endTime = endDate && !Number.isNaN(endDate.getTime()) ? timeFmt.format(endDate) : ''

  return endTime ? `${dayLabel} · ${startTime} – ${endTime}` : `${dayLabel} · ${startTime}`
}

function getServiceLabel(serviceKey) {
  const path = `providerSpace.standSection.serviceNames.${serviceKey}`
  return t(path)
}

async function loadDashboard() {
  if (!auth.isAuthenticated) {
    dashboard.value = null
    return
  }
  if (!isPrestataire.value) {
    dashboard.value = null
    errorState.value = 'forbidden'
    return
  }

  loading.value = true
  errorState.value = ''
  try {
    dashboard.value = await getProviderDashboard(auth.user.providerId)
    activeTab.value = 'all'
  } catch (err) {
    dashboard.value = null
    errorState.value = err?.code === 'FORBIDDEN' ? 'forbidden' : 'generic'
  } finally {
    loading.value = false
  }
}

async function toggleMessageRead(msg) {
  if (!provider.value?._id || updatingMessageId.value) return
  updatingMessageId.value = msg._id
  try {
    const updated = await markContactMessageRead(provider.value._id, msg._id, !msg.read)
    if (dashboard.value?.requests?.contactMessages) {
      const target = dashboard.value.requests.contactMessages.find((m) => m._id === msg._id)
      if (target) {
        target.read = updated.read
      }
      const unreadCount = dashboard.value.requests.contactMessages.filter((m) => !m.read).length
      dashboard.value.requests.summary.unreadContacts = unreadCount
    }
  } finally {
    updatingMessageId.value = null
  }
}

async function handleLogout() {
  await auth.logout()
  await router.push('/login')
}

watch(
  () => [auth.isAuthenticated, auth.user?.providerId, auth.user?.role],
  () => {
    loadDashboard()
  },
  { immediate: true }
)
</script>

<template>
  <main class="ps-page">
    <!-- Hero Banner -->
    <section class="ps-hero">
      <div class="ps-hero-orbit ps-orbit-one" aria-hidden="true"></div>
      <div class="ps-hero-orbit ps-orbit-two" aria-hidden="true"></div>
      <div class="ps-hero-inner">
        <div class="ps-hero-top">
          <div class="ps-hero-copy">
            <p class="ps-eyebrow">
              <span class="ps-live-dot" aria-hidden="true"></span>
              {{ t('providerSpace.eyebrow', { year: festivalInfo?.edition || 2027 }) }}
            </p>
            <div v-if="provider" class="ps-type-badge">
              {{ t(`providerSpace.types.${provider.type}`) }}
              <span v-if="providerGenre">· {{ providerGenre }}</span>
            </div>
            <h1 class="ps-hero-title">
              {{ t('providerSpace.title') }}
              <span>{{ providerName || auth.displayName }}</span>
            </h1>
            <p v-if="owner" class="ps-hero-sub">
              {{ t('providerSpace.accountMeta', { login: owner.login, email: owner.email }) }}
            </p>
          </div>

          <div class="ps-hero-actions">
            <button type="button" class="ps-btn-logout" @click="handleLogout">
              {{ t('providerSpace.logoutBtn') }}
            </button>
          </div>
        </div>

        <!-- KPI Strip -->
        <div v-if="provider && summary" class="ps-kpi-grid">
          <div class="ps-kpi-card">
            <span class="ps-kpi-label">{{ t('providerSpace.kpi.services') }}</span>
            <strong class="ps-kpi-value">{{ provider.services?.length || 0 }}</strong>
          </div>
          <div class="ps-kpi-card">
            <span class="ps-kpi-label">{{ t('providerSpace.kpi.totalRequests') }}</span>
            <strong class="ps-kpi-value ps-kpi-accent">{{ summary.totalRequests }}</strong>
          </div>
          <div class="ps-kpi-card">
            <span class="ps-kpi-label">{{ t('providerSpace.kpi.unreadMessages') }}</span>
            <strong class="ps-kpi-value">{{ summary.unreadContacts }}</strong>
          </div>
          <div v-if="location" class="ps-kpi-card">
            <span class="ps-kpi-label">{{ t('providerSpace.kpi.area') }}</span>
            <strong class="ps-kpi-value">
              {{ t('providerSpace.locationSection.areaValue', { area: location.areaM2 }) }}
            </strong>
          </div>
          <div v-else class="ps-kpi-card">
            <span class="ps-kpi-label">{{ t('providerSpace.kpi.slots') }}</span>
            <strong class="ps-kpi-value">{{ summary.performancesCount }}</strong>
          </div>
        </div>
      </div>
    </section>

    <div class="ps-container">
      <!-- Loading -->
      <section v-if="loading" class="ps-state-card" role="status">
        <p class="ps-state-text">{{ t('providerSpace.loading') }}</p>
      </section>

      <!-- Forbidden -->
      <section v-else-if="errorState === 'forbidden'" class="ps-state-card ps-state-error" role="alert">
        <h2>{{ t('providerSpace.forbiddenTitle') }}</h2>
        <p>{{ t('providerSpace.forbiddenDesc') }}</p>
        <RouterLink to="/" class="ps-btn-primary">{{ t('providerSpace.backHome') }}</RouterLink>
      </section>

      <!-- Generic error -->
      <section v-else-if="errorState === 'generic'" class="ps-state-card ps-state-error" role="alert">
        <h2>{{ t('providerSpace.errorTitle') }}</h2>
        <p>{{ t('providerSpace.errorDesc') }}</p>
        <button type="button" class="ps-btn-primary" @click="loadDashboard">
          {{ t('providerSpace.retry') }}
        </button>
      </section>

      <!-- Main content -->
      <template v-else-if="provider">
        <!-- Grid: Stand info + Location & Logistics -->
        <div class="ps-info-grid">
          <!-- Stand Profile Card -->
          <section class="ps-card">
            <p class="ps-section-eyebrow">{{ t('providerSpace.standSection.eyebrow') }}</p>
            <h2 class="ps-section-title">{{ t('providerSpace.standSection.title') }}</h2>

            <div class="ps-field-block">
              <span class="ps-field-label">{{ t('providerSpace.standSection.descriptionLabel') }}</span>
              <p class="ps-description-text">{{ providerDescription }}</p>
            </div>

            <dl class="ps-meta-list">
              <div v-if="owner?.email" class="ps-meta-row">
                <dt>{{ t('providerSpace.standSection.emailLabel') }}</dt>
                <dd>
                  <a :href="`mailto:${owner.email}`" class="ps-inline-link">{{ owner.email }}</a>
                </dd>
              </div>
              <div v-if="provider.website" class="ps-meta-row">
                <dt>{{ t('providerSpace.standSection.websiteLabel') }}</dt>
                <dd>
                  <a
                    :href="provider.website"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="ps-inline-link"
                  >
                    {{ provider.website }} ↗
                  </a>
                </dd>
              </div>
            </dl>

            <div class="ps-field-block">
              <span class="ps-field-label">{{ t('providerSpace.standSection.servicesLabel') }}</span>
              <div v-if="provider.services?.length" class="ps-pill-list">
                <span v-for="srv in provider.services" :key="srv" class="ps-service-pill">
                  {{ getServiceLabel(srv) }}
                </span>
              </div>
              <p v-else class="ps-muted-note">{{ t('providerSpace.standSection.noServices') }}</p>
            </div>
          </section>

          <!-- Location & Logistics Card -->
          <section class="ps-card">
            <p class="ps-section-eyebrow">{{ t('providerSpace.locationSection.eyebrow') }}</p>
            <h2 class="ps-section-title">{{ t('providerSpace.locationSection.title') }}</h2>

            <!-- Physical location if assigned -->
            <template v-if="location">
              <div class="ps-location-box">
                <div class="ps-location-head">
                  <span class="ps-field-label">{{ t('providerSpace.locationSection.assignedTitle') }}</span>
                  <span class="ps-zone-tag">
                    {{ t(`providerSpace.locationSection.zoneTypes.${location.type}`) }}
                  </span>
                </div>
                <p class="ps-location-name">{{ localize(location.name, locale) }}</p>

                <dl class="ps-specs-grid">
                  <div class="ps-spec-item">
                    <dt>{{ t('providerSpace.locationSection.areaLabel') }}</dt>
                    <dd>{{ t('providerSpace.locationSection.areaValue', { area: location.areaM2 }) }}</dd>
                  </div>
                  <div class="ps-spec-item">
                    <dt>{{ t('providerSpace.locationSection.waterLabel') }}</dt>
                    <dd :class="location.water ? 'ps-val-ok' : 'ps-val-muted'">
                      {{ location.water ? t('providerSpace.locationSection.yes') : t('providerSpace.locationSection.no') }}
                    </dd>
                  </div>
                  <div class="ps-spec-item">
                    <dt>{{ t('providerSpace.locationSection.electricityLabel') }}</dt>
                    <dd :class="location.electricity ? 'ps-val-ok' : 'ps-val-muted'">
                      {{ location.electricity ? t('providerSpace.locationSection.yes') : t('providerSpace.locationSection.no') }}
                    </dd>
                  </div>
                  <div class="ps-spec-item">
                    <dt>{{ t('providerSpace.locationSection.coordsLabel') }}</dt>
                    <dd>
                      {{
                        t('providerSpace.locationSection.coordsValue', {
                          x: location.x,
                          y: location.y,
                          w: location.width,
                          h: location.height,
                        })
                      }}
                    </dd>
                  </div>
                </dl>
              </div>
            </template>

            <!-- Artist without fixed stand: show performances -->
            <template v-else>
              <div class="ps-location-box">
                <p class="ps-location-name">{{ t('providerSpace.locationSection.noStandTitle') }}</p>
                <p class="ps-muted-note">{{ t('providerSpace.locationSection.noStandDesc') }}</p>

                <div class="ps-perf-block">
                  <span class="ps-field-label">{{ t('providerSpace.locationSection.performancesTitle') }}</span>
                  <ul v-if="performances.length" class="ps-perf-list">
                    <li v-for="perf in performances" :key="perf._id" class="ps-perf-item">
                      <strong>{{ localize(perf.locationName, locale) }}</strong>
                      <span>{{ formatTimeRange(perf.start, perf.end) }}</span>
                    </li>
                  </ul>
                  <p v-else class="ps-muted-note">{{ t('providerSpace.locationSection.noPerformances') }}</p>
                </div>
              </div>
            </template>

            <!-- Declared logistical needs -->
            <div class="ps-field-block ps-needs-block">
              <span class="ps-field-label">{{ t('providerSpace.locationSection.needsTitle') }}</span>
              <div v-if="needsEntries.length" class="ps-pill-list">
                <span
                  v-for="need in needsEntries"
                  :key="need.key"
                  class="ps-need-pill"
                  :class="{ 'ps-need-inactive': !need.active }"
                >
                  {{ need.label }}
                </span>
              </div>
              <p v-else class="ps-muted-note">{{ t('providerSpace.locationSection.noNeeds') }}</p>
            </div>
          </section>
        </div>

        <!-- Associated Requests Section -->
        <section class="ps-card ps-requests-section">
          <div class="ps-requests-head">
            <div>
              <p class="ps-section-eyebrow">{{ t('providerSpace.requestsSection.eyebrow') }}</p>
              <h2 class="ps-section-title">{{ t('providerSpace.requestsSection.title') }}</h2>
              <p class="ps-requests-sub">{{ t('providerSpace.requestsSection.subtitle') }}</p>
            </div>

            <div class="ps-tabs" role="tablist">
              <button
                v-for="tab in availableTabs"
                :key="tab.id"
                type="button"
                role="tab"
                class="ps-tab-btn"
                :class="{ 'ps-tab-active': activeTab === tab.id }"
                :aria-selected="activeTab === tab.id"
                @click="activeTab = tab.id"
              >
                {{ tab.label }}
              </button>
            </div>
          </div>

          <!-- Global empty state -->
          <div v-if="summary && summary.totalRequests === 0 && activeTab === 'all'" class="ps-empty-box">
            <h3>{{ t('providerSpace.requestsSection.emptyAllTitle') }}</h3>
            <p>{{ t('providerSpace.requestsSection.emptyAllDesc') }}</p>
          </div>

          <div v-else class="ps-requests-groups">
            <!-- Contact Messages -->
            <div v-if="showContactBlock" class="ps-req-group">
              <h3 class="ps-group-title">{{ t('providerSpace.requestsSection.contactTitle') }}</h3>
              <p v-if="contactMessages.length === 0" class="ps-muted-note">
                {{ t('providerSpace.requestsSection.emptyCategory') }}
              </p>
              <ul v-else class="ps-req-list">
                <li
                  v-for="msg in contactMessages"
                  :key="msg._id"
                  class="ps-req-item"
                  :class="{ 'ps-req-unread': !msg.read }"
                >
                  <div class="ps-req-top">
                    <div>
                      <strong class="ps-req-subject">{{ msg.subject }}</strong>
                      <p class="ps-req-meta">
                        {{ t('providerSpace.requestsSection.fromLabel') }} :
                        {{ msg.senderName }} ({{ msg.senderEmail }}) ·
                        {{ formatDateTime(msg.date, locale) }}
                      </p>
                    </div>
                    <div class="ps-req-badges">
                      <span
                        class="ps-status-pill"
                        :class="msg.read ? 'ps-status-neutral' : 'ps-status-highlight'"
                      >
                        {{
                          msg.read
                            ? t('providerSpace.requestsSection.status.read')
                            : t('providerSpace.requestsSection.status.unread')
                        }}
                      </span>
                      <button
                        type="button"
                        class="ps-btn-small"
                        :disabled="updatingMessageId === msg._id"
                        @click="toggleMessageRead(msg)"
                      >
                        {{
                          msg.read
                            ? t('providerSpace.requestsSection.markUnread')
                            : t('providerSpace.requestsSection.markRead')
                        }}
                      </button>
                    </div>
                  </div>
                  <p class="ps-req-body">{{ msg.message }}</p>
                </li>
              </ul>
            </div>

            <!-- Meal Reservations -->
            <div v-if="showMealsBlock" class="ps-req-group">
              <h3 class="ps-group-title">{{ t('providerSpace.requestsSection.mealsTitle') }}</h3>
              <p v-if="mealReservations.length === 0" class="ps-muted-note">
                {{ t('providerSpace.requestsSection.emptyCategory') }}
              </p>
              <ul v-else class="ps-req-list">
                <li v-for="res in mealReservations" :key="res._id" class="ps-req-item">
                  <div class="ps-req-top">
                    <div>
                      <strong class="ps-req-subject">
                        #{{ res._id }} · {{ localize(res.customerName, locale) }}
                      </strong>
                      <p class="ps-req-meta">
                        {{ t('providerSpace.requestsSection.slotLabel') }} :
                        {{ formatTimeRange(res.slotStart, res.slotEnd) }}
                      </p>
                    </div>
                    <div class="ps-req-badges">
                      <span class="ps-price-pill">{{ formatPrice(res.total, locale) }}</span>
                      <span class="ps-status-pill ps-status-ok">
                        {{ t(`providerSpace.requestsSection.status.${res.status}`) }}
                      </span>
                    </div>
                  </div>
                  <ul class="ps-subitems">
                    <li v-for="(item, idx) in res.items" :key="`${res._id}-${item.mealId}-${idx}`">
                      {{ localize(item.name, locale) }}
                      <span>{{ t('providerSpace.requestsSection.quantityShort', { qty: item.quantity }) }}</span>
                    </li>
                  </ul>
                </li>
              </ul>
            </div>

            <!-- Merch Pre-orders -->
            <div v-if="showMerchBlock" class="ps-req-group">
              <h3 class="ps-group-title">{{ t('providerSpace.requestsSection.merchTitle') }}</h3>
              <p v-if="merchOrders.length === 0" class="ps-muted-note">
                {{ t('providerSpace.requestsSection.emptyCategory') }}
              </p>
              <ul v-else class="ps-req-list">
                <li v-for="order in merchOrders" :key="order._id" class="ps-req-item">
                  <div class="ps-req-top">
                    <div>
                      <strong class="ps-req-subject">
                        #{{ order._id }} · {{ localize(order.customerName, locale) }}
                      </strong>
                      <p class="ps-req-meta">{{ formatDateTime(order.date, locale) }}</p>
                    </div>
                    <div class="ps-req-badges">
                      <span class="ps-price-pill">{{ formatPrice(order.total, locale) }}</span>
                      <span class="ps-status-pill ps-status-highlight">
                        {{ t(`providerSpace.requestsSection.status.${order.status}`) }}
                      </span>
                    </div>
                  </div>
                  <ul class="ps-subitems">
                    <li v-for="(item, idx) in order.items" :key="`${order._id}-${item.itemId}-${idx}`">
                      {{ localize(item.name, locale) }}
                      <template v-if="item.size || item.color">
                        ({{ [item.size, item.color].filter(Boolean).join(' · ') }})
                      </template>
                      <span>{{ t('providerSpace.requestsSection.quantityShort', { qty: item.quantity }) }}</span>
                    </li>
                  </ul>
                </li>
              </ul>
            </div>

            <!-- Guestbook Messages -->
            <div v-if="showGuestbookBlock" class="ps-req-group">
              <h3 class="ps-group-title">{{ t('providerSpace.requestsSection.guestbookTitle') }}</h3>
              <p v-if="guestbookMessages.length === 0" class="ps-muted-note">
                {{ t('providerSpace.requestsSection.emptyCategory') }}
              </p>
              <ul v-else class="ps-req-list">
                <li v-for="entry in guestbookMessages" :key="entry._id" class="ps-req-item">
                  <div class="ps-req-top">
                    <div>
                      <strong class="ps-req-subject">{{ entry.pseudo }}</strong>
                      <p class="ps-req-meta">{{ formatDateTime(entry.date, locale) }}</p>
                    </div>
                  </div>
                  <p class="ps-req-body">« {{ entry.message }} »</p>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </template>
    </div>
  </main>
</template>

<style scoped>
.ps-page {
  min-height: calc(100vh - 86px);
  background: #fffaf4;
  color: #20172b;
  font-family: 'DM Sans', sans-serif;
  padding-bottom: 64px;
}

/* --- Hero --- */
.ps-hero {
  position: relative;
  overflow: hidden;
  background: #20172b;
  color: #fffaf4;
  padding: 40px 0 36px;
}

.ps-hero-orbit {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  opacity: 0.14;
}

.ps-orbit-one {
  width: 340px;
  height: 340px;
  right: -80px;
  top: -120px;
  background: #ed6b4b;
}

.ps-orbit-two {
  width: 220px;
  height: 220px;
  left: -60px;
  bottom: -100px;
  background: #ffcb65;
}

.ps-hero-inner {
  position: relative;
  z-index: 2;
  width: min(1160px, calc(100% - 48px));
  margin: 0 auto;
}

.ps-hero-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 24px;
  flex-wrap: wrap;
}

.ps-eyebrow {
  margin: 0 0 12px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: #ffcb65;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.ps-live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ed6b4b;
}

.ps-type-badge {
  display: inline-block;
  margin-bottom: 10px;
  margin-left: 12px;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(255, 250, 244, 0.12);
  border: 1px solid rgba(255, 250, 244, 0.2);
  font-size: 12px;
  font-weight: 700;
  color: #fffaf4;
}

.ps-hero-title {
  margin: 0 0 8px;
  font: 700 clamp(26px, 4vw, 40px) / 1.1 'Space Grotesk', sans-serif;
  letter-spacing: -0.8px;
}

.ps-hero-title span {
  color: #ffcb65;
}

.ps-hero-sub {
  margin: 0;
  font-size: 14px;
  color: #d9cedf;
}

.ps-btn-logout {
  padding: 10px 18px;
  border-radius: 30px;
  border: 1px solid rgba(255, 250, 244, 0.3);
  background: rgba(255, 250, 244, 0.08);
  color: #fffaf4;
  font: 700 13px 'DM Sans', sans-serif;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;
}

.ps-btn-logout:hover {
  background: #ed6b4b;
  border-color: #ed6b4b;
}

/* --- KPI Strip --- */
.ps-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-top: 28px;
}

.ps-kpi-card {
  background: rgba(255, 250, 244, 0.08);
  border: 1px solid rgba(255, 250, 244, 0.14);
  border-radius: 12px;
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ps-kpi-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: #d9cedf;
}

.ps-kpi-value {
  font: 700 24px/1.1 'Space Grotesk', sans-serif;
  color: #fffaf4;
}

.ps-kpi-accent {
  color: #ffcb65;
}

/* --- Main Container & Cards --- */
.ps-container {
  width: min(1160px, calc(100% - 48px));
  margin: 28px auto 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.ps-info-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}

.ps-card {
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-radius: 14px;
  padding: 26px;
  box-shadow: 0 8px 24px rgba(32, 23, 43, 0.04);
}

.ps-section-eyebrow {
  margin: 0 0 6px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.8px;
  text-transform: uppercase;
  color: #b74429;
}

.ps-section-title {
  margin: 0 0 18px;
  font: 700 22px/1.2 'Space Grotesk', sans-serif;
  color: #20172b;
}

.ps-field-block {
  margin-bottom: 18px;
}

.ps-field-block:last-child {
  margin-bottom: 0;
}

.ps-field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: #6d5d55;
}

.ps-description-text {
  margin: 0;
  font-size: 15px;
  line-height: 1.55;
  color: #20172b;
}

.ps-meta-list {
  margin: 0 0 18px;
  padding: 14px 16px;
  background: #fffaf4;
  border: 1px solid #eadfd5;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ps-meta-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 13px;
}

.ps-meta-row dt {
  font-weight: 700;
  color: #6d5d55;
}

.ps-meta-row dd {
  margin: 0;
}

.ps-inline-link {
  color: #b74429;
  font-weight: 700;
  text-decoration: none;
  word-break: break-word;
}

.ps-inline-link:hover {
  text-decoration: underline;
}

.ps-pill-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ps-service-pill {
  padding: 6px 12px;
  border-radius: 999px;
  background: #20172b;
  color: #ffcb65;
  font-size: 12px;
  font-weight: 700;
}

/* --- Location & Logistics --- */
.ps-location-box {
  padding: 16px;
  border-radius: 10px;
  background: #fffaf4;
  border: 1px solid #eadfd5;
}

.ps-location-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.ps-zone-tag {
  padding: 3px 10px;
  border-radius: 999px;
  background: #fde8df;
  color: #b74429;
  font-size: 11px;
  font-weight: 700;
}

.ps-location-name {
  margin: 4px 0 14px;
  font: 700 18px/1.25 'Space Grotesk', sans-serif;
  color: #20172b;
}

.ps-specs-grid {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.ps-spec-item {
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-radius: 8px;
  padding: 10px 12px;
}

.ps-spec-item dt {
  font-size: 11px;
  font-weight: 700;
  color: #6d5d55;
  margin-bottom: 3px;
}

.ps-spec-item dd {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #20172b;
}

.ps-val-ok {
  color: #166534 !important;
}

.ps-val-muted {
  color: #6d5d55 !important;
}

.ps-perf-block {
  margin-top: 14px;
}

.ps-perf-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ps-perf-item {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #eadfd5;
  font-size: 13px;
}

.ps-needs-block {
  margin-top: 18px;
}

.ps-need-pill {
  padding: 6px 12px;
  border-radius: 8px;
  background: #fdf3e7;
  border: 1px solid #f5cb92;
  color: #6b3b0e;
  font-size: 12px;
  font-weight: 700;
}

.ps-need-inactive {
  background: #f5f1ec;
  border-color: #dfd5cc;
  color: #6d5d55;
}

.ps-muted-note {
  margin: 0;
  font-size: 13px;
  color: #6d5d55;
}

/* --- Requests Section --- */
.ps-requests-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 20px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}

.ps-requests-sub {
  margin: -10px 0 0;
  font-size: 13px;
  color: #6d5d55;
}

.ps-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ps-tab-btn {
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid #dfd1c5;
  background: #fffaf4;
  color: #20172b;
  font: 700 12px 'DM Sans', sans-serif;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ps-tab-btn:hover {
  border-color: #ed6b4b;
  color: #ed6b4b;
}

.ps-tab-active {
  background: #20172b;
  border-color: #20172b;
  color: #ffcb65;
}

.ps-tab-active:hover {
  color: #ffcb65;
}

.ps-requests-groups {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.ps-group-title {
  margin: 0 0 12px;
  font: 700 16px/1.3 'Space Grotesk', sans-serif;
  color: #20172b;
}

.ps-req-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ps-req-item {
  padding: 16px 18px;
  border-radius: 10px;
  border: 1px solid #eadfd5;
  background: #fffaf4;
}

.ps-req-unread {
  border-left: 4px solid #ed6b4b;
  background: #fff6f1;
}

.ps-req-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  flex-wrap: wrap;
}

.ps-req-subject {
  font-size: 15px;
  color: #20172b;
}

.ps-req-meta {
  margin: 4px 0 0;
  font-size: 12px;
  color: #6d5d55;
}

.ps-req-body {
  margin: 10px 0 0;
  font-size: 14px;
  line-height: 1.5;
  color: #20172b;
}

.ps-req-badges {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ps-status-pill {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.ps-status-highlight {
  background: #fde8df;
  color: #b74429;
}

.ps-status-ok {
  background: #dcfce7;
  color: #166534;
}

.ps-status-neutral {
  background: #ede6de;
  color: #5c4e46;
}

.ps-price-pill {
  padding: 4px 10px;
  border-radius: 999px;
  background: #20172b;
  color: #ffcb65;
  font-size: 12px;
  font-weight: 700;
}

.ps-btn-small {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #cbbab0;
  background: #ffffff;
  color: #20172b;
  font: 700 12px 'DM Sans', sans-serif;
  cursor: pointer;
}

.ps-btn-small:hover:not(:disabled) {
  border-color: #20172b;
  background: #ffcb65;
}

.ps-subitems {
  list-style: none;
  margin: 10px 0 0;
  padding: 10px 0 0;
  border-top: 1px dashed #dfd1c5;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  font-size: 13px;
}

.ps-subitems span {
  font-weight: 700;
  color: #b74429;
  margin-left: 4px;
}

.ps-empty-box,
.ps-state-card {
  text-align: center;
  padding: 36px 24px;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #eadfd5;
}

.ps-empty-box {
  background: #fffaf4;
}

.ps-empty-box h3,
.ps-state-card h2 {
  margin: 0 0 8px;
  font: 700 20px/1.25 'Space Grotesk', sans-serif;
}

.ps-empty-box p,
.ps-state-card p {
  margin: 0 0 16px;
  color: #6d5d55;
  font-size: 14px;
}

.ps-btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 11px 20px;
  border-radius: 8px;
  background: #20172b;
  color: #fffaf4;
  text-decoration: none;
  border: none;
  font: 700 14px 'DM Sans', sans-serif;
  cursor: pointer;
}

@media (max-width: 900px) {
  .ps-kpi-grid,
  .ps-info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ps-info-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .ps-hero-inner,
  .ps-container {
    width: calc(100% - 32px);
  }

  .ps-kpi-grid,
  .ps-specs-grid {
    grid-template-columns: 1fr;
  }

  .ps-card {
    padding: 20px;
  }
}
</style>
