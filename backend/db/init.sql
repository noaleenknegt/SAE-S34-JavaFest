DROP TABLE IF EXISTS Performances;
DROP TABLE IF EXISTS CommandesMerch;
DROP TABLE IF EXISTS LivreOr;
DROP TABLE IF EXISTS ReservationsRepas;
DROP TABLE IF EXISTS CreneauxRepas;
DROP TABLE IF EXISTS Plats;
DROP TABLE IF EXISTS MessagesContact;
DROP TABLE IF EXISTS Utilisateurs;
DROP TABLE IF EXISTS Prestataires;
DROP TABLE IF EXISTS Emplacements;
DROP TABLE IF EXISTS Articles;
DROP TABLE IF EXISTS Pass;

CREATE TABLE Articles (
    id_article INT AUTO_INCREMENT,
    nom_article VARCHAR(255),
    stock INT,
    image VARCHAR(255),
    prix DECIMAL(15, 2),
    PRIMARY KEY (id_article)
);

CREATE TABLE Pass (
    id_pass INT AUTO_INCREMENT,
    nom_pass VARCHAR(255),
    prix DECIMAL(15, 2),
    quantite_restante INT,
    quantite_base INT,
    duree INT,
    PRIMARY KEY (id_pass)
);

CREATE TABLE Emplacements (
    id_emplacement VARCHAR(64) NOT NULL,
    nom_fr VARCHAR(255) NOT NULL,
    nom_en VARCHAR(255) NOT NULL,
    type_emplacement ENUM('scene', 'restauration', 'marchand', 'partenaire', 'bar', 'technique') NOT NULL,
    x INT NOT NULL,
    y INT NOT NULL,
    largeur INT NOT NULL,
    hauteur INT NOT NULL,
    surface_m2 INT NOT NULL DEFAULT 0,
    eau BOOLEAN NOT NULL DEFAULT FALSE,
    electricite BOOLEAN NOT NULL DEFAULT FALSE,
    capacite INT NULL,
    PRIMARY KEY (id_emplacement)
);

CREATE TABLE Prestataires (
    id_prestataire VARCHAR(64) NOT NULL,
    type_prestataire ENUM('artiste', 'restauration', 'marchand', 'partenaire') NOT NULL,
    nom_fr VARCHAR(255) NOT NULL,
    nom_en VARCHAR(255) NOT NULL,
    genre_fr VARCHAR(255) NOT NULL,
    genre_en VARCHAR(255) NOT NULL,
    description_fr TEXT NOT NULL,
    description_en TEXT NOT NULL,
    image VARCHAR(255) NULL,
    site_web VARCHAR(255) NULL,
    id_emplacement VARCHAR(64) NULL,
    id_proprietaire VARCHAR(64) NOT NULL,
    besoins_json TEXT NOT NULL,
    services_json TEXT NOT NULL,
    PRIMARY KEY (id_prestataire),
    CONSTRAINT fk_prestataires_emplacement
        FOREIGN KEY (id_emplacement) REFERENCES Emplacements(id_emplacement)
        ON DELETE SET NULL
);

CREATE TABLE Utilisateurs (
    id_utilisateur VARCHAR(64) NOT NULL,
    nom_fr VARCHAR(255) NOT NULL,
    nom_en VARCHAR(255) NOT NULL,
    login VARCHAR(100) NOT NULL UNIQUE,
    mot_de_passe_hash VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    role ENUM('public', 'prestataire', 'admin') NOT NULL,
    id_prestataire VARCHAR(64) NULL,
    PRIMARY KEY (id_utilisateur),
    CONSTRAINT fk_utilisateurs_prestataire
        FOREIGN KEY (id_prestataire) REFERENCES Prestataires(id_prestataire)
        ON DELETE SET NULL
);

CREATE TABLE MessagesContact (
    id_message VARCHAR(64) NOT NULL,
    id_prestataire VARCHAR(64) NOT NULL,
    nom_expediteur VARCHAR(255) NOT NULL,
    email_expediteur VARCHAR(255) NOT NULL,
    sujet VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    date_envoi DATETIME NOT NULL,
    lu BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id_message),
    CONSTRAINT fk_contact_prestataire
        FOREIGN KEY (id_prestataire) REFERENCES Prestataires(id_prestataire)
        ON DELETE CASCADE
);

