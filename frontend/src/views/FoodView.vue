<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { providers, meals, locations, mealSlots } from '@/datasource/data.js'
import { localize } from '@/i18n'
import { useCartStore } from '@/stores/cart.js'
import { formatCalendarDay } from '@/utils/formatters.js'

const { t, te, n, locale } = useI18n()
const cart = useCartStore()

// Couleur d'accent de chaque stand (en boucle)
const accents = ['#ed6b4b', '#ffbd70', '#a44852', '#43284e']

// Un stand = un prestataire de type "restauration" + son emplacement + ses plats + ses créneaux
const stands = computed(() =>
  providers
    .filter((provider) => provider.type === 'restauration')
    .map((provider, index) => ({
      provider,
      accent: accents[index % accents.length],
      location: locations.find((l) => l._id === provider.locationId),
      dishes: meals.filter((meal) => meal.providerId === provider._id),
      slots: mealSlots
        .filter((slot) => slot.providerId === provider._id)
        .sort((a, b) => a.start.localeCompare(b.start)),
    }))
)

// ---------- Filtres ----------
const standFilter = ref('all') // 'all' ou _id d'un stand
const tasteFilter = ref('all') // 'all' | 'sale' | 'sucre'
const vegetarianOnly = ref(false)

// Bornes du filtre de prix (calculées sur les plats existants)
const prices = meals.map((m) => m.price)
const minPrice = Math.floor(Math.min(...prices))
const maxPrice = Math.ceil(Math.max(...prices))
const priceCap = ref(maxPrice)

const tasteOptions = [
  { value: 'all', label: 'food.tasteAll' },
  { value: 'sale', label: 'food.tasteSale' },
  { value: 'sucre', label: 'food.tasteSucre' },
]

const filtersActive = computed(
  () =>
    standFilter.value !== 'all' ||
    tasteFilter.value !== 'all' ||
    vegetarianOnly.value ||
    priceCap.value < maxPrice
)

function resetFilters() {
  standFilter.value = 'all'
  tasteFilter.value = 'all'
  vegetarianOnly.value = false
  priceCap.value = maxPrice
}

function matchesFilters(dish) {
  if (vegetarianOnly.value && !dish.vegetarian) return false
  if (tasteFilter.value !== 'all' && dish.taste !== tasteFilter.value) return false
  if (dish.price > priceCap.value) return false
  return true
}

// Stands affichés (filtre stand) avec uniquement les plats qui passent les autres filtres
const visibleStands = computed(() =>
  stands.value
    .filter((s) => standFilter.value === 'all' || s.provider._id === standFilter.value)
    .map((s) => ({ ...s, visibleDishes: s.dishes.filter(matchesFilters) }))
)
const resultsCount = computed(() =>
  visibleStands.value.reduce((sum, s) => sum + s.visibleDishes.length, 0)
)

// ---------- Commande en cours (plats choisis) ----------
const quantities = reactive({})
const selectedSlotId = ref(null)
const justAdded = ref(false)

// Une commande = un seul stand = un seul créneau de retrait
const orderLines = computed(() =>
  meals
    .filter((dish) => (quantities[dish._id] || 0) > 0)
    .map((dish) => ({ dish, quantity: quantities[dish._id] }))
)
const orderCount = computed(() => orderLines.value.reduce((sum, l) => sum + l.quantity, 0))
const orderTotal = computed(() =>
  orderLines.value.reduce((sum, l) => sum + l.quantity * l.dish.price, 0)
)
const orderStandId = computed(() => orderLines.value[0]?.dish.providerId || null)

// Stand dont on affiche les créneaux : celui de la commande, sinon celui choisi dans le filtre
const activeStand = computed(() => {
  const id = orderStandId.value || (standFilter.value !== 'all' ? standFilter.value : null)
  return stands.value.find((s) => s.provider._id === id) || null
})

// Changer de stand actif invalide le créneau choisi
watch(
  () => activeStand.value?.provider._id,
  () => {
    selectedSlotId.value = null
  }
)

function resetOrder() {
  Object.keys(quantities).forEach((key) => delete quantities[key])
  selectedSlotId.value = null
}

