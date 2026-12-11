import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const __dirname = dirname(fileURLToPath(import.meta.url))

const { requireProviderSession } = require('../middlewares/session.middleware.js')
const { createPrestataireService } = require('../services/prestataire.service.js')
const { createPrestataireController } = require('../controllers/prestataire.controller.js')

function makeMockReq({ query = {}, params = {}, headers = {}, body = {} } = {}) {
  const lowered = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  )
  return {
    query,
    params,
    body,
    get(name) {
      return lowered[name.toLowerCase()] || ''
    },
  }
}

test('requireProviderSession enforces session presence, prestataire role, and provider scoping', () => {
  // Missing session -> 401
  let capturedErr = null
  requireProviderSession(makeMockReq({ params: { id: 'p-camionbleu' } }), {}, (err) => {
    capturedErr = err
  })
  assert.equal(capturedErr?.status, 401)
  assert.equal(capturedErr?.code, 'NON_AUTHENTIFIE')

  // Non-prestataire role -> 403
  capturedErr = null
  requireProviderSession(
    makeMockReq({
      query: { session: 'sess-123' },
      params: { id: 'p-camionbleu' },
      headers: { 'x-user-role': 'admin' },
    }),
    {},
    (err) => {
      capturedErr = err
    }
  )
  assert.equal(capturedErr?.status, 403)
  assert.equal(capturedErr?.code, 'ACCES_REFUSE')

  // Cross-provider access -> 403
  capturedErr = null
  requireProviderSession(
    makeMockReq({
      query: { session: 'sess-123' },
      params: { id: 'p-crepes' },
      headers: { 'x-user-role': 'prestataire', 'x-provider-id': 'p-camionbleu' },
    }),
    {},
    (err) => {
      capturedErr = err
    }
  )
  assert.equal(capturedErr?.status, 403)
  assert.equal(capturedErr?.code, 'ACCES_REFUSE')

  // Valid provider session -> passes without error and attaches req.sessionId
  const validReq = makeMockReq({
    query: { session: 'sess-valid' },
    params: { id: 'p-camionbleu' },
    headers: { 'x-user-role': 'prestataire', 'x-provider-id': 'p-camionbleu' },
  })
  capturedErr = 'not-called'
  requireProviderSession(validReq, {}, (err) => {
    capturedErr = err
  })
  assert.equal(capturedErr, undefined)
  assert.equal(validReq.sessionId, 'sess-valid')
})