CREATE TABLE Plats (
    id_plat VARCHAR(64) NOT NULL,
    id_prestataire VARCHAR(64) NOT NULL,
    nom_fr VARCHAR(255) NOT NULL,
    nom_en VARCHAR(255) NOT NULL,
    description_fr TEXT NOT NULL,
    description_en TEXT NOT NULL,
    prix DECIMAL(10, 2) NOT NULL,
    vegetarien BOOLEAN NOT NULL DEFAULT FALSE,
    allergenes_json TEXT NOT NULL,
    PRIMARY KEY (id_plat),
    CONSTRAINT fk_plats_prestataire
        FOREIGN KEY (id_prestataire) REFERENCES Prestataires(id_prestataire)
        ON DELETE CASCADE
);

CREATE TABLE CreneauxRepas (
    id_creneau VARCHAR(64) NOT NULL,
    id_prestataire VARCHAR(64) NOT NULL,
    debut DATETIME NOT NULL,
    fin DATETIME NOT NULL,
    places_total INT NOT NULL,
    places_restantes INT NOT NULL,
    PRIMARY KEY (id_creneau),
    CONSTRAINT fk_creneaux_prestataire
        FOREIGN KEY (id_prestataire) REFERENCES Prestataires(id_prestataire)
        ON DELETE CASCADE
);

CREATE TABLE ReservationsRepas (
    id_reservation VARCHAR(64) NOT NULL,
    id_utilisateur VARCHAR(64) NOT NULL,
    id_creneau VARCHAR(64) NOT NULL,
    articles_json TEXT NOT NULL,
    total DECIMAL(10, 2) NOT NULL,
    statut ENUM('confirmee', 'annulee', 'retiree') NOT NULL DEFAULT 'confirmee',
    date_reservation DATETIME NOT NULL,
    PRIMARY KEY (id_reservation),
    CONSTRAINT fk_reservations_utilisateur
        FOREIGN KEY (id_utilisateur) REFERENCES Utilisateurs(id_utilisateur)
        ON DELETE CASCADE,
    CONSTRAINT fk_reservations_creneau
        FOREIGN KEY (id_creneau) REFERENCES CreneauxRepas(id_creneau)
        ON DELETE CASCADE
);

CREATE TABLE LivreOr (
    id_livre_or VARCHAR(64) NOT NULL,
    id_artiste VARCHAR(64) NOT NULL,
    pseudo VARCHAR(100) NOT NULL,
    message TEXT NOT NULL,
    date_publication DATETIME NOT NULL,
    PRIMARY KEY (id_livre_or),
    CONSTRAINT fk_livre_or_artiste
        FOREIGN KEY (id_artiste) REFERENCES Prestataires(id_prestataire)
        ON DELETE CASCADE
);

CREATE TABLE CommandesMerch (
    id_commande VARCHAR(64) NOT NULL,
    id_utilisateur VARCHAR(64) NOT NULL,
    articles_json TEXT NOT NULL,
    total DECIMAL(10, 2) NOT NULL,
    statut ENUM('precommandee', 'retiree', 'annulee') NOT NULL DEFAULT 'precommandee',
    date_commande DATETIME NOT NULL,
    PRIMARY KEY (id_commande),
    CONSTRAINT fk_commandes_merch_utilisateur
        FOREIGN KEY (id_utilisateur) REFERENCES Utilisateurs(id_utilisateur)
        ON DELETE CASCADE
);

CREATE TABLE Performances (
    id_performance VARCHAR(64) NOT NULL,
    id_artiste VARCHAR(64) NOT NULL,
    id_emplacement VARCHAR(64) NOT NULL,
    debut DATETIME NOT NULL,
    fin DATETIME NOT NULL,
    PRIMARY KEY (id_performance),
    CONSTRAINT fk_performances_artiste
        FOREIGN KEY (id_artiste) REFERENCES Prestataires(id_prestataire)
        ON DELETE CASCADE,
    CONSTRAINT fk_performances_emplacement
        FOREIGN KEY (id_emplacement) REFERENCES Emplacements(id_emplacement)
        ON DELETE CASCADE
);

-- ---------- Données initiales ----------