// Places encore disponibles sur un créneau (en tenant compte de ce qui est déjà dans le panier)
function seatsRemaining(slot) {
  return cart.remainingStock('meal', null, { slotId: slot._id })
}

// Un créneau est choisissable s'il reste assez de places pour la commande en cours
function slotState(slot) {
  const remaining = seatsRemaining(slot)
  if (remaining <= 0) return 'full'
  if (remaining < orderCount.value) return 'notEnough'
  return 'ok'
}

// Créneaux du stand actif regroupés par jour
const slotGroups = computed(() => {
  const groups = []
  for (const slot of activeStand.value?.slots || []) {
    const day = slot.start.slice(0, 10)
    let group = groups.find((g) => g.day === day)
    if (!group) {
      group = { day, slots: [] }
      groups.push(group)
    }
    group.slots.push(slot)
  }
  return groups
})

function slotTime(slot) {
  // Heure locale du festival lue directement dans la chaîne ISO (pas de dérive de fuseau)
  return `${slot.start.slice(11, 16)} – ${slot.end.slice(11, 16)}`
}

const selectedSlot = computed(
  () => activeStand.value?.slots.find((s) => s._id === selectedSlotId.value) || null
)

// Si la commande grossit au-delà des places du créneau choisi, on désélectionne le créneau
watch(orderCount, () => {
  if (selectedSlot.value && slotState(selectedSlot.value) !== 'ok') {
    selectedSlotId.value = null
  }
})

// Un plat d'un autre stand est bloqué tant que la commande contient un autre stand
function isLocked(dish) {
  return Boolean(orderStandId.value && orderStandId.value !== dish.providerId)
}

// Peut-on encore ajouter un exemplaire ?
function canIncrease(dish) {
  if (isLocked(dish)) return false
  if (!selectedSlot.value) return true
  return orderCount.value < seatsRemaining(selectedSlot.value)
}

function increase(dish) {
  justAdded.value = false
  if (!canIncrease(dish)) return
  quantities[dish._id] = (quantities[dish._id] || 0) + 1
}

function decrease(dish) {
  justAdded.value = false
  const current = quantities[dish._id] || 0
  if (current <= 1) delete quantities[dish._id]
  else quantities[dish._id] = current - 1
}

const canAddToCart = computed(
  () => orderCount.value > 0 && selectedSlot.value && slotState(selectedSlot.value) === 'ok'
)

function addToCart() {
  if (!canAddToCart.value) return
  const options = {
    providerId: activeStand.value.provider._id,
    slotId: selectedSlot.value._id,
  }
  for (const { dish, quantity } of orderLines.value) {
    cart.addItem('meal', dish, options, quantity)
  }
  resetOrder()
  justAdded.value = true
}

// Nom d'un allergène traduit (si la traduction n'existe pas, on affiche la valeur brute)
function allergenLabel(allergen) {
  const key = `food.allergens.${allergen}`
  return te(key) ? t(key) : allergen
}
</script>

