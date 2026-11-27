<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import QRCode from 'qrcode'
import { localize } from '@/i18n'
import { formatCalendarDay, formatDateTime, formatPrice } from '@/utils/formatters.js'

const props = defineProps({
  ticket: {
    type: Object,
    required: true,
  },
  showDetailLink: {
    type: Boolean,
    default: true,
  },
  isPrintHidden: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['print'])

const { t, locale } = useI18n()
const qrDataUrl = ref('')
const qrError = ref(false)

const ticketCode = computed(() => props.ticket.code || props.ticket.qrCode || '')
const passTitle = computed(() => localize(props.ticket.passName, locale.value))

const formattedDays = computed(() => {
  const days = props.ticket.validDays
  if (!Array.isArray(days) || days.length === 0) {
    return t('myTickets.allFestivalDays')
  }
  return days.map((day) => formatCalendarDay(day, locale.value, 'weekdayDayMonth')).join(' · ')
})

const formattedTotalPrice = computed(() => formatPrice(props.ticket.totalPrice, locale.value))
const formattedUnitPrice = computed(() => formatPrice(props.ticket.unitPrice, locale.value))
const formattedPurchaseDate = computed(() => formatDateTime(props.ticket.purchaseDate, locale.value))

async function generateQr(payload) {
  if (!payload) {
    qrDataUrl.value = ''
    return
  }
  try {
    qrError.value = false
    qrDataUrl.value = await QRCode.toDataURL(String(payload), {
      width: 400,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    })
  } catch {
    qrError.value = true
    qrDataUrl.value = ''
  }
}

watch(ticketCode, (code) => generateQr(code), { immediate: true })
</script>

<template>
  <article
    class="tkc-ticket"
    :class="{ 'mt-print-hidden': isPrintHidden }"
    :aria-labelledby="`ticket-title-${ticket._id}`"
  >
    <!-- Partie principale du billet -->
    <div class="tkc-main">
      <header class="tkc-header">
        <div class="tkc-brand-row">
          <div class="tkc-brand">
            <span class="tkc-brand-mark" aria-hidden="true">✳</span>
            <span>{{ ticket.festivalName || 'La Java Festival' }}</span>
          </div>
          <span class="tkc-edition-pill">
            {{ t('myTickets.editionBadge', { year: ticket.edition || 2027 }) }}
          </span>
        </div>

        <div class="tkc-title-row">
          <div>
            <p class="tkc-pass-kicker">{{ t('myTickets.passLabel') }}</p>
            <h2 :id="`ticket-title-${ticket._id}`" class="tkc-pass-title">
              {{ passTitle }}
            </h2>
          </div>
          <span class="tkc-pass-code-badge">{{ ticket.passCode || 'PASS' }}</span>
        </div>
      </header>

      <div class="tkc-body">
        <dl class="tkc-meta-grid">
          <div class="tkc-meta-item tkc-meta-wide">
            <dt>{{ t('myTickets.fields.validDays') }}</dt>
            <dd>{{ formattedDays }}</dd>
          </div>

          <div class="tkc-meta-item">
            <dt>{{ t('myTickets.fields.holder') }}</dt>
            <dd>
              <strong>{{ ticket.holderName }}</strong>
              <span v-if="ticket.holderEmail" class="tkc-meta-sub">{{ ticket.holderEmail }}</span>
            </dd>
          </div>

          <div class="tkc-meta-item">
            <dt>{{ t('myTickets.fields.orderNumber') }}</dt>
            <dd class="tkc-mono">{{ ticket.orderNumber || ticket.orderId }}</dd>
          </div>

          <div class="tkc-meta-item">
            <dt>{{ t('myTickets.fields.quantity') }}</dt>
            <dd>
              <strong>{{ t('myTickets.quantityValue', { count: ticket.quantity }, ticket.quantity) }}</strong>
            </dd>
          </div>

          <div class="tkc-meta-item">
            <dt>{{ t('myTickets.fields.price') }}</dt>
            <dd>
              <strong>{{ formattedTotalPrice }}</strong>
              <span v-if="ticket.quantity > 1" class="tkc-meta-sub">
                ({{ ticket.quantity }} × {{ formattedUnitPrice }})
              </span>
            </dd>
          </div>

          <div class="tkc-meta-item tkc-meta-wide">
            <dt>{{ t('myTickets.fields.editionLocation') }}</dt>
            <dd>
              {{ t('myTickets.editionValue', { year: ticket.edition || 2027, location: ticket.location }) }}
            </dd>
          </div>

          <div v-if="formattedPurchaseDate" class="tkc-meta-item tkc-meta-wide">
            <dt>{{ t('myTickets.fields.purchaseDate') }}</dt>
            <dd>{{ formattedPurchaseDate }}</dd>
          </div>
        </dl>

        <footer class="tkc-actions mt-no-print">
          <RouterLink
            v-if="showDetailLink"
            :to="{ name: 'mon-billet-detail', params: { orderId: ticket.orderId } }"
            class="tkc-btn-detail"
          >
            {{ t('myTickets.viewOrderTicket') }} <span aria-hidden="true">↗</span>
          </RouterLink>
          <button
            type="button"
            class="tkc-btn-print"
            @click="emit('print', ticket._id)"
          >
            <span aria-hidden="true">⎙</span>
            <span>{{ t('myTickets.printSingle') }}</span>
          </button>
        </footer>
      </div>
    </div>

    <!-- Ligne de perforation façon souche de billet -->
    <div class="tkc-perforation" aria-hidden="true">
      <span class="tkc-notch tkc-notch-start"></span>
      <span class="tkc-dash-line"></span>
      <span class="tkc-notch tkc-notch-end"></span>
    </div>

    <!-- Souche QR Code -->
    <aside class="tkc-stub">
      <div class="tkc-status-row">
        <span
          class="tkc-status-pill"
          :class="ticket.used ? 'tkc-status-used' : 'tkc-status-valid'"
        >
          {{ ticket.used ? t('myTickets.statusUsed') : t('myTickets.statusValid') }}
        </span>
      </div>

      <div class="tkc-qr-frame">
        <img
          v-if="qrDataUrl"
          :src="qrDataUrl"
          :alt="t('myTickets.qrAlt', { code: ticketCode })"
          class="tkc-qr-image"
          width="200"
          height="200"
        />
        <div v-else class="tkc-qr-fallback" role="status">
          {{ qrError ? t('myTickets.qrError') : t('myTickets.qrLoading') }}
        </div>
      </div>

      <div class="tkc-code-box">
        <span class="tkc-code-label">{{ t('myTickets.ticketCodeLabel') }}</span>
        <strong class="tkc-code-value">{{ ticketCode }}</strong>
      </div>

      <p class="tkc-scan-hint">{{ t('myTickets.scanHint') }}</p>
    </aside>
  </article>
</template>

<style scoped>
.tkc-ticket {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 28px 280px;
  background: #ffffff;
  border: 1.5px solid #dfd1c5;
  border-radius: 16px;
  box-shadow: 0 12px 34px rgba(32, 23, 43, 0.07);
  overflow: hidden;
  break-inside: avoid;
  page-break-inside: avoid;
}

/* --- Main section --- */
.tkc-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.tkc-header {
  padding: 22px 26px 20px;
  background: linear-gradient(120deg, #20172b 0%, #37234a 65%, #5c2b46 100%);
  color: #fffaf4;
}

.tkc-brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.tkc-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: 700 13px 'Space Grotesk', sans-serif;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: #fffaf4;
}

.tkc-brand-mark {
  color: #ed6b4b;
  font-size: 15px;
}

.tkc-edition-pill {
  font: 800 11px 'DM Sans', sans-serif;
  letter-spacing: 1px;
  text-transform: uppercase;
  padding: 4px 10px;
  border-radius: 999px;
  background: #ffcb65;
  color: #20172b;
}

.tkc-title-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.tkc-pass-kicker {
  margin: 0 0 4px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1.4px;
  text-transform: uppercase;
  color: #ffbd70;
}

.tkc-pass-title {
  margin: 0;
  font: 700 clamp(24px, 2.8vw, 32px) / 1.1 'Space Grotesk', sans-serif;
  letter-spacing: -0.8px;
  color: #fffaf4;
}

.tkc-pass-code-badge {
  flex-shrink: 0;
  font: 700 12px 'Space Grotesk', sans-serif;
  letter-spacing: 1px;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid rgba(255, 250, 244, 0.28);
  background: rgba(255, 250, 244, 0.12);
  color: #fffaf4;
}

.tkc-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 22px 26px 24px;
  gap: 20px;
}

