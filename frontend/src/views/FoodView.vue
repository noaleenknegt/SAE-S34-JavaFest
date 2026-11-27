<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { providers, meals, locations } from '@/datasource/data.js'
import { localize } from '@/i18n'

const { t, te, n, locale } = useI18n()

// Filtre : n'afficher que les plats végétariens
const vegetarianOnly = ref(false)

// Couleur d'accent de chaque stand (en boucle)
const accents = ['#ed6b4b', '#ffbd70', '#a44852', '#43284e']

// Un stand = un prestataire de type "restauration" + son emplacement + ses plats
const stands = computed(() =>
  providers
    .filter((provider) => provider.type === 'restauration')
    .map((provider) => {
      const dishes = meals.filter((meal) => meal.providerId === provider._id)
      return {
        provider,
        location: locations.find((l) => l._id === provider.locationId),
        dishes,
        visibleDishes: vegetarianOnly.value ? dishes.filter((d) => d.vegetarian) : dishes,
      }
    })
)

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
      <!-- Filtre -->
      <div class="fd-toolbar">
        <label class="fd-filter">
          <input v-model="vegetarianOnly" type="checkbox" />
          <span>{{ t('food.vegetarianOnly') }}</span>
        </label>
        <p class="fd-note">{{ t('food.allergenNote') }}</p>
      </div>

      <p v-if="stands.length === 0" class="fd-empty">{{ t('food.noStands') }}</p>

      <!-- Un bloc par stand de restauration -->
      <section
        v-for="(stand, index) in stands"
        :key="stand.provider._id"
        class="fd-stand"
        :style="{ '--accent': accents[index % accents.length] }"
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

        <p v-if="stand.dishes.length === 0" class="fd-empty">{{ t('food.noMenu') }}</p>
        <p v-else-if="stand.visibleDishes.length === 0" class="fd-empty">{{ t('food.noVegetarian') }}</p>

        <ul v-else class="fd-dishes">
          <li v-for="dish in stand.visibleDishes" :key="dish._id" class="fd-dish">
            <div class="fd-dish-top">
              <h3 class="fd-dish-name">{{ localize(dish.name, locale) }}</h3>
              <span class="fd-dish-price">{{ n(dish.price, 'currency') }}</span>
            </div>
            <p class="fd-dish-desc">{{ localize(dish.description, locale) }}</p>

            <div class="fd-dish-tags">
              <span v-if="dish.vegetarian" class="fd-tag fd-tag-veg">{{ t('food.vegetarian') }}</span>
              <template v-if="dish.allergens.length">
                <span class="fd-allergens-label">{{ t('food.allergensLabel') }}</span>
                <span v-for="allergen in dish.allergens" :key="allergen" class="fd-tag">
                  {{ allergenLabel(allergen) }}
                </span>
              </template>
              <span v-else class="fd-tag fd-tag-none">{{ t('food.noAllergen') }}</span>
            </div>
          </li>
        </ul>
      </section>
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
  margin-bottom: 26px;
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
  margin: 0;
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
}
</style>