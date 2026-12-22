# STANDARDS : ce que le projet doit toujours respecter

Validés par Romain le 2026-12-22. Un chiffre qui se dégrade se corrige avant de livrer.

| # | Règle | Seuil | Comment le vérifier |
| --- | --- | --- | --- |
| Q1 | Les parcours automatiques passent ; aucun texte ni prix affiché ne change sans le vouloir | 0 erreur | `npm run check`, `check:site`, `check:assiette`, `check:espace`, `check:offres`, `check:pannes`, `check:textes` |
| Q2 | Une panne ou une page inconnue donne un message clair en français | partout | `npm run check:pannes` |
| Q3 | Accessibilité WCAG A et AA (contraste, clavier, lecteurs d'écran) | 0 défaut relevé par axe-core | axe-core sur 16 pages (hors dépôt, à relancer après un changement visuel) |
| Q4 | La documentation dit la même chose que le code | 0 contradiction | Relecture à chaque livraison (`CLAUDE.md`, règle 1) |
| S1 | Aucun mot de passe ni clé dans le dépôt | 0 | Relecture avant commit ; `.env*` ignoré par git |
| S2 | Chaque action vérifie côté serveur qui la demande | toutes les actions | `npm run check:securite` (une action ajoutée sans être classée fait échouer le test) |
| S3 | Aucune faille connue dans les dépendances | 0 | `npm audit` à la racine et dans `espace/` |
| S4 | Essais de connexion limités par compte et par adresse internet | 5 et 20 par quart d'heure | `npm run check:securite` |
| S5 | Règle CSP sur chaque page, sans rien bloquer d'utile (CSP : liste de ce qu'une page a le droit de charger) | toutes les pages | `npm run check:csp` |
| P1 | Site, téléphone en 4G lente : photo principale affichée (LCP) | 2 500 ms au plus | Lighthouse ou l'outil Performance de Chrome, réseau 1,6 Mb/s, processeur ralenti 4 fois |
| P2 | Poids de la page d'accueil du site | 400 Ko au plus | Même outil, onglet Réseau |
| P3 | Autres pages | 560 ms au plus sur téléphone, 140 ms sur ordinateur (wifi) | Même outil |
| P4 | Rien ne bouge pendant le chargement (CLS) | 0,02 au plus | Même outil |

**Textes et prix** : après un changement voulu, `npm run check:textes -- --accepter`, puis relire `git diff tools/reference-textes.json` avant de le valider.
**Polices** : la police de secours de l'espace a les mêmes largeurs que la vraie (`globals.css`), sinon le texte saute au chargement. Un changement de police oblige à refaire ces réglages.
**Photos** : après tout changement dans `site/img/`, `node tools/photos-avif.mjs`, sinon l'ancienne photo reste affichée.
