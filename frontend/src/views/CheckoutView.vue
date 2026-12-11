<script setup>
import { reactive, ref, computed, onMounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useCartStore } from '@/stores/cart.js'
import { useAuthStore } from '@/stores/auth.js'
import { createOrder } from '@/services/orders.js'
import { ticketTypes, merchItems, meals, mealSlots } from '@/datasource/data.js'
import { localize } from '@/i18n'
import { formatCalendarDay, formatPrice } from '@/utils/formatters.js'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const router = useRouter()
const cart = useCartStore()
const auth = useAuthStore()
const { t, locale } = useI18n()

const form = reactive({
  holderName: auth.displayName || '',
  holderEmail: auth.user?.email || '',
})
const touched = reactive({
  holderName: false,
  holderEmail: false,
})
const attempted = ref(false)
const submitting = ref(false)
const submitError = ref('')

const nameInputRef = ref(null)
const emailInputRef = ref(null)

onMounted(() => {
  if (!auth.isAuthenticated) {
    router.replace({ name: 'login', query: { redirect: '/paiement' } })
    return
  }
  if (!form.holderName) form.holderName = auth.displayName
  if (!form.holderEmail) form.holderEmail = auth.user?.email || ''
})

const hasTicketsInCart = computed(() => cart.lines.some((l) => l.type === 'ticket'))
const hasMealsInCart = computed(() => cart.lines.some((l) => l.type === 'meal'))
const paymentNote = computed(() => {
  if (hasTicketsInCart.value) return t('checkout.demoPaymentNoteTickets')
  if (hasMealsInCart.value) return t('checkout.demoPaymentNoteMeals')
  return t('checkout.demoPaymentNoteMerch')
})

// Repas : jour + heure de retrait affichés dans le récapitulatif
function pickupLabel(line) {
  const slot = mealSlots.find((s) => s._id === line.options?.slotId)
  if (!slot) return ''
  return `${formatCalendarDay(slot.start.slice(0, 10), locale.value)} · ${slot.start.slice(11, 16)} – ${slot.end.slice(11, 16)}`
}
const formattedCartTotal = computed(() => formatPrice(cart.total, locale.value))

const errors = computed(() => {
  const e = {}
  if (form.holderName.trim().length < 2) {
    e.holderName = t('checkout.errors.holderName')
  }
  if (!EMAIL_RE.test(form.holderEmail.trim())) {
    e.holderEmail = t('checkout.errors.holderEmail')
  }
  return e
})

function visibleError(field) {
  return attempted.value || touched[field] ? errors.value[field] || '' : ''
}

function getLineName(line) {
  if (line.name && typeof line.name === 'object') {
    return localize(line.name, locale.value)
  }
  if (line.type === 'ticket') {
    const found = ticketTypes.find((tt) => tt._id === line.itemId)
    if (found?.name) return localize(found.name, locale.value)
  } else if (line.type === 'meal') {
    const found = meals.find((m) => m._id === line.itemId)
    if (found?.name) return localize(found.name, locale.value)
  } else {
    const found = merchItems.find((mi) => mi._id === line.itemId)
    if (found?.name) return localize(found.name, locale.value)
  }
  return line.name
}