.tkc-meta-grid {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 20px;
}

.tkc-meta-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.tkc-meta-wide {
  grid-column: 1 / -1;
}

.tkc-meta-item dt {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.4px;
  text-transform: uppercase;
  color: #7b675d;
}

.tkc-meta-item dd {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  color: #20172b;
  word-break: break-word;
}

.tkc-meta-sub {
  display: block;
  font-size: 12px;
  color: #6d5d55;
  font-weight: 500;
}

.tkc-mono {
  font-family: 'Space Grotesk', ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 700;
  letter-spacing: 0.4px;
}

.tkc-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px dashed #eadfd5;
}

.tkc-btn-detail,
.tkc-btn-print {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 10px 16px;
  border-radius: 8px;
  font: 700 13px 'DM Sans', sans-serif;
  cursor: pointer;
  transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease;
}

.tkc-btn-detail {
  background: #20172b;
  color: #fffaf4;
  text-decoration: none;
  border: 1px solid #20172b;
}

.tkc-btn-detail span {
  color: #ffcb65;
}

.tkc-btn-detail:hover {
  background: #37234a;
  transform: translateY(-1px);
}

.tkc-btn-print {
  background: #fffaf4;
  color: #20172b;
  border: 1px solid #d7bfb0;
}

.tkc-btn-print:hover {
  border-color: #ed6b4b;
  color: #b74429;
  transform: translateY(-1px);
}

