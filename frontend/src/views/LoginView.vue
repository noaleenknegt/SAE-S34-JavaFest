<script setup>
import { reactive, ref, computed, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth.js'
import { useCartStore } from '@/stores/cart.js'
import { localize } from '@/i18n'
import { users } from '@/datasource/data.js'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const cart = useCartStore()
const { t, locale } = useI18n()

const form = reactive({
  login: '',
  password: '',
})
const touched = reactive({
  login: false,
  password: false,
})
const attempted = ref(false)
const submitting = ref(false)
const authError = ref('')
const showPassword = ref(false)

const loginInputRef = ref(null)
const passwordInputRef = ref(null)

const explicitRedirect = computed(() => {
  const raw = route.query.redirect
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw
  }
  return ''
})

function defaultRouteForRole(role) {
  if (role === 'prestataire') return '/espace-prestataire'
  if (role === 'admin') return '/'
  return '/mon-espace'
}

const isRedirectFromCheckout = computed(() => explicitRedirect.value.startsWith('/paiement'))
const hasRedirectPrompt = computed(() => typeof route.query.redirect === 'string' && route.query.redirect.length > 0)

const DEMO_PROVIDER_IDS = ['u-camionbleu', 'u-merch', 'u-saucegod', 'u-radio', 'u-atelier']

const demoPublicAccounts = computed(() =>
  users
    .filter((u) => u.role === 'public')
    .map((u) => ({
      _id: u._id,
      name: u.name,
      login: u.login,
      password: u.password,
      hasTicketsHint: u._id !== 'u-emma',
    }))
)

const demoProviderAccounts = computed(() =>
  users
    .filter((u) => u.role === 'prestataire' && DEMO_PROVIDER_IDS.includes(u._id))
    .map((u) => ({
      _id: u._id,
      name: localize(u.name, locale.value),
      login: u.login,
      password: u.password,
      providerId: u.providerId,
    }))
)

const fieldErrors = computed(() => {
  const errors = {}
  if (!form.login.trim()) {
    errors.login = t('login.errors.identifierRequired')
  }
  if (!form.password) {
    errors.password = t('login.errors.passwordRequired')
  }
  return errors
})

function visibleError(field) {
  return attempted.value || touched[field] ? fieldErrors.value[field] || '' : ''
}

function clearAuthError() {
  if (authError.value) {
    authError.value = ''
  }
}

function fillDemoAccount(account) {
  form.login = account.login
  form.password = account.password
  touched.login = false
  touched.password = false
  attempted.value = false
  authError.value = ''
}

async function onSubmit() {
  attempted.value = true
  authError.value = ''

  if (fieldErrors.value.login) {
    await nextTick()
    loginInputRef.value?.focus()
    return
  }
  if (fieldErrors.value.password) {
    await nextTick()
    passwordInputRef.value?.focus()
    return
  }

  submitting.value = true
  try {
    const session = await auth.login({
      login: form.login.trim(),
      password: form.password,
    })
    const target = explicitRedirect.value || defaultRouteForRole(session.user?.role)
    await router.push(target)
  } catch {
    authError.value = t('login.errors.invalidCredentials')
  } finally {
    submitting.value = false
  }
}

async function handleLogout() {
  await auth.logout()
  form.password = ''
  touched.login = false
  touched.password = false
  attempted.value = false
  authError.value = ''
}
</script>

