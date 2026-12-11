const express = require('express');
const controleur = require('../controllers/prestataire.controller');
const { requireProviderSession } = require('../middlewares/session.middleware');

const router = express.Router();

router.use(requireProviderSession);

/**
 * @swagger
 * /api/prestataires/{id}/espace:
 *   get:
 *     summary: Récupère l'espace complet du prestataire (informations du stand et demandes associées)
 *     tags:
 *       - Prestataires
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant du prestataire (ex. p-camionbleu)
 *       - in: query
 *         name: session
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant de session prestataire
 *     responses:
 *       200:
 *         description: Informations du stand et demandes associées
 *       401:
 *         description: Session absente ou non authentifiée
 *       403:
 *         description: Accès refusé (rôle non prestataire ou autre prestataire)
 *       404:
 *         description: Prestataire introuvable
 */
router.get('/:id/espace', controleur.getEspace);

/**
 * @swagger
 * /api/prestataires/{id}/stand:
 *   get:
 *     summary: Récupère les informations du stand du prestataire (fiche, emplacement et propriétaire)
 *     tags:
 *       - Prestataires
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant du prestataire
 *       - in: query
 *         name: session
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant de session prestataire
 *     responses:
 *       200:
 *         description: Détails du stand du prestataire
 *       401:
 *         description: Session absente ou non authentifiée
 *       403:
 *         description: Accès refusé
 *       404:
 *         description: Prestataire introuvable
 */
router.get('/:id/stand', controleur.getStand);

/**
 * @swagger
 * /api/prestataires/{id}/demandes:
 *   get:
 *     summary: Récupère les demandes associées au stand du prestataire
 *     tags:
 *       - Prestataires
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant du prestataire
 *       - in: query
 *         name: session
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant de session prestataire
 *     responses:
 *       200:
 *         description: Messages de contact, réservations repas, commandes merch et livre d'or du stand
 *       401:
 *         description: Session absente ou non authentifiée
 *       403:
 *         description: Accès refusé
 *       404:
 *         description: Prestataire introuvable
 */
router.get('/:id/demandes', controleur.getDemandes);

/**
 * @swagger
 * /api/prestataires/{id}/demandes/contact/{messageId}:
 *   patch:
 *     summary: Marque un message de contact du stand comme lu ou non lu
 *     tags:
 *       - Prestataires
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant du prestataire
 *       - in: path
 *         name: messageId
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant du message de contact
 *       - in: query
 *         name: session
 *         required: true
 *         schema:
 *           type: string
 *         description: Identifiant de session prestataire
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - read
 *             properties:
 *               read:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Message de contact mis à jour
 *       400:
 *         description: Corps de requête invalide
 *       401:
 *         description: Session absente ou non authentifiée
 *       403:
 *         description: Accès refusé
 *       404:
 *         description: Message introuvable pour ce prestataire
 */
router.patch('/:id/demandes/contact/:messageId', controleur.patchContactMessage);

module.exports = router;