async function onPay() {
  if (!auth.isAuthenticated || !auth.user?._id) {
    await router.push({ name: 'login', query: { redirect: '/paiement' } })
    return
  }

  attempted.value = true
  submitError.value = ''

  if (errors.value.holderName) {
    await nextTick()
    nameInputRef.value?.focus()
    return
  }
  if (errors.value.holderEmail) {
    await nextTick()
    emailInputRef.value?.focus()
    return
  }

  submitting.value = true
  try {
    const result = await createOrder(auth.user._id, cart.lines, {
      holderName: form.holderName.trim(),
      holderEmail: form.holderEmail.trim(),
    })

    const orderedMeals = hasMealsInCart.value
    cart.clear()

    if (result.tickets.length > 0) {
      await router.push({
        name: 'mon-billet-detail',
        params: { orderId: result.order._id },
        query: { new: '1' },
      })
    } else if (orderedMeals && !result.order.items.some((i) => i.type !== 'meal')) {
      // Commande 100 % repas : on affiche directement les retraits
      await router.push({
        name: 'mon-billet-detail',
        params: { orderId: result.order._id },
        query: { meal: '1' },
      })
    } else {
      await router.push({
        name: 'mon-billet',
        query: { merchOnly: '1', order: result.order._id },
      })
    }
  } catch (err) {
    if (err?.code === 'UNAUTHORIZED' || err?.code === 'FORBIDDEN') {
      await router.push({ name: 'login', query: { redirect: '/paiement' } })
      return
    }
    submitError.value =
      err?.code === 'OUT_OF_STOCK'
        ? t('checkout.errors.outOfStock')
        : t('checkout.errors.orderFailed')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="co-page">
    <div class="co-shell">
      <header class="co-header">
        <p class="co-eyebrow">
          <span class="co-dot" aria-hidden="true"></span>
          {{ t('checkout.eyebrow') }}
        </p>
        <h1 class="co-title">{{ t('checkout.title') }}</h1>
        <p class="co-subtitle">{{ t('checkout.subtitle', { name: auth.displayName }) }}</p>
      </header>

      <!-- Panier vide -->
      <section v-if="cart.lines.length === 0" class="co-empty">
        <h2>{{ t('checkout.emptyTitle') }}</h2>
        <p>{{ t('checkout.emptyDesc') }}</p>
        <div class="co-empty-actions">
          <RouterLink to="/billets" class="co-btn-primary">
            {{ t('checkout.goToTickets') }} <span aria-hidden="true">↗</span>
          </RouterLink>
          <RouterLink to="/mon-billet" class="co-btn-secondary">
            {{ t('checkout.goToMyTickets') }}
          </RouterLink>
        </div>
      </section>

      <!-- Formulaire + récapitulatif -->
      <div v-else class="co-grid">
        <section class="co-card">
          <h2 class="co-section-title">{{ t('checkout.holderSectionTitle') }}</h2>
          <p class="co-section-desc">{{ t('checkout.holderSectionDesc') }}</p>

          <div v-if="submitError" class="co-alert" role="alert">
            {{ submitError }}
          </div>

          <form novalidate @submit.prevent="onPay" class="co-form">
            <div class="co-field">
              <label for="co-holder-name" class="co-label">
                {{ t('checkout.holderNameLabel') }} <span aria-hidden="true">*</span>
              </label>
              <input
                ref="nameInputRef"
                id="co-holder-name"
                v-model="form.holderName"
                name="holderName"
                type="text"
                autocomplete="name"
                enterkeyhint="next"
                required
                class="co-input"
                :class="{ 'co-input-invalid': visibleError('holderName') }"
                :aria-invalid="visibleError('holderName') ? 'true' : 'false'"
                :aria-describedby="visibleError('holderName') ? 'co-holder-name-err' : undefined"
                @blur="touched.holderName = true"
              />
              <p v-if="visibleError('holderName')" id="co-holder-name-err" class="co-field-error">
                {{ visibleError('holderName') }}
              </p>
            </div>

            <div class="co-field">
              <label for="co-holder-email" class="co-label">
                {{ t('checkout.holderEmailLabel') }} <span aria-hidden="true">*</span>
              </label>
              <input
                ref="emailInputRef"
                id="co-holder-email"
                v-model="form.holderEmail"
                name="holderEmail"
                type="email"
                autocomplete="email"
                spellcheck="false"
                enterkeyhint="done"
                required
                class="co-input"
                :class="{ 'co-input-invalid': visibleError('holderEmail') }"
                :aria-invalid="visibleError('holderEmail') ? 'true' : 'false'"
                :aria-describedby="visibleError('holderEmail') ? 'co-holder-email-err' : undefined"
                @blur="touched.holderEmail = true"
              />
              <p v-if="visibleError('holderEmail')" id="co-holder-email-err" class="co-field-error">
                {{ visibleError('holderEmail') }}
              </p>
            </div>

            <!-- Paiement simulé S3 -->
            <div class="co-payment-box">
              <div class="co-payment-head">
                <span class="co-payment-badge">{{ t('checkout.demoPaymentBadge') }}</span>
                <strong>{{ t('checkout.demoCardLabel') }}</strong>
              </div>
              <p class="co-payment-note">
                {{ paymentNote }}
              </p>
            </div>

            <div class="co-form-actions">
              <button type="submit" class="co-btn-pay" :disabled="submitting">
                {{
                  submitting
                    ? t('checkout.paying')
                    : t('checkout.payBtn', { amount: formattedCartTotal })
                }}
                <span aria-hidden="true">→</span>
              </button>
              <RouterLink to="/panier" class="co-back-cart">
                {{ t('checkout.backToCart', { count: cart.count }) }}
              </RouterLink>
            </div>
          </form>
        </section>

        <aside class="co-summary">
          <p class="co-eyebrow">{{ t('checkout.summaryEyebrow') }}</p>
          <h2 class="co-section-title">{{ t('checkout.summaryTitle') }}</h2>

          <ul class="co-lines">
            <li v-for="(line, index) in cart.lines" :key="index" class="co-line">
              <div>
                <strong>{{ getLineName(line) }}</strong>
                <span v-if="line.options?.day" class="co-line-day">
                  {{ formatCalendarDay(line.options.day, locale) }}
                </span>
                <span v-if="line.type === 'meal'" class="co-line-day">
                  {{ pickupLabel(line) }}
                </span>
                <span class="co-line-qty">
                  {{ line.quantity }} × {{ formatPrice(line.unitPrice, locale) }}
                </span>
              </div>
              <span class="co-line-total">
                {{ formatPrice(line.unitPrice * line.quantity, locale) }}
              </span>
            </li>
          </ul>

          <div class="co-summary-divider"></div>

          <div class="co-total-row">
            <span>{{ t('checkout.totalLabel') }}</span>
            <strong>{{ formattedCartTotal }}</strong>
          </div>
        </aside>
      </div>
    </div>
  </main>
</template>

<style scoped>
.co-page {
  min-height: calc(100vh - 86px);
  background: #fffaf4;
  color: #20172b;
  font-family: 'DM Sans', sans-serif;
  padding: 32px 20px 64px;
}

.co-shell {
  width: min(1060px, 100%);
  margin: 0 auto;
}

.co-header {
  margin-bottom: 28px;
}

.co-eyebrow {
  margin: 0 0 8px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: #b74429;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.co-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ed6b4b;
}

.co-title {
  margin: 0 0 8px;
  font: 700 clamp(28px, 4vw, 40px) / 1.08 'Space Grotesk', sans-serif;
  letter-spacing: -1.4px;
}

.co-subtitle {
  margin: 0;
  font-size: 14px;
  color: #6d5d55;
}

.co-empty {
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-radius: 14px;
  padding: 48px 28px;
  text-align: center;
}

.co-empty h2 {
  margin: 0 0 10px;
  font: 700 24px 'Space Grotesk', sans-serif;
}

.co-empty p {
  margin: 0 0 24px;
  color: #6d5d55;
}

.co-empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}

.co-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 28px;
  align-items: start;
}