<template>
  <div class="fd-page">
    <!-- Hero -->
    <section class="fd-hero">
      <div class="fd-hero-orbit fd-orbit-one"></div>
      <div class="fd-hero-orbit fd-orbit-two"></div>
      <div class="fd-hero-content">
        <p class="eyebrow fd-eyebrow"><span class="live-dot"></span> {{ t('food.heroEyebrow') }}</p>
        <h1 class="fd-hero-title" v-html="t('food.heroTitle')"></h1>
        <p class="fd-hero-sub">{{ t('food.heroSub') }}</p>
      </div>
      <span class="fd-hero-spark" aria-hidden="true">✳</span>
    </section>

    <main class="fd-container">
      <p v-if="stands.length === 0" class="fd-empty">{{ t('food.noStands') }}</p>

      <template v-else>
        <!-- Étape 1 : choix du stand (sert aussi de filtre « stand ») -->
        <h2 class="fd-step-title">{{ t('food.stepStand') }}</h2>
        <div class="fd-stand-picker" role="group" :aria-label="t('food.standsAria')">
          <button
            type="button"
            class="fd-stand-card"
            :class="{ 'fd-stand-card-active': standFilter === 'all' }"
            :style="{ '--accent': '#20172b' }"
            :aria-pressed="standFilter === 'all'"
            @click="standFilter = 'all'"
          >
            <span class="fd-stand-card-genre">{{ t('food.allStandsMeta') }}</span>
            <span class="fd-stand-card-name">{{ t('food.allStands') }}</span>
            <span class="fd-stand-card-meta">
              {{ t('food.dishesCount', { count: meals.length }, meals.length) }}
            </span>
          </button>

          <button
            v-for="stand in stands"
            :key="stand.provider._id"
            type="button"
            class="fd-stand-card"
            :class="{ 'fd-stand-card-active': stand.provider._id === standFilter }"
            :style="{ '--accent': stand.accent }"
            :aria-pressed="stand.provider._id === standFilter"
            @click="standFilter = stand.provider._id"
          >
            <span class="fd-stand-card-genre">{{ localize(stand.provider.genre, locale) }}</span>
            <span class="fd-stand-card-name">{{ localize(stand.provider.name, locale) }}</span>
            <span class="fd-stand-card-meta">
              {{ t('food.dishesCount', { count: stand.dishes.length }, stand.dishes.length) }}
              <template v-if="stand.location"> · {{ localize(stand.location.name, locale) }}</template>
            </span>
            <span class="fd-stand-card-cta">
              {{ stand.provider._id === standFilter ? t('food.standSelected') : t('food.selectStand') }}
            </span>
          </button>
        </div>

        <!-- Étape 2 : filtres + choix des plats -->
        <h2 class="fd-step-title">{{ t('food.stepDishes') }}</h2>

        <div class="fd-filters" role="group" :aria-label="t('food.filtersTitle')">
          <div class="fd-filter-block">
            <span class="fd-filter-label" id="fd-taste-label">{{ t('food.filterTaste') }}</span>
            <div class="fd-chips" role="group" aria-labelledby="fd-taste-label">
              <button
                v-for="opt in tasteOptions"
                :key="opt.value"
                type="button"
                class="fd-chip"
                :class="{ 'fd-chip-active': tasteFilter === opt.value }"
                :aria-pressed="tasteFilter === opt.value"
                @click="tasteFilter = opt.value"
              >
                {{ t(opt.label) }}
              </button>
            </div>
          </div>

          <div class="fd-filter-block">
            <label class="fd-filter-label" for="fd-price">
              {{ t('food.filterPrice') }} :
              <strong>
                {{ priceCap >= maxPrice ? n(maxPrice, 'currency') : t('food.priceUpTo', { price: n(priceCap, 'currency') }) }}
              </strong>
            </label>
            <input
              id="fd-price"
              v-model.number="priceCap"
              class="fd-range"
              type="range"
              :min="minPrice"
              :max="maxPrice"
              step="0.5"
            />
          </div>

          <label class="fd-filter">
            <input v-model="vegetarianOnly" type="checkbox" />
            <span>{{ t('food.vegetarianOnly') }}</span>
          </label>
        </div>

        <div class="fd-results-bar">
          <p class="fd-results-count" aria-live="polite">
            {{ t('food.resultsCount', { count: resultsCount }, resultsCount) }}
          </p>
          <button v-if="filtersActive" type="button" class="fd-reset" @click="resetFilters">
            {{ t('food.resetFilters') }}
          </button>
          <p class="fd-note">{{ t('food.allergenNote') }}</p>
        </div>

        <p v-if="resultsCount === 0" class="fd-empty">
          {{ t('food.noResults') }}
          <button type="button" class="fd-reset" @click="resetFilters">{{ t('food.resetFilters') }}</button>
        </p>

        <!-- Un bloc par stand qui a au moins un plat correspondant -->
        <template v-for="stand in visibleStands" :key="stand.provider._id">
          <section
            v-if="stand.visibleDishes.length > 0"
            class="fd-stand"
            :style="{ '--accent': stand.accent }"
            :aria-labelledby="`stand-${stand.provider._id}`"
          >
            <header class="fd-stand-head">
              <div>
                <p class="fd-stand-genre">{{ localize(stand.provider.genre, locale) }}</p>
                <h2 :id="`stand-${stand.provider._id}`" class="fd-stand-name">
                  {{ localize(stand.provider.name, locale) }}
                </h2>
                <p class="fd-stand-desc">{{ localize(stand.provider.description, locale) }}</p>
              </div>
              <span v-if="stand.location" class="fd-stand-place">
                {{ t('food.place') }} : {{ localize(stand.location.name, locale) }}
              </span>
            </header>

            <ul class="fd-dishes">
              <li
                v-for="dish in stand.visibleDishes"
                :key="dish._id"
                class="fd-dish"
                :class="{
                  'fd-dish-picked': quantities[dish._id] > 0,
                  'fd-dish-locked': isLocked(dish),
                }"
              >
                <div class="fd-dish-top">
                  <h3 class="fd-dish-name">{{ localize(dish.name, locale) }}</h3>
                  <span class="fd-dish-price">{{ n(dish.price, 'currency') }}</span>
                </div>
                <p class="fd-dish-desc">{{ localize(dish.description, locale) }}</p>

                <div class="fd-dish-tags">
                  <span class="fd-tag fd-tag-taste">{{ t(`food.taste.${dish.taste}`) }}</span>
                  <span v-if="dish.vegetarian" class="fd-tag fd-tag-veg">{{ t('food.vegetarian') }}</span>
                  <template v-if="dish.allergens.length">
                    <span class="fd-allergens-label">{{ t('food.allergensLabel') }}</span>
                    <span v-for="allergen in dish.allergens" :key="allergen" class="fd-tag">
                      {{ allergenLabel(allergen) }}
                    </span>
                  </template>
                  <span v-else class="fd-tag fd-tag-none">{{ t('food.noAllergen') }}</span>
                </div>

                <!-- Sélecteur de quantité -->
                <div class="fd-dish-actions">
                  <button
                    v-if="!quantities[dish._id]"
                    type="button"
                    class="fd-btn-add"
                    :disabled="!canIncrease(dish)"
                    :title="isLocked(dish) ? t('food.otherStandLocked') : undefined"
                    @click="increase(dish)"
                  >
                    + {{ t('food.addDish') }}
                  </button>
                  <div v-else class="fd-stepper" role="group" :aria-label="t('food.quantity')">
                    <button
                      type="button"
                      class="fd-stepper-btn"
                      :aria-label="t('food.decreaseDish', { name: localize(dish.name, locale) })"
                      @click="decrease(dish)"
                    >
                      −
                    </button>
                    <span class="fd-stepper-count" aria-live="polite">{{ quantities[dish._id] }}</span>
                    <button
                      type="button"
                      class="fd-stepper-btn"
                      :disabled="!canIncrease(dish)"
                      :aria-label="t('food.increaseDish', { name: localize(dish.name, locale) })"
                      @click="increase(dish)"
                    >
                      +
                    </button>
                  </div>
                </div>
              </li>
            </ul>
          </section>
        </template>

        <p v-if="orderStandId && visibleStands.some((s) => s.provider._id !== orderStandId && s.visibleDishes.length)" class="fd-lock-note">
          {{ t('food.otherStandLocked') }}
        </p>

        <!-- Étape 3 : choix de l'heure de retrait -->
        <section class="fd-pickup" :style="{ '--accent': activeStand?.accent || '#ed6b4b' }">
          <h2 class="fd-step-title">{{ t('food.stepSlot') }}</h2>

          <p v-if="!activeStand" class="fd-empty">{{ t('food.pickStandFirst') }}</p>
          <template v-else>
            <p class="fd-pickup-stand">
              {{ t('food.orderStand', { name: localize(activeStand.provider.name, locale) }) }}
            </p>
            <p v-if="activeStand.slots.length === 0" class="fd-empty">{{ t('food.noSlots') }}</p>

            <fieldset v-else class="fd-slots" :aria-label="t('food.slotsAria')">
              <div
                v-for="group in slotGroups"
                :key="group.day"
                class="fd-slot-group"
                role="group"
                :aria-label="t('food.slotGroupAria', { day: formatCalendarDay(group.day, locale) })"
              >
                <p class="fd-slot-day">{{ formatCalendarDay(group.day, locale) }}</p>
                <div class="fd-slot-list">
                  <label
                    v-for="slot in group.slots"
                    :key="slot._id"
                    class="fd-slot"
                    :class="{
                      'fd-slot-active': slot._id === selectedSlotId,
                      'fd-slot-disabled': slotState(slot) !== 'ok',
                    }"
                  >
                    <input
                      v-model="selectedSlotId"
                      type="radio"
                      name="pickup-slot"
                      class="fd-slot-input"
                      :value="slot._id"
                      :disabled="slotState(slot) !== 'ok'"
                      @change="justAdded = false"
                    />
                    <span class="fd-slot-time">{{ slotTime(slot) }}</span>
                    <span class="fd-slot-seats">
                      <template v-if="slotState(slot) === 'full'">{{ t('food.slotFull') }}</template>
                      <template v-else-if="slotState(slot) === 'notEnough'">
                        {{ t('food.slotNotEnough') }}
                      </template>
                      <template v-else>
                        {{ t('food.slotSeatsLeft', { count: seatsRemaining(slot) }, seatsRemaining(slot)) }}
                      </template>
                    </span>
                  </label>
                </div>
              </div>
            </fieldset>
          </template>

          <!-- Récapitulatif + ajout au panier -->
          <div class="fd-order">
            <div class="fd-order-body">
              <p class="fd-order-title">{{ t('food.yourOrder') }}</p>
              <p v-if="orderLines.length === 0" class="fd-order-hint">{{ t('food.orderEmpty') }}</p>
              <ul v-else class="fd-order-lines">
                <li v-for="line in orderLines" :key="line.dish._id">
                  <span>{{ line.quantity }} × {{ localize(line.dish.name, locale) }}</span>
                  <span>{{ n(line.quantity * line.dish.price, 'currency') }}</span>
                </li>
              </ul>
              <p v-if="selectedSlot" class="fd-order-pickup">
                {{ t('food.pickupTime', { time: slotTime(selectedSlot) }) }}
                · {{ formatCalendarDay(selectedSlot.start.slice(0, 10), locale) }}
              </p>
              <p v-else-if="orderLines.length > 0" class="fd-order-hint">
                {{ t('food.chooseSlotHint') }}
              </p>
            </div>

            <div class="fd-order-side">
              <p class="fd-order-total">
                {{ t('food.total') }} <strong>{{ n(orderTotal, 'currency') }}</strong>
              </p>
              <button type="button" class="fd-btn-cart" :disabled="!canAddToCart" @click="addToCart">
                {{ t('food.addToCart') }} <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <div v-if="justAdded" class="fd-added" role="status">
            <span>✓ {{ t('food.addedToCart') }}</span>
            <RouterLink to="/panier" class="fd-added-link">{{ t('food.viewCart') }} ↗</RouterLink>
          </div>
        </section>
      </template>
    </main>

    <!-- Footer -->
    <footer class="site-footer fd-footer">
      <RouterLink class="footer-brand" to="/">{{ t('footer.brand') }}<span>✳</span></RouterLink>
      <p>{{ t('footer.text') }}</p>
      <span>{{ t('footer.copyright', { year: 2027 }) }}</span>
    </footer>
  </div>
