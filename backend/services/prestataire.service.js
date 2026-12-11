const { ErreurHttp } = require('../middlewares/error.middleware');

let cachedPool = null;
function getDefaultPool() {
  if (!cachedPool) {
    cachedPool = require('../db/pool.js');
  }
  return cachedPool;
}

function parseJsonField(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function formatProvider(row) {
  return {
    _id: row.id_prestataire,
    type: row.type_prestataire,
    name: { fr: row.nom_fr, en: row.nom_en },
    genre: { fr: row.genre_fr, en: row.genre_en },
    description: { fr: row.description_fr, en: row.description_en },
    image: row.image || null,
    website: row.site_web || null,
    locationId: row.id_emplacement || null,
    ownerId: row.id_proprietaire,
    needs: parseJsonField(row.besoins_json, {}),
    services: parseJsonField(row.services_json, []),
  };
}

function formatLocation(row) {
  if (!row) return null;
  return {
    _id: row.id_emplacement,
    name: { fr: row.nom_fr, en: row.nom_en },
    type: row.type_emplacement,
    x: Number(row.x),
    y: Number(row.y),
    width: Number(row.largeur),
    height: Number(row.hauteur),
    areaM2: Number(row.surface_m2),
    water: Boolean(row.eau),
    electricity: Boolean(row.electricite),
    capacity: row.capacite !== null && row.capacite !== undefined ? Number(row.capacite) : null,
  };
}

function formatOwner(row) {
  if (!row) return null;
  return {
    _id: row.id_utilisateur,
    name: { fr: row.nom_fr, en: row.nom_en },
    login: row.login,
    email: row.email,
    role: row.role,
    providerId: row.id_prestataire || null,
  };
}

function formatContactMessage(row) {
  return {
    _id: row.id_message,
    providerId: row.id_prestataire,
    senderName: row.nom_expediteur,
    senderEmail: row.email_expediteur,
    subject: row.sujet,
    message: row.message,
    date: row.date_envoi,
    read: Boolean(row.lu),
  };
}

function createPrestataireService(dbPool = null) {
  function resolvePool() {
    return dbPool || getDefaultPool();
  }

  async function getStandById(providerId) {
    let conn;
    try {
      conn = await resolvePool().getConnection();
      const providerRows = await conn.query(
        `SELECT id_prestataire, type_prestataire, nom_fr, nom_en, genre_fr, genre_en,
                description_fr, description_en, image, site_web, id_emplacement,
                id_proprietaire, besoins_json, services_json
         FROM Prestataires
         WHERE id_prestataire = ?;`,
        [providerId]
      );

      if (!providerRows || providerRows.length === 0) {
        throw new ErreurHttp(404, 'PRESTATAIRE_INTROUVABLE', 'Prestataire introuvable.');
      }

      const providerRow = providerRows[0];

      let locationRow = null;
      if (providerRow.id_emplacement) {
        const locationRows = await conn.query(
          `SELECT id_emplacement, nom_fr, nom_en, type_emplacement, x, y, largeur,
                  hauteur, surface_m2, eau, electricite, capacite
           FROM Emplacements
           WHERE id_emplacement = ?;`,
          [providerRow.id_emplacement]
        );
        locationRow = locationRows[0] || null;
      }

      const ownerRows = await conn.query(
        `SELECT id_utilisateur, nom_fr, nom_en, login, email, role, id_prestataire
         FROM Utilisateurs
         WHERE id_utilisateur = ?;`,
        [providerRow.id_proprietaire]
      );

      return {
        provider: formatProvider(providerRow),
        location: formatLocation(locationRow),
        owner: formatOwner(ownerRows[0] || null),
      };
    } finally {
      if (conn) await conn.release();
    }
  }

  async function getDemandesByProviderId(providerId) {
    let conn;
    try {
      conn = await resolvePool().getConnection();
      const providerRows = await conn.query(
        `SELECT id_prestataire, services_json
         FROM Prestataires
         WHERE id_prestataire = ?;`,
        [providerId]
      );

      if (!providerRows || providerRows.length === 0) {
        throw new ErreurHttp(404, 'PRESTATAIRE_INTROUVABLE', 'Prestataire introuvable.');
      }

      const services = parseJsonField(providerRows[0].services_json, []);

      const contactRows = await conn.query(
        `SELECT id_message, id_prestataire, nom_expediteur, email_expediteur,
                sujet, message, date_envoi, lu
         FROM MessagesContact
         WHERE id_prestataire = ?
         ORDER BY date_envoi DESC;`,
        [providerId]
      );
      const contactMessages = contactRows.map(formatContactMessage);

      const mealRows = await conn.query(
        `SELECT id_plat, nom_fr, nom_en, prix
         FROM Plats
         WHERE id_prestataire = ?;`,
        [providerId]
      );
      const mealMap = new Map(mealRows.map((m) => [m.id_plat, m]));

      const reservationRows = await conn.query(
        `SELECT r.id_reservation, r.id_utilisateur, r.id_creneau, r.articles_json,
                r.total, r.statut, r.date_reservation,
                c.debut AS creneau_debut, c.fin AS creneau_fin,
                u.nom_fr AS client_nom_fr, u.nom_en AS client_nom_en, u.email AS client_email
         FROM ReservationsRepas r
         INNER JOIN CreneauxRepas c ON c.id_creneau = r.id_creneau
         LEFT JOIN Utilisateurs u ON u.id_utilisateur = r.id_utilisateur
         WHERE c.id_prestataire = ?
         ORDER BY r.date_reservation DESC;`,
        [providerId]
      );

      const mealReservations = reservationRows.map((row) => {
        const items = parseJsonField(row.articles_json, []).map((item) => {
          const meal = mealMap.get(item.mealId);
          return {
            mealId: item.mealId,
            name: meal ? { fr: meal.nom_fr, en: meal.nom_en } : item.mealId,
            quantity: Number(item.quantity),
            unitPrice: meal ? Number(meal.prix) : null,
          };
        });
        return {
          _id: row.id_reservation,
          userId: row.id_utilisateur,
          slotId: row.id_creneau,
          customerName: row.client_nom_fr
            ? { fr: row.client_nom_fr, en: row.client_nom_en }
            : row.id_utilisateur,
          customerEmail: row.client_email || null,
          slotStart: row.creneau_debut,
          slotEnd: row.creneau_fin,
          items,
          total: Number(row.total),
          status: row.statut,
          date: row.date_reservation,
        };
      });

      const guestbookRows = await conn.query(
        `SELECT id_livre_or, id_artiste, pseudo, message, date_publication
         FROM LivreOr
         WHERE id_artiste = ?
         ORDER BY date_publication DESC;`,
        [providerId]
      );
      const guestbookMessages = guestbookRows.map((row) => ({
        _id: row.id_livre_or,
        artistId: row.id_artiste,
        pseudo: row.pseudo,
        message: row.message,
        date: row.date_publication,
      }));

      let merchOrders = [];
      if (Array.isArray(services) && services.includes('boutique')) {
        const merchRows = await conn.query(
          `SELECT cm.id_commande, cm.id_utilisateur, cm.articles_json, cm.total,
                  cm.statut, cm.date_commande,
                  u.nom_fr AS client_nom_fr, u.nom_en AS client_nom_en, u.email AS client_email
           FROM CommandesMerch cm
           LEFT JOIN Utilisateurs u ON u.id_utilisateur = cm.id_utilisateur
           ORDER BY cm.date_commande DESC;`
        );
        merchOrders = merchRows.map((row) => ({
          _id: row.id_commande,
          userId: row.id_utilisateur,
          customerName: row.client_nom_fr
            ? { fr: row.client_nom_fr, en: row.client_nom_en }
            : row.id_utilisateur,
          customerEmail: row.client_email || null,
          items: parseJsonField(row.articles_json, []),
          total: Number(row.total),
          status: row.statut,
          date: row.date_commande,
        }));
      }

      const performanceRows = await conn.query(
        `SELECT pf.id_performance, pf.id_artiste, pf.id_emplacement, pf.debut, pf.fin,
                e.nom_fr AS scene_nom_fr, e.nom_en AS scene_nom_en
         FROM Performances pf
         LEFT JOIN Emplacements e ON e.id_emplacement = pf.id_emplacement
         WHERE pf.id_artiste = ?
         ORDER BY pf.debut ASC;`,
        [providerId]
      );
      const performances = performanceRows.map((row) => ({
        _id: row.id_performance,
        artistId: row.id_artiste,
        locationId: row.id_emplacement,
        locationName: row.scene_nom_fr
          ? { fr: row.scene_nom_fr, en: row.scene_nom_en }
          : row.id_emplacement,
        start: row.debut,
        end: row.fin,
      }));

      const unreadContacts = contactMessages.filter((msg) => !msg.read).length;
      const totalRequests =
        contactMessages.length +
        mealReservations.length +
        guestbookMessages.length +
        merchOrders.length;

      return {
        contactMessages,
        mealReservations,
        guestbookMessages,
        merchOrders,
        performances,
        summary: {
          totalRequests,
          unreadContacts,
          mealReservationsCount: mealReservations.length,
          guestbookCount: guestbookMessages.length,
          merchOrdersCount: merchOrders.length,
          performancesCount: performances.length,
        },
      };
    } finally {
      if (conn) await conn.release();
    }
  }

  async function getEspacePrestataire(providerId) {
    const [stand, demandes] = await Promise.all([
      getStandById(providerId),
      getDemandesByProviderId(providerId),
    ]);
    return {
      ...stand,
      demandes,
    };
  }

  async function updateContactMessageRead(providerId, messageId, read) {
    let conn;
    try {
      conn = await resolvePool().getConnection();
      const result = await conn.query(
        `UPDATE MessagesContact
         SET lu = ?
         WHERE id_message = ? AND id_prestataire = ?;`,
        [Boolean(read), messageId, providerId]
      );

      if (!result || result.affectedRows === 0) {
        throw new ErreurHttp(404, 'MESSAGE_INTROUVABLE', 'Message de contact introuvable.');
      }

      const rows = await conn.query(
        `SELECT id_message, id_prestataire, nom_expediteur, email_expediteur,
                sujet, message, date_envoi, lu
         FROM MessagesContact
         WHERE id_message = ? AND id_prestataire = ?;`,
        [messageId, providerId]
      );

      return formatContactMessage(rows[0]);
    } finally {
      if (conn) await conn.release();
    }
  }

  return {
    getStandById,
    getDemandesByProviderId,
    getEspacePrestataire,
    updateContactMessageRead,
  };
}

const defaultService = createPrestataireService();

module.exports = {
  createPrestataireService,
  ...defaultService,
};
