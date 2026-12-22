# DATA_DICTIONARY : modèle de données

Version 2026-10-26 · Cible : PostgreSQL sur une plateforme gérée certifiée HDS pour toute l'application patiente, comptes compris (décision proposée le 2026-11-24, voir `CLAUDE.md` et `INTEGRATIONS.md`) ; les mentions `auth.users` et Row Level Security ci-dessous désignent la table d'authentification de l'application et les politiques d'accès de PostgreSQL · Statut : les tables de l'étape 1 existent (`espace/db/migrations/`, 2026-11-24, ci-dessous « Étape 1 : tables créées ») ; les autres sont proposées.

Légende sensibilité RGPD : **P** = donnée personnelle ; **—** = non personnelle ; **Santé** = donnée de santé (RGPD, art. 9), introduite par l'option B le 2026-10-26 : hébergement HDS, consentement explicite, accès limité à la patiente et à Manon.
Conservation par défaut des données personnelles : durée de la relation + 3 ans après le dernier contact, puis suppression ou anonymisation (à valider par Manon et inscrire dans la politique de confidentialité).

## Étape 1 : tables créées (2026-11-24)

Source de vérité : `espace/db/migrations/001_etape1.sql` à `006_offres_par_dates.sql`. Écarts avec le modèle proposé plus bas :