test('prestataire service returns stand + scoped demandes, excludes password hash, and always releases connections', async () => {
  const executedQueries = []
  let releaseCount = 0

  const mockConn = {
    async query(sql, params = []) {
      executedQueries.push({ sql, params })

      if (sql.includes('FROM Prestataires') && sql.includes('id_proprietaire')) {
        if (params[0] === 'p-unknown') return []
        return [
          {
            id_prestataire: 'p-camionbleu',
            type_prestataire: 'restauration',
            nom_fr: 'Le Camion Bleu',
            nom_en: 'Le Camion Bleu',
            genre_fr: 'Burgers et frites',
            genre_en: 'Burgers & Fries',
            description_fr: 'Food truck',
            description_en: 'Food truck',
            image: 'img/stands/camion-bleu.jpg',
            site_web: 'https://example.org/camionbleu',
            id_emplacement: 'l-resto-1',
            id_proprietaire: 'u-camionbleu',
            besoins_json: '{"water":true,"electricity":true,"minAreaM2":20}',
            services_json: '["reservation-repas","contact"]',
          },
        ]
      }
      if (sql.includes('FROM Prestataires')) {
        if (params[0] === 'p-unknown') return []
        return [
          {
            id_prestataire: 'p-camionbleu',
            services_json: '["reservation-repas","contact"]',
          },
        ]
      }
      if (sql.includes('FROM Emplacements')) {
        return [
          {
            id_emplacement: 'l-resto-1',
            nom_fr: 'Stand restauration 1',
            nom_en: 'Food Stand 1',
            type_emplacement: 'restauration',
            x: 300,
            y: 330,
            largeur: 70,
            hauteur: 50,
            surface_m2: 20,
            eau: 1,
            electricite: 1,
            capacite: null,
          },
        ]
      }
      if (sql.includes('FROM Utilisateurs')) {
        assert.equal(sql.includes('mot_de_passe_hash'), false)
        return [
          {
            id_utilisateur: 'u-camionbleu',
            nom_fr: 'Le Camion Bleu',
            nom_en: 'Le Camion Bleu',
            login: 'camionbleu',
            email: 'commande@camionbleu.fr',
            role: 'prestataire',
            id_prestataire: 'p-camionbleu',
          },
        ]
      }
      if (sql.includes('UPDATE MessagesContact')) {
        if (params[1] === 'c-missing') return { affectedRows: 0 }
        return { affectedRows: 1 }
      }
      if (sql.includes('FROM MessagesContact')) {
        return [
          {
            id_message: 'c-2',
            id_prestataire: 'p-camionbleu',
            nom_expediteur: 'Bob Durand',
            email_expediteur: 'bob@example.org',
            sujet: 'Allergies',
            message: 'Sans arachide ?',
            date_envoi: '2027-06-18 17:10:00',
            lu: 1,
          },
        ]
      }
      if (sql.includes('FROM Plats')) {
        return [{ id_plat: 'm-burger', nom_fr: 'Burger classique', nom_en: 'Classic Burger', prix: 11 }]
      }
      if (sql.includes('FROM ReservationsRepas')) {
        return [
          {
            id_reservation: 'mr-1',
            id_utilisateur: 'u-lucas',
            id_creneau: 'ms-1',
            articles_json: '[{"mealId":"m-burger","quantity":2}]',
            total: 22,
            statut: 'confirmee',
            date_reservation: '2027-06-20 12:30:00',
            creneau_debut: '2027-07-10 19:00:00',
            creneau_fin: '2027-07-10 19:30:00',
            client_nom_fr: 'Lucas Frichet',
            client_nom_en: 'Lucas Frichet',
            client_email: 'lucas@example.org',
          },
        ]
      }
      return []
    },
    async release() {
      releaseCount += 1
    },
  }

  const service = createPrestataireService({
    async getConnection() {
      return mockConn
    },
  })

  const espace = await service.getEspacePrestataire('p-camionbleu')
  assert.equal(espace.provider._id, 'p-camionbleu')
  assert.equal(espace.location._id, 'l-resto-1')
  assert.equal(espace.owner.login, 'camionbleu')
  assert.equal('mot_de_passe_hash' in espace.owner, false)
  assert.equal(espace.demandes.contactMessages.length, 1)
  assert.equal(espace.demandes.mealReservations.length, 1)
  assert.equal(espace.demandes.mealReservations[0].items[0].name.fr, 'Burger classique')
  assert.equal(espace.demandes.merchOrders.length, 0)
  assert.equal(espace.demandes.summary.totalRequests, 2)
  assert.equal(releaseCount, 2)

  // Unknown provider -> 404 and connection released
  await assert.rejects(() => service.getStandById('p-unknown'), {
    status: 404,
    code: 'PRESTATAIRE_INTROUVABLE',
  })
  assert.equal(releaseCount, 3)

  // Update contact read state
  const updated = await service.updateContactMessageRead('p-camionbleu', 'c-2', true)
  assert.equal(updated._id, 'c-2')
  assert.equal(updated.read, true)

  // Missing message -> 404
  await assert.rejects(
    () => service.updateContactMessageRead('p-camionbleu', 'c-missing', true),
    { status: 404, code: 'MESSAGE_INTROUVABLE' }
  )

  // Ensure connection is released even on SQL error
  const errorService = createPrestataireService({
    async getConnection() {
      return {
        async query() {
          throw new Error('SQL_FAIL')
        },
        async release() {
          releaseCount += 1
        },
      }
    },
  })
  const beforeErrRelease = releaseCount
  await assert.rejects(() => errorService.getStandById('p-camionbleu'), /SQL_FAIL/)
  assert.equal(releaseCount, beforeErrRelease + 1)

  // Verify every demand query filters by provider parameter
  const demandQueries = executedQueries.filter(
    (q) =>
      q.sql.includes('MessagesContact') ||
      q.sql.includes('ReservationsRepas') ||
      q.sql.includes('LivreOr') ||
      q.sql.includes('Performances')
  )
  assert.ok(demandQueries.every((q) => q.params.includes('p-camionbleu')))
})

test('prestataire controller validates patchContactMessage payload', async () => {
  let calledWith = null
  const controller = createPrestataireController({
    async updateContactMessageRead(providerId, messageId, read) {
      calledWith = { providerId, messageId, read }
      return { _id: messageId, providerId, read }
    },
  })

  // Invalid body -> 400 DONNEES_INVALIDES
  let nextErr = null
  controller.patchContactMessage(
    makeMockReq({ params: { id: 'p-merch', messageId: 'c-3' }, body: { read: 'yes' } }),
    {},
    (err) => {
      nextErr = err
    }
  )
  assert.equal(nextErr?.status, 400)
  assert.equal(nextErr?.code, 'DONNEES_INVALIDES')

  // Valid body -> calls service and returns json
  let jsonPayload = null
  await new Promise((resolveDone) => {
    controller.patchContactMessage(
      makeMockReq({ params: { id: 'p-merch', messageId: 'c-3' }, body: { read: true } }),
      {
        json(payload) {
          jsonPayload = payload
          resolveDone()
        },
      },
      (err) => {
        if (err) throw err
      }
    )
  })
  assert.deepEqual(calledWith, { providerId: 'p-merch', messageId: 'c-3', read: true })
  assert.deepEqual(jsonPayload, { _id: 'c-3', providerId: 'p-merch', read: true })
})

test('init.sql defines prestataire schema tables and seed data', () => {
  const sql = readFileSync(resolve(__dirname, '../db/init.sql'), 'utf8')
  for (const table of [
    'Articles',
    'Pass',
    'Emplacements',
    'Prestataires',
    'Utilisateurs',
    'MessagesContact',
    'Plats',
    'CreneauxRepas',
    'ReservationsRepas',
    'LivreOr',
    'CommandesMerch',
    'Performances',
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE ${table}\\s*\\(`, 'i'))
  }
  assert.match(sql, /'p-camionbleu'/)
  assert.match(sql, /'p-merch'/)
  assert.match(sql, /'p-saucegod'/)
  assert.match(sql, /'p-ezymna'/)
})