.tkc-btn-detail:focus-visible,
.tkc-btn-print:focus-visible {
  outline: 3px solid #20172b;
  outline-offset: 2px;
}

/* --- Perforation divider --- */
.tkc-perforation {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: linear-gradient(90deg, #ffffff 49%, #fdf8f2 51%);
}

.tkc-dash-line {
  width: 0;
  height: calc(100% - 34px);
  border-left: 2px dashed #d7bfb0;
}

.tkc-notch {
  position: absolute;
  left: 50%;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #fffaf4;
  border: 1.5px solid #dfd1c5;
  transform: translateX(-50%);
}

.tkc-notch-start {
  top: -14px;
}

.tkc-notch-end {
  bottom: -14px;
}

/* --- Stub / QR zone --- */
.tkc-stub {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 24px 22px;
  background: #fdf8f2;
  text-align: center;
}

.tkc-status-row {
  width: 100%;
  display: flex;
  justify-content: center;
}

.tkc-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.8px;
  text-transform: uppercase;
}

.tkc-status-valid {
  background: #e6f6ec;
  color: #165b31;
  border: 1px solid #a8dfc0;
}

.tkc-status-used {
  background: #fde8e8;
  color: #9b1c1c;
  border: 1px solid #f8b4b4;
}

.tkc-qr-frame {
  display: grid;
  place-items: center;
  padding: 12px;
  background: #ffffff;
  border: 2px solid #20172b;
  border-radius: 14px;
  box-shadow: 0 6px 18px rgba(32, 23, 43, 0.08);
}

.tkc-qr-image {
  display: block;
  width: 196px;
  height: 196px;
  image-rendering: crisp-edges;
}

.tkc-qr-fallback {
  width: 196px;
  height: 196px;
  display: grid;
  place-items: center;
  font-size: 12px;
  color: #6d5d55;
}

.tkc-code-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
}

.tkc-code-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.4px;
  text-transform: uppercase;
  color: #7b675d;
}

.tkc-code-value {
  display: inline-block;
  padding: 6px 14px;
  border-radius: 8px;
  background: #20172b;
  color: #ffcb65;
  font: 700 18px 'Space Grotesk', ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 2px;
}

.tkc-scan-hint {
  margin: 0;
  font-size: 11px;
  line-height: 1.45;
  color: #6d5d55;
  max-width: 220px;
}

/* --- Responsive stack (< 860px) --- */
@media (max-width: 860px) {
  .tkc-ticket {
    grid-template-columns: 1fr;
  }

  .tkc-perforation {
    height: 28px;
    flex-direction: row;
    background: linear-gradient(180deg, #ffffff 49%, #fdf8f2 51%);
  }

  .tkc-dash-line {
    width: calc(100% - 34px);
    height: 0;
    border-left: 0;
    border-top: 2px dashed #d7bfb0;
  }

  .tkc-notch {
    top: 50%;
    transform: translateY(-50%);
  }

  .tkc-notch-start {
    left: -14px;
    top: 50%;
  }

  .tkc-notch-end {
    left: auto;
    right: -14px;
    bottom: auto;
    top: 50%;
  }
}

@media (max-width: 520px) {
  .tkc-header,
  .tkc-body {
    padding: 18px;
  }

  .tkc-meta-grid {
    grid-template-columns: 1fr;
  }

  .tkc-qr-image {
    width: 180px;
    height: 180px;
  }
}

/* --- Print --- */
@media print {
  .mt-no-print {
    display: none !important;
  }

  .mt-print-hidden {
    display: none !important;
  }

  .tkc-ticket {
    grid-template-columns: minmax(0, 1fr) 24px 250px !important;
    box-shadow: none !important;
    border: 1.5px solid #20172b !important;
    margin-bottom: 16px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .tkc-header {
    background: #20172b !important;
    color: #ffffff !important;
  }

  .tkc-notch {
    background: #ffffff !important;
    border-color: #20172b !important;
  }

  .tkc-qr-frame {
    box-shadow: none !important;
  }
}
</style>
