const defaultService = require('../services/prestataire.service');
const { ErreurHttp } = require('../middlewares/error.middleware');

function createPrestataireController(service = defaultService) {
  // GET /api/prestataires/:id/espace
  function getEspace(req, res, next) {
    service
      .getEspacePrestataire(req.params.id)
      .then((espace) => res.json(espace))
      .catch(next);
  }

  // GET /api/prestataires/:id/stand
  function getStand(req, res, next) {
    service
      .getStandById(req.params.id)
      .then((stand) => res.json(stand))
      .catch(next);
  }

  // GET /api/prestataires/:id/demandes
  function getDemandes(req, res, next) {
    service
      .getDemandesByProviderId(req.params.id)
      .then((demandes) => res.json(demandes))
      .catch(next);
  }

  // PATCH /api/prestataires/:id/demandes/contact/:messageId
  function patchContactMessage(req, res, next) {
    if (typeof req.body?.read !== 'boolean') {
      return next(
        new ErreurHttp(400, 'DONNEES_INVALIDES', 'Le champ booléen "read" est requis.')
      );
    }

    service
      .updateContactMessageRead(req.params.id, req.params.messageId, req.body.read)
      .then((updated) => res.json(updated))
      .catch(next);
  }

  return {
    getEspace,
    getStand,
    getDemandes,
    patchContactMessage,
  };
}

const defaultController = createPrestataireController(defaultService);

module.exports = {
  createPrestataireController,
  ...defaultController,
};