INSERT INTO Emplacements (id_emplacement, nom_fr, nom_en, type_emplacement, x, y, largeur, hauteur, surface_m2, eau, electricite, capacite) VALUES
('l-scene-principale', 'Scène principale', 'Main Stage', 'scene', 380, 40, 240, 110, 400, FALSE, TRUE, 5000),
('l-scene-secondaire', 'Scène secondaire', 'Secondary Stage', 'scene', 60, 180, 170, 90, 220, FALSE, TRUE, 1500),
('l-scene-decouverte', 'Scène découverte', 'Discovery Stage', 'scene', 770, 180, 150, 80, 120, FALSE, TRUE, 600),
('l-resto-1', 'Stand restauration 1', 'Food Stand 1', 'restauration', 300, 330, 70, 50, 20, TRUE, TRUE, NULL),
('l-resto-2', 'Stand restauration 2', 'Food Stand 2', 'restauration', 390, 330, 70, 50, 15, TRUE, TRUE, NULL),
('l-resto-3', 'Stand restauration 3', 'Food Stand 3', 'restauration', 480, 330, 70, 50, 15, TRUE, TRUE, NULL),
('l-merch-1', 'Stand merch 1', 'Merch Stand 1', 'marchand', 640, 330, 60, 45, 9, FALSE, TRUE, NULL),
('l-merch-2', 'Stand artisanat', 'Handicraft Stand', 'marchand', 710, 330, 60, 45, 9, FALSE, TRUE, NULL),
('l-partenaire-1', 'Stand partenaire 1', 'Partner Stand 1', 'partenaire', 640, 400, 80, 50, 16, FALSE, TRUE, NULL);

INSERT INTO Prestataires (id_prestataire, type_prestataire, nom_fr, nom_en, genre_fr, genre_en, description_fr, description_en, image, site_web, id_emplacement, id_proprietaire, besoins_json, services_json) VALUES
('p-saucegod', 'artiste', 'Saucegod', 'Saucegod', 'Rap', 'Rap', 'Le nain le plus grand de France, flow tranchant et énergie brute.', 'The greatest little giant of France, razor-sharp flow and raw energy.', 'img/artistes/saucegod.jpg', 'https://example.org/saucegod', NULL, 'u-saucegod', '{"stage":true,"sound":true,"electricity":true,"backstage":true}', '["planning","livre-or"]'),
('p-ezymna', 'artiste', 'DJ Ezymna', 'DJ Ezymna', 'Électro', 'Electro', 'Sets électro et house, ambiance garantie jusqu''au bout de la nuit.', 'Electro and house sets, guaranteed hype until the early morning.', 'img/artistes/dj-nova.jpg', 'https://example.org/djezymna', NULL, 'u-ezymna', '{"stage":true,"sound":true,"electricity":true,"backstage":true}', '["planning","livre-or"]'),
('p-maya', 'artiste', 'Maya Lune', 'Maya Lune', 'Folk / Pop', 'Folk / Pop', 'Voix douce et guitare acoustique, des textes poétiques en français.', 'Soft vocals and acoustic guitar, weaving poetic lyrics in French.', 'img/artistes/maya-lune.jpg', 'https://example.org/mayalune', NULL, 'u-maya', '{"stage":true,"sound":true,"electricity":true,"backstage":true}', '["planning","livre-or"]'),
('p-brass', 'artiste', 'Brass Bandits', 'Brass Bandits', 'Funk', 'Funk', 'Fanfare funk de huit musiciens, cuivres et groove.', 'Eight-piece funk brass band packed with brass power and irresistible groove.', 'img/artistes/brass-bandits.jpg', 'https://example.org/brassbandits', NULL, 'u-brass', '{"stage":true,"sound":true,"electricity":true,"backstage":true}', '["planning","livre-or"]'),
('p-camionbleu', 'restauration', 'Le Camion Bleu', 'Le Camion Bleu', 'Burgers et frites', 'Burgers & Fries', 'Food truck de burgers maison, viande locale et option végétarienne.', 'Homemade burger food truck, local beef and vegetarian options.', 'img/stands/camion-bleu.jpg', 'https://example.org/camionbleu', 'l-resto-1', 'u-camionbleu', '{"water":true,"electricity":true,"minAreaM2":20,"gabarit":"camion","wasteNearby":true}', '["reservation-repas","comptage","contact"]'),
('p-crepes', 'restauration', 'Crêpes & Co', 'Crêpes & Co', 'Crêperie sucrée / salée', 'Sweet & Savory Crepes', 'Crêpes et galettes préparées à la minute.', 'Fresh sweet crepes and buckwheat galettes made to order.', 'img/stands/crepes-co.jpg', 'https://example.org/crepesco', 'l-resto-2', 'u-crepes', '{"water":true,"electricity":true,"minAreaM2":15,"gabarit":"stand fixe","wasteNearby":true}', '["reservation-repas","comptage"]'),
('p-merch', 'marchand', 'Java Merch Officiel', 'Official Java Merch', 'Produits dérivés', 'Merchandise', 'T-shirts, affiches et goodies officiels du festival.', 'Official festival t-shirts, limited posters and accessories.', 'img/stands/java-merch.jpg', 'https://example.org/javamerch', 'l-merch-1', 'u-merch', '{"tables":true,"electricity":true,"minAreaM2":9,"nearStages":true}', '["boutique","comptage","contact"]'),
('p-atelier', 'marchand', 'Atelier Bois & Fil', 'Atelier Bois & Fil', 'Artisanat', 'Handmade Crafts', 'Bijoux en bois, tote bags brodés et objets faits main.', 'Handcrafted wooden jewelry, embroidered tote bags, and unique art.', 'img/stands/atelier-bois-fil.jpg', 'https://example.org/boisetfil', 'l-merch-2', 'u-atelier', '{"tables":true,"electricity":true,"minAreaM2":9,"nearStages":false}', '["comptage","contact"]'),
('p-radio', 'partenaire', 'Radio Miami FM', 'Radio Miami FM', 'Média partenaire', 'Media Partner', 'Radio locale partenaire : jeux, goodies et interviews en direct.', 'Local media partner: live interviews, games, and on-air giveaways.', 'img/stands/radio-miami.jpg', 'https://example.org/radiomiami', 'l-partenaire-1', 'u-radio', '{"visible":true,"electricity":true,"minAreaM2":16}', '["contact","comptage"]');