<template>
  <main class="lg-page">
    <div class="lg-shell">
      <section class="lg-card">
        <p class="lg-eyebrow">
          <span class="lg-dot" aria-hidden="true"></span>
          {{ t('login.eyebrow') }}
        </p>

        <!-- État déjà connecté -->
        <template v-if="auth.isAuthenticated">
          <h1 class="lg-title">{{ t('login.connectedTitle', { name: auth.displayName }) }}</h1>
          <p class="lg-subtitle">
            {{ t('login.connectedSubtitle', { login: auth.user.login, role: auth.user.role }) }}
          </p>

          <div class="lg-connected-actions">
            <RouterLink
              v-if="auth.user?.role === 'prestataire'"
              to="/espace-prestataire"
              class="lg-btn-primary"
            >
              {{ t('login.goToProviderSpace') }} <span aria-hidden="true">↗</span>
            </RouterLink>
            <RouterLink v-else to="/mon-billet" class="lg-btn-primary">
              {{ t('login.goToTickets') }} <span aria-hidden="true">↗</span>
            </RouterLink>
            <RouterLink v-if="cart.count > 0" to="/paiement" class="lg-btn-accent">
              {{ t('login.resumeCheckout', { count: cart.count }) }} <span aria-hidden="true">→</span>
            </RouterLink>
            <button type="button" class="lg-btn-secondary" @click="handleLogout">
              {{ t('login.logoutBtn') }}
            </button>
          </div>
        </template>

        <!-- Formulaire de connexion -->
        <template v-else>
          <h1 class="lg-title">{{ t('login.title') }}</h1>
          <p class="lg-subtitle">{{ t('login.subtitle') }}</p>

          <div v-if="hasRedirectPrompt" class="lg-notice" role="status">
            <strong>
              {{ isRedirectFromCheckout ? t('login.checkoutRedirectTitle') : t('login.protectedRedirectTitle') }}
            </strong>
            <p v-if="isRedirectFromCheckout && cart.count > 0">
              {{ t('login.checkoutCartPreserved', { count: cart.count }, cart.count) }}
            </p>
          </div>

          <div v-if="authError" class="lg-alert" role="alert">
            {{ authError }}
          </div>

          <form novalidate @submit.prevent="onSubmit" class="lg-form">
            <div class="lg-field">
              <label for="login-username" class="lg-label">
                {{ t('login.identifierLabel') }} <span aria-hidden="true">*</span>
              </label>
              <input
                ref="loginInputRef"
                id="login-username"
                v-model="form.login"
                name="username"
                type="text"
                autocomplete="username"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                enterkeyhint="next"
                required
                class="lg-input"
                :class="{ 'lg-input-invalid': visibleError('login') }"
                :aria-invalid="visibleError('login') ? 'true' : 'false'"
                :aria-describedby="visibleError('login') ? 'login-username-error' : undefined"
                @blur="touched.login = true"
                @input="clearAuthError"
              />
              <p
                v-if="visibleError('login')"
                id="login-username-error"
                class="lg-field-error"
              >
                {{ visibleError('login') }}
              </p>
            </div>

            <div class="lg-field">
              <label for="login-password" class="lg-label">
                {{ t('login.passwordLabel') }} <span aria-hidden="true">*</span>
              </label>
              <div class="lg-password-wrap">
                <input
                  ref="passwordInputRef"
                  id="login-password"
                  v-model="form.password"
                  name="password"
                  :type="showPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  enterkeyhint="done"
                  required
                  class="lg-input lg-input-password"
                  :class="{ 'lg-input-invalid': visibleError('password') }"
                  :aria-invalid="visibleError('password') ? 'true' : 'false'"
                  :aria-describedby="visibleError('password') ? 'login-password-error' : undefined"
                  @blur="touched.password = true"
                  @input="clearAuthError"
                />
                <button
                  type="button"
                  class="lg-toggle-pw"
                  :aria-pressed="showPassword"
                  :aria-label="showPassword ? t('login.hidePassword') : t('login.showPassword')"
                  @click="showPassword = !showPassword"
                >
                  {{ showPassword ? t('login.hideShort') : t('login.showShort') }}
                </button>
              </div>
              <p
                v-if="visibleError('password')"
                id="login-password-error"
                class="lg-field-error"
              >
                {{ visibleError('password') }}
              </p>
            </div>

            <button type="submit" class="lg-btn-primary lg-submit" :disabled="submitting">
              {{ submitting ? t('login.submitting') : t('login.submitBtn') }}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <!-- Identifiants de démonstration (S3) -->
          <aside class="lg-demo-box" :aria-label="t('login.demoTitle')">
            <p class="lg-demo-title">{{ t('login.demoTitle') }}</p>
            <p class="lg-demo-desc">{{ t('login.demoDesc') }}</p>
            <ul class="lg-demo-list">
              <li v-for="acc in demoPublicAccounts" :key="acc._id" class="lg-demo-item">
                <div class="lg-demo-info">
                  <strong>{{ acc.name }}</strong>
                  <code>{{ acc.login }} / {{ acc.password }}</code>
                  <span class="lg-demo-tag">
                    {{ acc.hasTicketsHint ? t('login.demoHasTickets') : t('login.demoNoTickets') }}
                  </span>
                </div>
                <button
                  type="button"
                  class="lg-demo-fill"
                  @click="fillDemoAccount(acc)"
                >
                  {{ t('login.demoUseBtn') }}
                </button>
              </li>
            </ul>
          </aside>

          <!-- Prestataires de démonstration (S3) -->
          <aside class="lg-demo-box" :aria-label="t('login.demoProvidersTitle')">
            <p class="lg-demo-title">{{ t('login.demoProvidersTitle') }}</p>
            <p class="lg-demo-desc">{{ t('login.demoProvidersDesc') }}</p>
            <ul class="lg-demo-list">
              <li v-for="acc in demoProviderAccounts" :key="acc._id" class="lg-demo-item">
                <div class="lg-demo-info">
                  <strong>{{ acc.name }}</strong>
                  <code>{{ acc.login }} / {{ acc.password }}</code>
                </div>
                <button
                  type="button"
                  class="lg-demo-fill"
                  @click="fillDemoAccount(acc)"
                >
                  {{ t('login.demoUseBtn') }}
                </button>
              </li>
            </ul>
          </aside>
        </template>

        <div class="lg-footer-link">
          <RouterLink to="/" class="lg-back-link">{{ t('login.backHome') }}</RouterLink>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.lg-page {
  min-height: calc(100vh - 86px);
  background: #fffaf4;
  color: #20172b;
  font-family: 'DM Sans', sans-serif;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 36px 20px 60px;
}

