# Site de la JavaFest
Projet de groupe universitaire (SAÉ S3/S4) en Vue.js 3, Node.js/Express et MariaDB.

## Présentation de la manifestation (hypothèse S3)
- **Nom** : La Java Festival (`Java'Fest`)
- **Type** : Festival de musique en plein air sur 4 jours (3 scènes, stands restauration, boutique merch officielle, partenaires)
- **Dates & lieu (édition 2027)** : du 8 au 11 juillet 2027 — Site de la Java, 33128 Miami

## Comptes de démonstration (Front S3 autonome)

En mode S3, le frontend fonctionne de façon autonome avec la source de données locale `frontend/src/datasource/data.js` et la persistance navigateur (`localStorage`).

### Festivaliers (`public`)
| Nom | Login | Mot de passe | Billets / Commandes de démo |
|---|---|---|---|
| Lucas Frichet | `luluf` | `lucas1234` | `JF-2027-0001` (Pass 3 jours), `JF-2027-0004` (Pass 4 jours × 2) |
| Damien Lugbull | `dadal` | `damien12345` | `JF-2027-0002` (Pass 2 jours), `JF-2027-0005` (Pass 1 jour) |
| Client 1 | `client1` | `client1` | `JF-2027-0003` (Pass 1 jour × 2), `JF-2027-0006` (Pass 3 jours) |
| Emma Moreau | `emma` | `emma1234` | Aucun billet (permet de tester l'état vide de *Mon billet*) |

### Organisateur (`admin`)
| Nom | Login | Mot de passe | Rôle |
|---|---|---|---|
| Admin | `admin` | `admin` | `admin` (Organisateur) |

### Prestataires (`prestataire`)
| Nom | Login | Mot de passe | Prestataire lié |
|---|---|---|---|
| Saucegod | `saucegod` | `saucegod1234` | `p-saucegod` |
| DJ Ezymna | `Ezymna` | `Ezymna1234` | `p-ezymna` |
| Maya Lune | `mayalune` | `maya1234` | `p-maya` |
| Brass Bandits | `brassbandits` | `brass1234` | `p-brass` |
| Le Camion Bleu | `camionbleu` | `bleu1234` | `p-camionbleu` |
| Crêpes & Co | `crepesco` | `crepes1234` | `p-crepes` |
| Java Merch Officiel | `javamerch` | `merch1234` | `p-merch` |
| Atelier Bois & Fil | `atelier` | `atelier1234` | `p-atelier` |
| Radio Miami FM | `radioMiami` | `radio1234` | `p-radio` |

## Lancer le projet
Tout s'exécute depuis la racine du projet.

### Frontend (autonome S3 — sans API)
```bash
cd frontend
npm install
npm run dev      # Serveur de développement Vite
npm run build    # Build de production
```

### Base de données (MariaDB)
```bash
cd backend
mariadb -u VOTRE_NOM_D_UTILISATEUR_MARIADB --host=L_HOTE_DE_VOTRE_BASE_DE_DONNEES -p
```
```mariadb
use BASE_DE_DONNEES_DU_PROJET;
source init.sql;
```

### Backend (API REST)
```bash
cd backend
npm install
npm run start
```

## Membres du groupe
- Laura BORNERT
- Lucas FRICHET
- Noa LEENKNEGT
- Damien LUGBULL
- Kevin PADAYODI

## Dates
Octobre 2026 - en cours