INSERT INTO Utilisateurs (id_utilisateur, nom_fr, nom_en, login, mot_de_passe_hash, email, role, id_prestataire) VALUES
('u-admin', 'admin', 'admin', 'admin', '$scrypt$demo$u-admin-hash', 'admin@lajavafestival.fr', 'admin', NULL),
('u-lucas', 'Lucas Frichet', 'Lucas Frichet', 'luluf', '$scrypt$demo$u-lucas-hash', 'lucas.frichet@example.org', 'public', NULL),
('u-damien', 'Damien Lugbull', 'Damien Lugbull', 'dadal', '$scrypt$demo$u-damien-hash', 'damien.lugbull@example.org', 'public', NULL),
('u-client', 'Client 1', 'Client 1', 'client1', '$scrypt$demo$u-client-hash', 'client1@example.org', 'public', NULL),
('u-emma', 'Emma Moreau', 'Emma Moreau', 'emma', '$scrypt$demo$u-emma-hash', 'emma.moreau@example.org', 'public', NULL),
('u-saucegod', 'Saucegod', 'Saucegod', 'saucegod', '$scrypt$demo$u-saucegod-hash', 'booking@csaucegod.fr', 'prestataire', 'p-saucegod'),
('u-ezymna', 'DJ Ezymna', 'DJ Ezymna', 'Ezymna', '$scrypt$demo$u-ezymna-hash', 'contact@ezymna.fr', 'prestataire', 'p-ezymna'),
('u-maya', 'Maya Lune', 'Maya Lune', 'mayalune', '$scrypt$demo$u-maya-hash', 'maya@mayalune.fr', 'prestataire', 'p-maya'),
('u-brass', 'Brass Bandits', 'Brass Bandits', 'brassbandits', '$scrypt$demo$u-brass-hash', 'hello@brassbandits.fr', 'prestataire', 'p-brass'),
('u-camionbleu', 'Le Camion Bleu', 'Le Camion Bleu', 'camionbleu', '$scrypt$demo$u-camionbleu-hash', 'commande@camionbleu.fr', 'prestataire', 'p-camionbleu'),
('u-crepes', 'Crêpes & Co', 'Crêpes & Co', 'crepesco', '$scrypt$demo$u-crepes-hash', 'contact@crepesco.fr', 'prestataire', 'p-crepes'),
('u-merch', 'Java Merch Officiel', 'Official Java Merch', 'javamerch', '$scrypt$demo$u-merch-hash', 'boutique@lajavafestival.fr', 'prestataire', 'p-merch'),
('u-atelier', 'Atelier Bois & Fil', 'Atelier Bois & Fil', 'atelier', '$scrypt$demo$u-atelier-hash', 'atelier@boisetfil.fr', 'prestataire', 'p-atelier'),
('u-radio', 'Radio Miami FM', 'Radio Miami FM', 'radioMiami', '$scrypt$demo$u-radio-hash', 'partenariats@radiomiami.fr', 'prestataire', 'p-radio');

