class ErreurHttp extends Error {
  constructor(statut, code, message) {
    super(message);
    this.status = statut;
    this.code = code;
  }
}

function routeInconnue(req, res) {
  res.status(404).json({
    erreur: {
      code: 'ROUTE_INCONNUE',
      message: `Aucune route pour ${req.method} ${req.originalUrl}.`,
    },
  });
}

// eslint-disable-next-line no-unused-vars
function gestionnaireErreurs(err, req, res, next) {
  const statut = err.status || 500;
  if (statut >= 500) {
    console.error(err);
  }
  let code = err.code || 'ERREUR_INTERNE';
  let message = statut >= 500 ? 'Erreur interne du serveur.' : err.message;
  if (err.type === 'entity.parse.failed') {
    code = 'JSON_INVALIDE';
    message = 'Le corps de la requête n’est pas du JSON valide.';
  }
  res.status(statut).json({ erreur: { code, message } });
}

module.exports = {
  ErreurHttp,
  routeInconnue,
  gestionnaireErreurs,
};