</template>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&display=swap');

.fd-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #fffaf4;
  color: #20172b;
  font-family: 'DM Sans', sans-serif;
  overflow-x: hidden;
}

/* --- Hero --- */
.fd-hero {
  position: relative;
  min-height: 200px;
  width: min(1240px, calc(100% - 40px));
  margin: 0 auto 36px;
  padding: 44px 50px;
  overflow: hidden;
  border-radius: 12px;
  color: #fffaf4;
  background: radial-gradient(ellipse at 78% 30%, rgba(255, 170, 93, .38), transparent 30%),
    radial-gradient(ellipse at 92% 85%, rgba(241, 109, 78, .62), transparent 35%),
    linear-gradient(118deg, #291b3b 0%, #43284e 52%, #a44852 100%);
  box-sizing: border-box;
}
.fd-hero-content {
  position: relative;
  z-index: 2;
  max-width: 640px;
}
.fd-eyebrow {
  margin: 0 0 14px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 2.2px;
  text-transform: uppercase;
}
.fd-hero h1 {
  margin: 0;
  font: 700 clamp(36px, 5.2vw, 56px)/1.05 'Space Grotesk', sans-serif;
  letter-spacing: -2px;
}
:deep(.fd-hero h1 span) {
  color: #ffbd70;
}
.fd-hero-sub {
  margin: 12px 0 0;
  color: #eee1e8;
  font-size: 14px;
  line-height: 1.6;
}
.fd-hero-orbit {
  position: absolute;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 50%;
  pointer-events: none;
}
.fd-orbit-one { width: 440px; height: 440px; right: -80px; top: -120px; }
.fd-orbit-two { width: 300px; height: 300px; right: 60px; top: -30px; border-style: dashed; }
.fd-hero-spark {
  position: absolute;
  right: 6%;
  top: 50%;
  transform: translateY(-50%);
  font-size: 140px;
  color: rgba(255, 255, 255, 0.1);
  pointer-events: none;
  line-height: 1;
}

/* --- Layout --- */
.fd-container {
  width: min(1240px, calc(100% - 40px));
  margin: 0 auto;
  flex: 1;
  padding-bottom: 70px;
}

/* --- Filtre --- */
.fd-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 24px;
  margin-bottom: 8px;
}
.fd-filter {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.fd-filter input {
  width: 17px;
  height: 17px;
  accent-color: #ed6b4b;
  cursor: pointer;
}
.fd-note {
  margin: 0 0 18px;
  font-size: 11.5px;
  color: #9c8b82;
}

/* --- Stand --- */
.fd-stand {
  margin-bottom: 30px;
  padding: 28px 30px 30px;
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-top: 4px solid var(--accent);
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(43, 29, 58, 0.03);
}
.fd-stand-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 24px;
  margin-bottom: 22px;
}
.fd-stand-genre {
  margin: 0 0 6px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.6px;
  text-transform: uppercase;
  color: #9c8b82;
}
.fd-stand-name {
  margin: 0;
  font: 700 clamp(24px, 3vw, 32px)/1.1 'Space Grotesk', sans-serif;
  letter-spacing: -1px;
}
.fd-stand-desc {
  margin: 8px 0 0;
  max-width: 560px;
  font-size: 13.5px;
  line-height: 1.6;
  color: #6f6176;
}
.fd-stand-place {
  padding: 7px 13px;
  border-radius: 999px;
  background: #f9e8dc;
  font-size: 11px;
  font-weight: 700;
  color: #b4532f;
  white-space: nowrap;
}