INSERT INTO MessagesContact (id_message, id_prestataire, nom_expediteur, email_expediteur, sujet, message, date_envoi, lu) VALUES
('c-1', 'p-radio', 'Alice Martin', 'alice.martin@example.org', 'Jeux concours', 'Bonjour, y aura-t-il un jeu concours pour gagner des places l''an prochain ?', '2027-06-15 11:45:00', FALSE),
('c-2', 'p-camionbleu', 'Bob Durand', 'bob.durand@example.org', 'Allergies', 'Vos frites sont-elles cuites dans une huile sans arachide ?', '2027-06-18 17:10:00', TRUE),
('c-3', 'p-merch', 'Chloé Petit', 'chloe.petit@example.org', 'Tailles', 'Les t-shirts taillent-ils grand ?', '2027-06-19 20:05:00', FALSE);

INSERT INTO Plats (id_plat, id_prestataire, nom_fr, nom_en, description_fr, description_en, prix, vegetarien, allergenes_json) VALUES
('m-burger', 'p-camionbleu', 'Burger classique', 'Classic Burger', 'Boeuf local, cheddar, salade, sauce maison, frites.', 'Local beef, cheddar, salad, house sauce, fries.', 11.00, FALSE, '["gluten","lait"]'),
('m-burger-veggie', 'p-camionbleu', 'Burger végétarien', 'Veggie Burger', 'Galette de pois chiches, légumes grillés, frites.', 'Chickpea patty, grilled vegetables, fries.', 10.00, TRUE, '["gluten"]'),
('m-frites', 'p-camionbleu', 'Portion de frites', 'French Fries', 'Frites fraîches, sauce au choix.', 'Fresh fries, choice of sauce.', 4.00, TRUE, '[]'),
('m-galette', 'p-crepes', 'Galette complète', 'Traditional Buckwheat Galette', 'Jambon, fromage, oeuf.', 'Ham, cheese, egg.', 8.00, FALSE, '["gluten","oeuf","lait"]'),
('m-crepe-sucre', 'p-crepes', 'Crêpe sucre-citron', 'Sugar & Lemon Crepe', 'Crêpe fine, sucre et citron.', 'Thin crepe, sugar and fresh lemon.', 4.00, TRUE, '["gluten","oeuf","lait"]'),
('m-crepe-choco', 'p-crepes', 'Crêpe chocolat-banane', 'Chocolate & Banana Crepe', 'Crêpe, chocolat fondu et banane.', 'Sweet crepe with melted chocolate and banana slices.', 5.50, TRUE, '["gluten","oeuf","lait"]');

INSERT INTO CreneauxRepas (id_creneau, id_prestataire, debut, fin, places_total, places_restantes) VALUES
('ms-1', 'p-camionbleu', '2027-07-10 19:00:00', '2027-07-10 19:30:00', 40, 37),
('ms-2', 'p-camionbleu', '2027-07-10 19:30:00', '2027-07-10 20:00:00', 40, 40),
('ms-3', 'p-camionbleu', '2027-07-11 19:00:00', '2027-07-11 19:30:00', 40, 40),
('ms-4', 'p-crepes', '2027-07-10 18:00:00', '2027-07-10 18:30:00', 30, 28),
('ms-5', 'p-crepes', '2027-07-11 17:00:00', '2027-07-11 17:30:00', 30, 30);