- **Pas de `auth.users` ni de RLS** : l'authentification est dans l'application. `profiles` porte `password_hash` (scrypt), `totp_secret_enc` (secret de double authentification chiffré AES-256-GCM avec `APP_SECRET`), `totp_enabled`, `totp_last_step` (anti-rejeu), `failed_logins`, `locked_until` (depuis la migration 004 : échecs du code à 6 chiffres seulement ; les essais de mot de passe sont dans `rate_limits`). Le contrôle d'accès se fait côté serveur (`requirePatient`, `requireAdmin`, `patientAccess(id).can(clé)`) ; `has_feature()` n'existe pas en SQL.
- `profiles.terms_version`, `profiles.terms_accepted_at` : version des conditions d'utilisation acceptées à l'activation et date (preuve ; conservée 5 ans après la suppression du compte selon `legal/confidentialite-espace.md`).
- Suppressions automatiques (`espace/lib/retention.ts`, toutes les heures par `instrumentation.ts` et à l'ouverture du tableau de bord de Manon) : rendez-vous 30 jours après leur date, demandes d'offre et journal des actions après 1 an, sessions expirées, jetons expirés depuis 30 jours, essais de connexion après 24 heures, preuves d'acceptation après 5 ans. La suppression d'un compte en fin d'accompagnement reste manuelle : bouton « Supprimer définitivement » de la fiche (`deletePatient`).
- `sessions` : `token_hash` (SHA-256 du jeton du cookie, le jeton n'est jamais stocké), `user_id`, `second_factor_ok`, `expires_at`. P. Supprimée à l'expiration.
- `auth_tokens` : invitations (7 jours) et réinitialisations (1 heure), `token_hash`, `kind`, `used_at`. P. Usage unique.
- `rate_limits` (004) : essais récents de connexion, de code et de demande de lien. `key` (empreinte HMAC de l'adresse internet ou de l'email saisi, jamais en clair), compteur et début de période. P (empreinte). 24 heures.
- `consent_proofs` (005) : ce qui reste d'une patiente supprimée : `email_hash` (empreinte HMAC), `terms_version`, `accepted_at`, `deleted_at`. P (empreinte). 5 ans.
- `subscriptions` : l'offre d'une patiente se lit dans la vue `offers` (006), par ses dates au calendrier de Paris (`phase` : `en_cours`, `a_venir`, `terminee` ; `rang` = 1 : celle à afficher ; fin réelle la veille de l'offre suivante) ; la colonne `status` n'est plus lue ; les contenus se ferment le lendemain de `end_date`.
- `plans` : prix en centimes (`price_cents`), `billing_unit` (`consultation`, `mois`, `offert`), `commitment_months`, `upfront_price_cents`, `upfront_months`, `public`, `highlights` (points forts affichés dans « Mes offres »).
- `appointments` : une ligne par patiente (`starts_at`, `location` : `visio`, `la_garde`, `domicile`), **jamais le motif**.
- `offer_requests` : + `handled_by`.
- `recipes` : macros en colonnes (`kcal`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g`), `themes text[]`, `status` (`draft`, `published`), `publish_at` ; ingrédients et étapes dans `recipe_ingredients` et `recipe_steps`. Pas encore d'allergènes ni de régimes.
- `articles` : `body` en texte brut (affiché échappé), `visibility` (`public`, `members`).
- `documents` : fiches conseils communes (PDF en `bytea`, 5 Mo au plus) ; jamais de document propre à une patiente.
- `favorites`, `shopping_list_items` (portions 1 à 12), `settings` (`doctolib_url`, `whatsapp_url`, `practitioner` {name, title, registration}, `extra_offers`), `audit_log`, `email_outbox` (développement seulement).

## Comptes et formules

### `profiles` (1 ligne par utilisateur, liée à `auth.users`)
| Champ | Type | Oblig. | Exemple | RGPD | Conservation |
| --- | --- | --- | --- | --- | --- |
| id | uuid (PK, = auth.users.id) | oui | `5b1c…` | P | relation + 3 ans |
| role | enum `admin`, `patient` | oui | `patient` | — | idem |
| first_name | text | oui | Camille | P | idem |
| last_name | text | oui | Roux | P | idem |
| email | text unique | oui | camille@exemple.fr | P | idem |
| phone | text | non | 06 11 22 33 44 | P | idem |
| status | enum `active`, `suspendue`, `archivee` | oui | `active` | — | idem |
| created_by | uuid → profiles | oui | (Manon) | P | idem |
| created_at, last_seen_at | timestamptz | oui / non | 2026-09-01 | P | idem |

### `plans`
| Champ | Type | Oblig. | Exemple | RGPD |
| --- | --- | --- | --- | --- |
| code | text PK | oui | `suivi`, `decouverte`, `f1` (Nutrition), `f2` (All in), `f3` (Recettes + sport) | — |
| name | text | oui | Offre All in | — |
| price_cents | int | oui | 9000 (All in) ; Nutrition 6000, Recettes + sport 2000, mois offert 0, unité 5000 | — |
| billing_unit | enum `consultation`, `mois`, `offert` | oui | `mois` | — |
| commitment_months | smallint | non | 3 (Nutrition, All in) ; vide pour Recettes + sport sans engagement | — |
| upfront_price_cents | int | non | prix de l'engagement payé en une fois : 18000 (Nutrition, 3 mois), 27000 (All in, 3 mois), 9000 (Recettes + sport, 6 mois) | — |
| upfront_months | smallint | non | 3 ; 6 pour Recettes + sport | — |
| public | bool (affichée sur le site) | oui | true ; false pour `decouverte` (`f3` affichée depuis le 2026-11-04) | — |
| sort_order | int | oui | 4 | — |

### `features` et `plan_features` (matrice d'accès)
| Table.champ | Type | Oblig. | Exemple |
| --- | --- | --- | --- |
| features.key | text PK | oui | `recettes` |
| features.label | text | oui | Bibliothèque de recettes complète |
| plan_features.plan_code | text → plans | oui | `f2` |
| plan_features.feature_key | text → features | oui | `recettes` |
| plan_features.enabled | bool | oui | true |

Clés : `docs`, `rdv`, `articles`, `nutri`, `contact`, `visio`, `recettes`, `videos`, `sport`, `collectives`, `individuelle`, `journal` (repas notés et semainier proposé, F1 à F3), `evolution` (mesures et ressentis, toutes formules).

### `subscriptions` (historique des formules)
| Champ | Type | Oblig. | Exemple | RGPD | Conservation |
| --- | --- | --- | --- | --- | --- |
| id | uuid PK | oui | | — | |
| patient_id | uuid → profiles | oui | | P | relation + 3 ans |
| plan_code | text → plans | oui | `f3` | P | idem |
| start_date | date | oui | 2026-09-01 | P | idem |
| end_date | date | non (vide = Suivi) ; mois offert : start_date + 30 jours | 2026-11-30 | P | idem |
| commitment_end | date | non | fin de l'engagement (3 mois, ou 6 mois pour Recettes + sport payée d'avance) | P | idem |
| status | enum `active`, `terminee`, `suspendue` | oui | `active` | P | idem |
| created_by | uuid → profiles | oui | | P | idem |

Une seule souscription `active` par patiente (index unique partiel).

### `offer_requests` (« Je suis intéressée » dans « Mes offres »)
| Champ | Type | Oblig. | Exemple | RGPD | Conservation |
| --- | --- | --- | --- | --- | --- |
| id | uuid PK | oui | | — | 1 an |
| patient_id | uuid → profiles | oui | | P | idem |
| offer | text (`plans.code` ou `coaching`) | oui | `f2` | P | idem |
| created_at, handled_at | timestamptz | oui / non | | P | idem |

Le test « Tester mon alimentation » du site ne crée aucune donnée : calcul dans le navigateur, rien n'est stocké. Les montants facturés restent dans l'outil comptable (10 ans, Code de commerce), pas ici.

### `appointments` (prochaine consultation recopiée de Doctolib)
| Champ | Type | Oblig. | Exemple | RGPD | Conservation |
| --- | --- | --- | --- | --- | --- |
| id | uuid PK | oui | | — | |
| patient_id | uuid → profiles | oui | | P | supprimé 30 j après la date |
| starts_at | timestamptz | oui | 2026-11-05 18:30 | P | idem |
| location | enum `visio`, `hyeres`, `la_garde`, `domicile` | oui | `visio` | P | idem |

Aucun motif ni commentaire : le motif d'une consultation de diététique est une donnée de santé.

## Contenus

### `recipes`
| Champ | Type | Oblig. | Exemple |
| --- | --- | --- | --- |
| id | uuid PK | oui | |
| slug | text unique | oui | `bowl-saumon-quinoa` |
| title | text | oui | Bowl saumon, quinoa et avocat |
| meal_type | enum `petit_dejeuner`, `dejeuner`, `diner`, `collation`, `dessert` | oui | `dejeuner` |
| prep_min, cook_min | int | oui | 15, 15 |
| difficulty | enum `facile`, `moyen`, `avance` | oui | `facile` |
| base_portions | int ≥ 1 | oui | 2 |
| kcal, protein_g, carbs_g, fat_g, fiber_g | numeric | oui | 640, 40, 45, 32, 9 |
| tip | text | non | Variante : sardines… |
| video_url | text | non | lien Reel |
| cover_path | text (Storage) | non | `recipes/bowl.jpg` |
| status | enum `draft`, `scheduled`, `published` | oui | `published` |
| publish_at | timestamptz | oui | 2026-09-02 |

Tables liées : `recipe_ingredients` (recipe_id, position, quantity numeric nullable, unit text, name text) ; `recipe_steps` (recipe_id, position, text) ; `themes` (id, label) + `recipe_themes` ; `recipe_allergens` (recipe_id, allergen enum des 14 allergènes réglementaires) ; `recipe_diets` (recipe_id, diet enum `vegetarien`, `vegan`, `sans_gluten`, `sans_lactose`). Aucune donnée personnelle.

### `videos`
id · title · theme (enum `abdos_fessiers`, `renforcement`, `cardio`, `mobilite`, `etirements`) · duration_min int · level (enum `debutant`, `intermediaire`, `avance`) · equipment text[] · description · provider (`bunny`, `vimeo`) · provider_video_id · thumbnail_path · published_at · exercises jsonb (liste ordonnée `{name, sets, reps, rpe, rest}`, consignes affichées sous la vidéo ; prototype : `ex`). Aucune donnée personnelle.

### `articles`
id · slug · title · body_md · cover_path · visibility (enum `public`, `members`) · published_at. Aucune donnée personnelle.

### Programmes
| Table | Champs |
| --- | --- |
| `nutrition_templates` | id, name (objectif, jamais une pathologie), description, recommendations text[] |
| `nutrition_template_slots` | template_id, day (0-6), slot (enum `petit_dejeuner`, `dejeuner`, `collation`, `diner`), recipe_id nullable, free_text nullable (contrainte : exactement l'un des deux) |
| `sport_templates` | id, name, level, description |
| `sport_template_sessions` | id, template_id, weekday (0-6), title, position |
| `sport_session_videos` | session_id, video_id, position |
| `patient_programs` | patient_id (P), nutrition_template_id nullable, sport_template_id nullable, assigned_at |

### Documents
`documents` (id, title, file_path, mime, size_bytes, created_at) et `document_shares` (document_id, patient_id nullable : vide = toutes les patientes). Fiches conseils génériques uniquement.

## Activité des patientes

| Table | Champs | RGPD | Conservation |
| --- | --- | --- | --- |
| `group_sessions` | id, title, starts_at, duration_min, capacity (déf. 10), video_link, equipment | — | 1 an |
| `session_registrations` | session_id, patient_id, status (`registered`, `waitlist`, `cancelled`), position, created_at | P | 1 an |
| `favorites` | patient_id, item_type (`recipe`, `video`), item_id, created_at | P (faible) | durée du compte |
| `workout_completions` | patient_id, sport_session_id, video_id, week_start date, completed_at | P (faible) : aucune mesure physiologique | 12 mois glissants |
| `shopping_list_items` | patient_id, recipe_id, portions | P (faible) | durée du compte |
| `notification_preferences` | patient_id, reminders, news, weekly_digest (bool) | P | durée du compte |

Point de vigilance : des favoris concentrés sur un thème (« endométriose ») permettent une déduction. Ne jamais les exploiter pour du profilage ni les afficher à Manon nominativement.

## Suivi nutritionnel et évolution (option B, données de santé)

Tables ajoutées le 2026-10-26 à la demande de Manon. Elles ne peuvent exister en production que chez un hébergeur certifié HDS, après AIPD et consentement (`APP_SPEC.md` §8). Dans le prototype : `MEALLOG`, `PROPOSALS`, `PROGRESS`, `SHOW_WEIGHT`.

### `health_consents`
| Champ | Type | Oblig. | Exemple | RGPD | Conservation |
| --- | --- | --- | --- | --- | --- |
| patient_id | uuid → profiles | oui | | P | durée du compte + 5 ans (preuve) |
| scope | enum `journal`, `evolution`, `cycle` | oui | `journal` | P | idem |
| granted_at, withdrawn_at | timestamptz | oui / non | 2026-10-26 | P | idem |
| text_version | text | oui | `v1` | — | idem |

Retrait du consentement : les lignes des tables ci-dessous sont supprimées sous 30 jours (hypothèse à valider).

### `meal_logs` (un repas noté)
| Champ | Type | Oblig. | Exemple | RGPD | Conservation |
| --- | --- | --- | --- | --- | --- |
| id | uuid PK | oui | | — | relation + 3 ans (hypothèse) |
| patient_id | uuid → profiles | oui | | P | idem |
| day | date | oui | 2026-10-21 | P | idem |
| slot | smallint 0-3 (petit-déjeuner, déjeuner, collation, dîner) | oui | 1 | P | idem |
| status | enum `ok` (fait comme prévu), `autre` | oui | `autre` | Santé | idem |
| text | text (obligatoire si `autre`) | non | Salade de lentilles et une pomme | Santé | idem |
| qty | enum `moins`, `prevu`, `plus` | non | `prevu` | Santé | idem |
| note | text | non | Pas faim ce midi | Santé | idem |
| updated_at | timestamptz | oui | | P | idem |

Contrainte : unique (patient_id, day, slot).

### `meal_reviews` (réponse de Manon à un repas)
| Champ | Type | Oblig. | Exemple | RGPD |
| --- | --- | --- | --- | --- |
| meal_log_id | uuid → meal_logs (PK) | oui | | P |
| kind | enum `valide`, `conseil` | oui | `conseil` | Santé |
| text | text | non | Ajoutez une portion de légumes au dîner. | Santé |
| reviewed_at | timestamptz | oui | | P |

Une modification de `meal_logs` supprime la ligne `meal_reviews` liée (trigger) : le repas repasse « à relire ».

### `weekly_proposals` et `proposal_slots` (semainier proposé par la patiente)
| Table.champ | Type | Oblig. | Exemple | RGPD |
| --- | --- | --- | --- | --- |
| weekly_proposals.id | uuid PK | oui | | — |
| weekly_proposals.patient_id | uuid → profiles | oui | | P |
| weekly_proposals.week_start | date (lundi) | oui | 2026-10-26 | P |
| weekly_proposals.status | enum `brouillon`, `envoye`, `revu` | oui | `envoye` | P |
| weekly_proposals.comment | text (mot général de Manon) | non | Belle semaine équilibrée | Santé |
| weekly_proposals.sent_at, reviewed_at | timestamptz | non | | P |
| proposal_slots.proposal_id, day (0-6), slot (0-3) | PK composite | oui | | P |
| proposal_slots.text | text | non | Omelette, pain complet | Santé |
| proposal_slots.review_kind | enum `valide`, `conseil` | non | `valide` | Santé |
| proposal_slots.review_text | text | non | | Santé |

### `progress_entries` (mesures et ressentis)
| Champ | Type | Oblig. | Exemple | RGPD | Conservation |
| --- | --- | --- | --- | --- | --- |
| id | uuid PK | oui | | — | relation + 3 ans (hypothèse) |
| patient_id | uuid → profiles | oui | | P | idem |
| date | date | oui | 2026-10-20 | P | idem |
| weight_kg | numeric(5,1) | non | 68,4 | Santé | idem |
| energy, sleep | smallint 0-10 | non | 7 | Santé | idem |
| digestive_symptoms | text[] (ballonnements, douleurs au ventre, gaz, reflux, transit lent, transit rapide, nausées) | non | {Ballonnements} | Santé | idem |

Tours de taille et de hanches retirés le 2026-10-28 (retour de Manon).

### `cycle_days` (suivi du cycle, ajouté le 2026-11-04)
Facultatif : n'existe que si la patiente a activé le suivi (consentement `cycle`). Prototype : `CYCLE`, `CYCLE_ON`.
| Champ | Type | Oblig. | Exemple | RGPD | Conservation |
| --- | --- | --- | --- | --- | --- |
| patient_id | uuid → profiles | oui | | P | relation + 3 ans (hypothèse) ; supprimé sous 30 jours si le suivi est arrêté |
| date | date | oui | 2026-10-13 | Santé | idem |
| flow | enum `leger`, `moyen`, `abondant` | non | `abondant` | Santé | idem |
| ovulation_signs | bool | oui | false | Santé | idem |
| pms_symptoms | text[] (seins sensibles, ballonnements, fringales, irritabilité, humeur basse, fatigue, maux de tête, crampes, sommeil perturbé) | non | {Fringales} | Santé | idem |

Clé primaire (patient_id, date). Les débuts de cycle, durées et moyennes sont calculés, jamais stockés.

### `patient_settings`
| Champ | Type | Oblig. | Exemple | RGPD |
| --- | --- | --- | --- | --- |
| patient_id | uuid → profiles (PK) | oui | | P |
| show_weight | bool (réglé par Manon) | oui | true | Santé (le fait de masquer le poids est révélateur) |
| hide_weight_self | bool (réglé par la patiente) | oui | false | P |

## Planner, programmes, playlists, préférences (v7)

| Table | Champs | RGPD | Conservation |
| --- | --- | --- | --- |
| `planner_items` | patient_id, day date, kind (`recipe`, `video`, `playlist`), item_id, created_at | P (faible) | 12 mois glissants |
| `playlists` / `playlist_videos` | id, patient_id, name ; playlist_id, video_id, position | P (faible) | durée du compte |
| `program_progress` | patient_id, sport_template_id, week, session_index, done_at | P (faible) | 12 mois glissants |
| `sport_preferences` | patient_id, place, goals text[], level, frequency, duration, equipment text[] | P | durée du compte |

## Facturation (v7)

| Table | Champs | RGPD | Conservation |
| --- | --- | --- | --- |
| `invoices` | no text unique (AAAAMM + compteur continu), patient_id, date, kind (`facture`, `avoir`), ref (n° annulé par l'avoir), payment (`carte`, `especes`, `cheque`, `virement`), vat_mention, sent_to_patient bool | P | **10 ans** (Code de commerce) |
| `invoice_lines` | invoice_no, key, label, qty, unit_price, nature (`consult`, `nutri`, `mixte`, `sport`) | P | 10 ans |
| `billing_settings` | brand, owner, title, address, rpps, siren, email, phone, city, vat_regime, next_number | P (Manon) | durée de l'activité |
| `patient_addresses` | patient_id, address | P | 10 ans si facturée |

Une facture émise n'est jamais modifiée ni supprimée (RLS : insertion seulement) ; la patiente lit ses factures envoyées.

## Paramètres et traçabilité

- `settings` : key text PK, value jsonb (`doctolib_url`, `whatsapp_url`, `practitioner`, `extra_offers` ; plus tard `instagram_url`). Non personnel.
- `audit_log` : id, actor_id (P), action, entity, entity_id, at. Conservation 1 an.

## Mon assiette (2026-11-22, aucune donnée hébergée)

Le journal des repas reste **dans le navigateur de la personne** (`localStorage`, clé `gm-assiette-v1`) : rien n'est enregistré côté serveur, donc pas de table ni d'hébergement de données de santé. La photo transite par `functions/api/analyse.js` vers l'API Claude, puis n'est pas conservée par le site.

| Champ (objet `gm-assiette-v1`) | Type | Exemple | Remarque |
| --- | --- | --- | --- |
| kcal | bool | true | Afficher les calories |
| jours | objet date ISO → liste d'aliments | `{"2026-11-22": [...]}` | |
| aliment.repas | enum `petit`, `dejeuner`, `collation`, `diner` | `diner` | |
| aliment.nom, aliment.src, aliment.ref | text, enum `ciqual` / `off` / `ia`, code | « Riz blanc, cuit, non salé », `ciqual`, 9104 | `ref` : code Ciqual ou code-barres |
| aliment.v | {kcal, p, g, l, s, f, sel} pour 100 g | `{kcal:145, p:2.9, …}` | Copié de la source au moment de l'ajout |
| aliment.g | number (grammes) | 200 | |
| aliment.min, aliment.max, aliment.ok | number, number, bool | 130, 200, false | Fourchette de la photo ; `ok` = grammes confirmés ou corrigés |

**Table Ciqual** : `site/data/ciqual-2020.js` (`window.CIQUAL`), produit par `tools/build-ciqual.py` à partir du fichier Excel officiel « Table Ciqual 2020 ». Colonnes pour 100 g : code, nom, sous-groupe, kcal, protéines, glucides, lipides, sucres, fibres, sel, énergie calculée (1 quand la table ne donne pas l'énergie : calcul du règlement UE 1169/2011, 4 kcal/g protéines et glucides, 9 lipides, 2 fibres ; 794 aliments). « traces » et « < x » comptent pour 0. Le site de l'Anses était en maintenance le 2026-11-22 : le fichier vient d'une copie publiée sur GitHub (`OlivierFitter/ciqual_2025_complete`, « Table Ciqual 2020_xls.xls », structure et valeurs contrôlées sur des aliments courants) ; **le régénérer depuis ciqual.anses.fr dès que possible** et passer à la table la plus récente.

## Relations

```
auth.users 1─1 profiles 1─n subscriptions n─1 plans 1─n plan_features n─1 features
profiles 1─n appointments · profiles 1─1 patient_programs ─ nutrition_templates / sport_templates
recipes 1─n recipe_ingredients · recipe_steps · recipe_themes · recipe_allergens · recipe_diets
nutrition_templates 1─n nutrition_template_slots n─1 recipes
sport_templates 1─n sport_template_sessions 1─n sport_session_videos n─1 videos
group_sessions 1─n session_registrations n─1 profiles
profiles 1─n meal_logs 1─1 meal_reviews · profiles 1─n weekly_proposals 1─n proposal_slots
profiles 1─n progress_entries · profiles 1─1 patient_settings · profiles 1─n health_consents
```

## Règles RLS (Row Level Security)

Modèle proposé avant l'étape 1, **non retenu** : le contrôle se fait dans l'application (voir « Étape 1 : tables créées »). Le tableau reste utile comme liste des droits attendus.

Fonctions SQL `security definer` :
- `is_admin()` : vrai si `profiles.role = 'admin'` pour `auth.uid()`.
- `current_plan(uid)` : code de la souscription active.
- `has_feature(key)` : vrai si `plan_features.enabled` pour `current_plan(auth.uid())` et le compte est `active`.

| Table | Lecture | Écriture |
| --- | --- | --- |
| profiles | soi-même ; admin : tout | admin ; la patiente modifie seulement `phone` |
| plans, features, plan_features, settings | tout utilisateur connecté (plans et settings : public) | admin |
| subscriptions, appointments, patient_programs | soi-même ; admin : tout | admin |
| recipes (+ tables liées) | `status = 'published' and publish_at <= now()` et (`has_feature('recettes')` ou recette du programme de la patiente ou parmi les 3 d'aperçu) ; admin : tout | admin |
| videos | `has_feature('videos')` ; admin : tout | admin |
| articles | `public` : tout le monde ; `members` : `has_feature('articles')` ; admin : tout | admin |
| nutrition_templates / slots | modèle attribué à soi ; admin : tout | admin |
| sport_templates / sessions / videos | modèle attribué à soi et `has_feature('sport')` ; admin : tout | admin |
| documents | partagés avec soi ou avec toutes ; admin : tout | admin |
| group_sessions | `has_feature('collectives')` ; admin : tout | admin |
| session_registrations | ses lignes ; admin : tout | insertion de soi si `has_feature('collectives')` ; capacité et liste d'attente gérées par une fonction `register_to_session()` |
| favorites, workout_completions, shopping_list_items, notification_preferences | ses lignes | ses lignes |
| meal_logs | ses lignes si consentement `journal` actif et `has_feature('journal')` ; admin : tout | ses lignes (mêmes conditions) |
| meal_reviews | celles de ses repas ; admin : tout | admin |
| weekly_proposals, proposal_slots | ses lignes ; admin : celles au statut `envoye` ou `revu` (pas les brouillons) | patiente : tant que `brouillon` ; admin : champs de revue et passage à `revu` |
| progress_entries | ses lignes si consentement `evolution` actif ; `weight_kg` masqué par une vue si `show_weight = false` ; admin : tout | ses lignes |
| cycle_days | ses lignes si consentement `cycle` actif ; admin : tout (lecture tracée) | ses lignes |
| patient_settings | soi-même ; admin : tout | admin : `show_weight` ; patiente : `hide_weight_self` |
| health_consents | soi-même ; admin : tout | patiente (accord, retrait) |
| audit_log | admin | trigger seulement ; toute lecture par l'admin d'une table « Santé » y est tracée |

Toute nouvelle table : RLS activée dès la création, aucune politique `using (true)` en écriture.