/* --- Plats --- */
.fd-dishes {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}
.fd-dish {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  background: #fffaf4;
  border: 1px solid #eadfd5;
  border-radius: 10px;
}
.fd-dish-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.fd-dish-name {
  margin: 0;
  font: 700 17px/1.25 'Space Grotesk', sans-serif;
}
.fd-dish-price {
  font: 700 16px 'Space Grotesk', sans-serif;
  color: #ed6b4b;
  white-space: nowrap;
}
.fd-dish-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: #6f6176;
}
.fd-dish-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: auto;
}
.fd-allergens-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: #9c8b82;
}
.fd-tag {
  padding: 3px 9px;
  border-radius: 999px;
  background: #f4e8dc;
  font-size: 10.5px;
  font-weight: 700;
  color: #5b4a50;
}
.fd-tag-veg {
  background: #e3f1dc;
  color: #2f6b2a;
}
.fd-tag-none {
  background: transparent;
  padding-left: 0;
  color: #9c8b82;
}

.fd-empty {
  margin: 4px 0 0;
  padding: 18px;
  border: 1px dashed #dfcebf;
  border-radius: 10px;
  font-size: 13px;
  color: #8a7a80;
  text-align: center;
}

/* --- Filtres --- */
.fd-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 18px 36px;
  margin-bottom: 14px;
  padding: 16px 20px;
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-radius: 12px;
}
.fd-filter-block { display: flex; flex-direction: column; gap: 8px; min-width: 200px; }
.fd-filter-label {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 1.2px;
  text-transform: uppercase;
  color: #9c8b82;
}
.fd-filter-label strong { color: #20172b; letter-spacing: 0; text-transform: none; font-size: 13px; }
.fd-chips { display: flex; gap: 8px; }
.fd-chip {
  padding: 7px 16px;
  border: 1.5px solid #eadfd5;
  border-radius: 999px;
  background: #fffaf4;
  font: 700 12.5px 'DM Sans', sans-serif;
  color: #20172b;
  cursor: pointer;
}
.fd-chip:hover { border-color: #ed6b4b; }
.fd-chip-active { background: #20172b; border-color: #20172b; color: #fffaf4; }
.fd-chip:focus-visible, .fd-reset:focus-visible { outline: 3px solid #43284e; outline-offset: 2px; }
.fd-range { width: 220px; accent-color: #ed6b4b; cursor: pointer; }
.fd-results-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
  margin-bottom: 20px;
}
.fd-results-count { margin: 0; font-size: 13px; font-weight: 700; }
.fd-results-bar .fd-note { margin: 0 0 0 auto; }
.fd-reset {
  padding: 0;
  border: 0;
  background: none;
  font: 700 12.5px 'DM Sans', sans-serif;
  color: #b4532f;
  text-decoration: underline;
  cursor: pointer;
}
.fd-empty .fd-reset { margin-left: 8px; }
.fd-tag-taste { background: #20172b; color: #fffaf4; }
.fd-dish-locked { opacity: .55; }
.fd-lock-note { margin: -10px 0 26px; font-size: 12.5px; color: #8a7a80; }
.fd-pickup { margin-top: 36px; }
.fd-pickup-stand { margin: 0 0 12px; font-size: 14px; font-weight: 800; color: var(--accent); }

/* --- Étapes --- */
.fd-step-title {
  margin: 0 0 14px;
  font: 700 13px 'DM Sans', sans-serif;
  letter-spacing: 1.4px;
  text-transform: uppercase;
  color: #b74429;
}
.fd-step-inline { margin: 0; }

/* --- Choix du stand --- */
.fd-stand-picker {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
  margin-bottom: 30px;
}
.fd-stand-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 18px 20px;
  text-align: left;
  font-family: inherit;
  color: inherit;
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-top: 4px solid var(--accent);
  border-radius: 12px;
  cursor: pointer;
  transition: transform .15s ease, box-shadow .15s ease, border-color .15s ease;
}
.fd-stand-card:hover { transform: translateY(-2px); box-shadow: 0 8px 22px rgba(43, 29, 58, 0.08); }
.fd-stand-card:focus-visible { outline: 3px solid #43284e; outline-offset: 2px; }
.fd-stand-card-active {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent), 0 8px 22px rgba(43, 29, 58, 0.08);
}
.fd-stand-card-genre {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.6px;
  text-transform: uppercase;
  color: #9c8b82;
}
.fd-stand-card-name { font: 700 22px/1.1 'Space Grotesk', sans-serif; letter-spacing: -.6px; }
.fd-stand-card-meta { font-size: 12.5px; color: #6f6176; }
.fd-stand-card-cta {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 800;
  color: #b4532f;
}
.fd-stand-card-active .fd-stand-card-cta { color: #2f6b2a; }

/* --- Plats : sélection --- */
.fd-dish-picked { border-color: var(--accent); background: #fff4ea; }
.fd-dish-actions { margin-top: 4px; }
.fd-btn-add {
  padding: 8px 16px;
  border: 1.5px solid #20172b;
  border-radius: 999px;
  background: transparent;
  font: 700 12.5px 'DM Sans', sans-serif;
  color: #20172b;
  cursor: pointer;
}
.fd-btn-add:hover:not(:disabled) { background: #20172b; color: #fffaf4; }
.fd-btn-add:disabled { opacity: .4; cursor: not-allowed; }
.fd-stepper {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border: 1.5px solid #20172b;
  border-radius: 999px;
  background: #ffffff;
}
.fd-stepper-btn {
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 50%;
  background: #20172b;
  color: #fffaf4;
  font: 700 16px/1 'DM Sans', sans-serif;
  cursor: pointer;
}
.fd-stepper-btn:disabled { opacity: .35; cursor: not-allowed; }
.fd-stepper-count { min-width: 28px; text-align: center; font-weight: 800; font-size: 14px; }

/* --- Créneaux de retrait --- */
.fd-slots { margin: 0; padding: 0; border: 0; min-width: 0; }
.fd-slot-group { margin-bottom: 16px; }
.fd-slot-day {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 800;
  text-transform: capitalize;
}
.fd-slot-list { display: flex; flex-wrap: wrap; gap: 10px; }
.fd-slot {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 150px;
  padding: 11px 16px;
  background: #fffaf4;
  border: 1.5px solid #eadfd5;
  border-radius: 10px;
  cursor: pointer;
  transition: border-color .15s ease, background .15s ease;
}
.fd-slot:hover:not(.fd-slot-disabled) { border-color: var(--accent); }
.fd-slot-input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
.fd-slot:has(.fd-slot-input:focus-visible) { outline: 3px solid #43284e; outline-offset: 2px; }
.fd-slot-active { border-color: var(--accent); background: #fff0e2; box-shadow: 0 0 0 1.5px var(--accent); }
.fd-slot-disabled { opacity: .5; cursor: not-allowed; }
.fd-slot-disabled .fd-slot-input { cursor: not-allowed; }
.fd-slot-time { font: 700 15px 'Space Grotesk', sans-serif; }
.fd-slot-seats { font-size: 11.5px; color: #6f6176; }

/* --- Récapitulatif de la commande --- */
.fd-order {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px 24px;
  margin-top: 26px;
  padding: 20px 22px;
  background: #20172b;
  border-radius: 12px;
  color: #fffaf4;
}
.fd-order-body { flex: 1 1 280px; }
.fd-order-title {
  margin: 0 0 8px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.8px;
  text-transform: uppercase;
  color: #ffbd70;
}
.fd-order-hint { margin: 0; font-size: 13px; color: #d8c9d0; }
.fd-order-lines { list-style: none; margin: 0 0 8px; padding: 0; font-size: 13.5px; }
.fd-order-lines li { display: flex; justify-content: space-between; gap: 16px; padding: 2px 0; }
.fd-order-pickup { margin: 6px 0 0; font-size: 13px; font-weight: 700; color: #ffbd70; }
.fd-order-side { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
.fd-order-total { margin: 0; font-size: 13px; }
.fd-order-total strong { margin-left: 6px; font: 700 22px 'Space Grotesk', sans-serif; }
.fd-btn-cart {
  padding: 12px 22px;
  border: 0;
  border-radius: 999px;
  background: #ed6b4b;
  color: #fff;
  font: 800 14px 'DM Sans', sans-serif;
  cursor: pointer;
}
.fd-btn-cart:hover:not(:disabled) { background: #d95a3b; }
.fd-btn-cart:disabled { background: #6f6176; cursor: not-allowed; }
.fd-btn-cart:focus-visible, .fd-btn-add:focus-visible, .fd-stepper-btn:focus-visible {
  outline: 3px solid #ffbd70;
  outline-offset: 2px;
}

.fd-added {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 14px;
  padding: 12px 16px;
  border-radius: 10px;
  background: #e3f1dc;
  color: #2f6b2a;
  font-size: 13.5px;
  font-weight: 700;
}
.fd-added-link { color: #2f6b2a; text-decoration: underline; }

/* --- Footer --- */
.fd-footer {
  margin-top: auto;
  border-top: 1px solid #eadfd5;
  padding: 32px 0 35px;
  width: min(1240px, calc(100% - 64px));
}

/* --- Responsive --- */
@media (max-width: 760px) {
  .fd-hero {
    width: calc(100% - 24px);
    padding: 34px 22px;
    margin-bottom: 22px;
    min-height: auto;
  }
  .fd-hero h1 {
    font-size: clamp(30px, 8vw, 40px);
    letter-spacing: -1.2px;
  }
  .fd-hero-spark { display: none; }
  .fd-orbit-one { right: -200px; }
  .fd-orbit-two { right: -120px; }
  .fd-container {
    width: calc(100% - 24px);
    padding-bottom: 40px;
  }
  .fd-stand { padding: 20px 16px 22px; }
  .fd-stand-place { white-space: normal; }
  .fd-dishes { grid-template-columns: 1fr; }
  .fd-order-side { align-items: stretch; width: 100%; }
  .fd-results-bar .fd-note { margin-left: 0; }
  .fd-range { width: 100%; }
  .fd-filter-block { min-width: 100%; }
  .fd-slot { flex: 1 1 140px; }
}
</style>