INSERT INTO ReservationsRepas (id_reservation, id_utilisateur, id_creneau, articles_json, total, statut, date_reservation) VALUES
('mr-1', 'u-lucas', 'ms-1', '[{"mealId":"m-burger","quantity":2},{"mealId":"m-frites","quantity":1}]', 26.00, 'confirmee', '2027-06-20 12:30:00'),
('mr-2', 'u-damien', 'ms-1', '[{"mealId":"m-burger-veggie","quantity":1}]', 10.00, 'confirmee', '2027-06-21 08:15:00'),
('mr-3', 'u-client', 'ms-4', '[{"mealId":"m-galette","quantity":1},{"mealId":"m-crepe-choco","quantity":1}]', 13.50, 'confirmee', '2027-06-22 19:40:00');

INSERT INTO LivreOr (id_livre_or, id_artiste, pseudo, message, date_publication) VALUES
('gb-1', 'p-saucegod', 'RockFan25', 'Hâte de vous revoir sur scène, votre dernier concert était incroyable !', '2027-05-02 19:12:00'),
('gb-2', 'p-saucegod', 'Lucas', 'Jouez Tempête en ouverture s''il vous plaît !', '2027-05-04 08:40:00'),
('gb-3', 'p-ezymna', 'Bob', 'Le set de l''an dernier était dingue, vivement vendredi soir.', '2027-05-06 23:01:00'),
('gb-4', 'p-maya', 'Chloé', 'Votre voix est magnifique, on a hâte de vous écouter en live.', '2027-05-08 16:25:00'),
('gb-5', 'p-brass', 'FunkyFred', 'Des cuivres, du groove et du soleil : le combo parfait !', '2027-05-09 12:00:00');

INSERT INTO CommandesMerch (id_commande, id_utilisateur, articles_json, total, statut, date_commande) VALUES
('mo-1', 'u-lucas', '[{"itemId":"mi-tshirt-noir","size":"M","color":"noir","quantity":1,"unitPrice":25},{"itemId":"mi-affiche","size":null,"color":null,"quantity":2,"unitPrice":12}]', 49.00, 'precommandee', '2027-05-10 21:03:00'),
('mo-2', 'u-damien', '[{"itemId":"mi-gourde","size":null,"color":"argent","quantity":1,"unitPrice":15},{"itemId":"mi-totebag","size":null,"color":"noir","quantity":1,"unitPrice":9}]', 24.00, 'precommandee', '2027-05-12 14:30:00'),
('mo-3', 'u-client', '[{"itemId":"mi-tshirt-blanc","size":"S","color":"blanc","quantity":2,"unitPrice":25}]', 50.00, 'precommandee', '2027-05-15 18:55:00'),
('mo-4', 'u-client', '[{"itemId":"mi-totebag","size":null,"color":"écru","quantity":3,"unitPrice":9}]', 27.00, 'precommandee', '2027-05-18 11:20:00');

INSERT INTO Performances (id_performance, id_artiste, id_emplacement, debut, fin) VALUES
('perf-1', 'p-maya', 'l-scene-decouverte', '2027-07-09 17:00:00', '2027-07-09 18:00:00'),
('perf-2', 'p-saucegod', 'l-scene-principale', '2027-07-09 20:00:00', '2027-07-09 21:30:00'),
('perf-3', 'p-ezymna', 'l-scene-secondaire', '2027-07-09 22:30:00', '2027-07-10 00:00:00'),
('perf-4', 'p-brass', 'l-scene-principale', '2027-07-10 18:00:00', '2027-07-10 19:15:00'),
('perf-5', 'p-maya', 'l-scene-secondaire', '2027-07-10 20:00:00', '2027-07-10 21:00:00'),
('perf-6', 'p-ezymna', 'l-scene-principale', '2027-07-10 22:00:00', '2027-07-10 23:30:00'),
('perf-7', 'p-saucegod', 'l-scene-secondaire', '2027-07-11 16:00:00', '2027-07-11 17:00:00'),
('perf-8', 'p-brass', 'l-scene-principale', '2027-07-11 20:30:00', '2027-07-11 22:00:00');
