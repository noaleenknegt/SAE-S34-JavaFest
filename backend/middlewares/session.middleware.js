const { ErreurHttp } = require('./error.middleware');

function extractSessionToken(req) {
  const querySession = typeof req.query?.session === 'string' ? req.query.session.trim() : '';
  if (querySession) return querySession;

  const authHeader = typeof req.get === 'function' ? req.get('Authorization') : '';
  const [type, token] = (authHeader || '').split(' ');
  if (type === 'Bearer' && token && token.trim()) {
    return token.trim();
  }
  return '';
}

/**
 * Middleware S3 : vérifie la présence d'un identifiant de session et le périmètre prestataire.
 */
function requireProviderSession(req, res, next) {
  const sessionToken = extractSessionToken(req);
  if (!sessionToken) {
    return next(
      new ErreurHttp(401, 'NON_AUTHENTIFIE', 'Paramètre session ou jeton Bearer requis.')
    );
  }

  const headerRole = typeof req.get === 'function' ? req.get('x-user-role') : '';
  const queryRole = typeof req.query?.role === 'string' ? req.query.role : '';
  const role = (headerRole || queryRole || '').trim();
  if (role && role !== 'prestataire') {
    return next(
      new ErreurHttp(403, 'ACCES_REFUSE', 'Accès réservé aux comptes prestataires.')
    );
  }

  const headerProviderId = typeof req.get === 'function' ? req.get('x-provider-id') : '';
  const queryProviderId = typeof req.query?.providerId === 'string' ? req.query.providerId : '';
  const scopedProviderId = (headerProviderId || queryProviderId || '').trim();
  const targetProviderId = typeof req.params?.id === 'string' ? req.params.id.trim() : '';

  if (scopedProviderId && targetProviderId && scopedProviderId !== targetProviderId) {
    return next(
      new ErreurHttp(
        403,
        'ACCES_REFUSE',
        "Accès interdit aux informations d'un autre prestataire."
      )
    );
  }

  req.sessionId = sessionToken;
  return next();
}

module.exports = {
  requireProviderSession,
};
