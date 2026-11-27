export function getLocaleTag(locale) {
  return locale === 'en' ? 'en-US' : 'fr-FR'
}

/**
 * Formate une date calendaire YYYY-MM-DD sans dérive de fuseau horaire.
 */
export function formatCalendarDay(isoDay, locale = 'fr', style = 'weekdayDayMonth') {
  if (!isoDay) return ''
  const datePart = String(isoDay).slice(0, 10)
  const parsed = new Date(`${datePart}T12:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return String(isoDay)

  const options =
    style === 'short'
      ? { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }
      : { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }

  return parsed.toLocaleDateString(getLocaleTag(locale), options)
}

/**
 * Formate un horodatage complet (date d'achat).
 */
export function formatDateTime(isoTimestamp, locale = 'fr') {
  if (!isoTimestamp) return ''
  const parsed = new Date(isoTimestamp)
  if (Number.isNaN(parsed.getTime())) return String(isoTimestamp)

  return parsed.toLocaleDateString(getLocaleTag(locale), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/**
 * Formate un montant en euros selon la locale active.
 */
export function formatPrice(amount, locale = 'fr') {
  const numeric = Number(amount) || 0
  return new Intl.NumberFormat(getLocaleTag(locale), {
    style: 'currency',
    currency: 'EUR',
  }).format(numeric)
}