.co-card,
.co-summary {
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-radius: 14px;
  padding: 28px;
  box-shadow: 0 8px 24px rgba(32, 23, 43, 0.04);
}

.co-section-title {
  margin: 0 0 6px;
  font: 700 20px 'Space Grotesk', sans-serif;
  letter-spacing: -0.5px;
}

.co-section-desc {
  margin: 0 0 20px;
  font-size: 13px;
  color: #6d5d55;
}

.co-alert {
  background: #fde8e8;
  border: 1px solid #f5b4b4;
  color: #9b1c1c;
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 18px;
  font-size: 13px;
  font-weight: 600;
}

.co-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.co-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.co-label {
  font-size: 13px;
  font-weight: 700;
  color: #20172b;
}

.co-label span {
  color: #b74429;
}

.co-input {
  width: 100%;
  min-height: 48px;
  padding: 10px 14px;
  font: inherit;
  font-size: max(1rem, 1em);
  color: #20172b;
  background: #fffaf4;
  border: 1.5px solid #cbbab0;
  border-radius: 8px;
  box-sizing: border-box;
}

.co-input:focus-visible {
  outline: 3px solid #20172b;
  outline-offset: 2px;
  background: #ffffff;
}

.co-input-invalid {
  border-color: #c53030;
  background: #fff5f5;
}

.co-field-error {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: #b91c1c;
}

.co-payment-box {
  background: #fdf8f2;
  border: 1px dashed #d7bfb0;
  border-radius: 10px;
  padding: 16px;
}

.co-payment-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}

.co-payment-badge {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
  text-transform: uppercase;
  padding: 4px 8px;
  border-radius: 4px;
  background: #ffcb65;
  color: #20172b;
}

.co-payment-note {
  margin: 0;
  font-size: 13px;
  color: #6d5d55;
  line-height: 1.5;
}

.co-form-actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.co-btn-pay,
.co-btn-primary,
.co-btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 48px;
  padding: 13px 22px;
  border-radius: 8px;
  font: 700 14px 'DM Sans', sans-serif;
  text-decoration: none;
  cursor: pointer;
  border: 1px solid transparent;
}

.co-btn-pay {
  width: 100%;
  background: #20172b;
  color: #fffaf4;
}

.co-btn-pay span {
  color: #ffcb65;
}

.co-btn-pay:hover:not(:disabled) {
  background: #37234a;
}

.co-btn-pay:disabled {
  opacity: 0.65;
  cursor: wait;
}

.co-btn-primary {
  background: #20172b;
  color: #fffaf4;
}

.co-btn-secondary {
  background: #fffaf4;
  color: #20172b;
  border-color: #d7bfb0;
}

.co-back-cart {
  text-align: center;
  font-size: 13px;
  font-weight: 700;
  color: #b74429;
  text-decoration: none;
}

.co-lines {
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.co-line {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}

.co-line > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.co-line-day {
  font-size: 12px;
  color: #b74429;
  font-weight: 600;
}

.co-line-qty {
  font-size: 12px;
  color: #6d5d55;
}

.co-line-total {
  font-weight: 700;
  white-space: nowrap;
}

.co-summary-divider {
  height: 1px;
  background: #eadfd5;
  margin: 18px 0;
}

.co-total-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font: 700 20px 'Space Grotesk', sans-serif;
}

@media (max-width: 820px) {
  .co-grid {
    grid-template-columns: 1fr;
  }
}
</style>