.lg-shell {
  width: min(520px, 100%);
}

.lg-card {
  background: #ffffff;
  border: 1px solid #eadfd5;
  border-radius: 14px;
  padding: 36px 32px;
  box-shadow: 0 10px 32px rgba(32, 23, 43, 0.06);
}

.lg-eyebrow {
  margin: 0 0 10px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: #b74429;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.lg-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ed6b4b;
}

.lg-title {
  margin: 0 0 8px;
  font: 700 clamp(24px, 4vw, 30px) / 1.15 'Space Grotesk', sans-serif;
  letter-spacing: -0.8px;
  color: #20172b;
}

.lg-subtitle {
  margin: 0 0 22px;
  font-size: 14px;
  line-height: 1.55;
  color: #6d5d55;
}

.lg-notice {
  background: #fdf3e7;
  border: 1px solid #f5cb92;
  color: #6b3b0e;
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 18px;
  font-size: 13px;
}

.lg-notice p {
  margin: 4px 0 0;
}

.lg-alert {
  background: #fde8e8;
  border: 1px solid #f5b4b4;
  color: #9b1c1c;
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 18px;
  font-size: 13px;
  font-weight: 600;
}

.lg-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.lg-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lg-label {
  font-size: 13px;
  font-weight: 700;
  color: #20172b;
}

.lg-label span {
  color: #b74429;
}

.lg-input {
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
  transition: border-color 0.15s ease, background 0.15s ease;
}

.lg-input:focus-visible {
  outline: 3px solid #20172b;
  outline-offset: 2px;
  border-color: #20172b;
  background: #ffffff;
}

.lg-input-invalid {
  border-color: #c53030;
  background: #fff5f5;
}

.lg-password-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.lg-input-password {
  padding-right: 88px;
}

.lg-toggle-pw {
  position: absolute;
  right: 6px;
  min-height: 36px;
  padding: 6px 10px;
  border: 1px solid #dfd1c5;
  border-radius: 6px;
  background: #ffffff;
  color: #20172b;
  font: 700 12px 'DM Sans', sans-serif;
  cursor: pointer;
}

.lg-toggle-pw:focus-visible {
  outline: 3px solid #20172b;
  outline-offset: 1px;
}

.lg-field-error {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: #b91c1c;
}

.lg-btn-primary,
.lg-btn-accent,
.lg-btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 48px;
  padding: 12px 20px;
  border-radius: 8px;
  font: 700 14px 'DM Sans', sans-serif;
  text-decoration: none;
  cursor: pointer;
  transition: transform 0.15s ease, background 0.15s ease;
}

.lg-btn-primary {
  background: #20172b;
  color: #fffaf4;
  border: 1px solid #20172b;
}

.lg-btn-primary span {
  color: #ffcb65;
}

.lg-btn-primary:hover:not(:disabled) {
  background: #37234a;
  transform: translateY(-1px);
}

.lg-btn-primary:disabled {
  opacity: 0.65;
  cursor: wait;
}

.lg-btn-accent {
  background: #ffcb65;
  color: #20172b;
  border: 1px solid #e6b24c;
}

.lg-btn-secondary {
  background: #fffaf4;
  color: #20172b;
  border: 1px solid #cbbab0;
}

.lg-submit {
  width: 100%;
  margin-top: 4px;
}

.lg-connected-actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* --- Demo credentials --- */
.lg-demo-box {
  margin-top: 26px;
  padding-top: 20px;
  border-top: 1px dashed #dfd1c5;
}

.lg-demo-title {
  margin: 0 0 4px;
  font: 700 12px 'Space Grotesk', sans-serif;
  letter-spacing: 0.8px;
  text-transform: uppercase;
  color: #20172b;
}

.lg-demo-desc {
  margin: 0 0 12px;
  font-size: 12px;
  color: #6d5d55;
}

.lg-demo-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lg-demo-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fffaf4;
  border: 1px solid #eadfd5;
}

.lg-demo-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}

.lg-demo-info code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #20172b;
  font-weight: 700;
}

.lg-demo-tag {
  font-size: 11px;
  color: #6d5d55;
}

.lg-demo-fill {
  flex-shrink: 0;
  min-height: 36px;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #20172b;
  background: #ffffff;
  color: #20172b;
  font: 700 12px 'DM Sans', sans-serif;
  cursor: pointer;
}

.lg-demo-fill:hover {
  background: #ffcb65;
}

.lg-footer-link {
  margin-top: 22px;
  text-align: center;
}

.lg-back-link {
  font-size: 13px;
  font-weight: 700;
  color: #b74429;
  text-decoration: none;
}

.lg-back-link:hover {
  color: #20172b;
}

@media (max-width: 480px) {
  .lg-card {
    padding: 26px 20px;
  }

  .lg-demo-item {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
