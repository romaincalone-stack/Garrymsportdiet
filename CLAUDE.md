# CLAUDE.md : instructions permanentes

## Le concept

Plateforme de **Manon Garrione**, diététicienne-nutritionniste et coach sportive (cabinet à La Garde, visio ; Hyères retiré le 2026-10-27). Marque : **GM Sport et Nutrition**, lue sur le logo de Manon (`site/img/logo.png`, nom à confirmer ; Instagram `@garrymsportdiet`). Clientèle : femmes pressées, souvent mamans, en péri-ménopause ou ménopause, orientées santé : l'interface doit rester très simple.

Trois briques :
1. **Site public** : présentation, formules, thématiques, journal, cabinets. Objectif unique : faire réserver un bilan sur Doctolib.
2. **Espace patiente** : contenu débloqué selon l'offre (brief de réunion du 2026-10-30) : `suivi` consultation à l'unité 50 €, `decouverte` mois offert après le bilan (70 €), `f1` offre Nutrition 60 €/mois, `f2` offre All in 90 €/mois (engagement 3 mois pour `f1` et `f2`, payable en une fois ou chaque mois), `f3` Recettes + sport après le suivi, 20 €/mois sans engagement ou 90 € pour 6 mois, sans séances en direct (affichée sur le site et dans l'espace patiente). L'offre qui débloque un contenu est la moins chère, payante, qui garde tout ce que la patiente a déjà (`minPlan()`). Méthode présentée sur le site : « la méthode Garry M ».
3. **Back-office** : Manon crée les comptes, attribue les formules, publie recettes, vidéos, articles, programmes et séances.

Outil public « Mon assiette » (`site/assiette.html`) : suivi des repas en photo, sans compte, journal sur l'appareil.

Doctolib reste l'unique outil de prise de rendez-vous. La plateforme ne prend aucun rendez-vous et ne s'y connecte pas.

Documents de référence : `STANDARDS.md` (seuils à respecter et façon de les vérifier), `APP_SPEC.md` (produit), `BRAND_BRIEF.md` (identité), `DATA_DICTIONARY.md` (données), `INTEGRATIONS.md` (services), `FEATURE_BACKLOG.md` (avancement), `JOURNAL_ERREURS.md` (incidents), `legal/` (textes juridiques et `AUDIT.md`).

Questions juridiques : confier à l'agent `juriste` (`.claude/agents/juriste.md`), qui écrit dans `legal/` sans toucher au code ; tout nouveau texte visible ou nouvelle fonctionnalité passe par lui avant la mise en ligne. Les textes de l'espace sont recopiés dans `espace/content/legal/` par `npm run sync:legal` (dans `espace/`) ; ne pas les modifier à la main.

## Règles impératives

1. **Une livraison n'est terminée que lorsque la documentation concernée est à jour.** Toute modification de fonctionnalité met à jour `APP_SPEC.md` et `FEATURE_BACKLOG.md` ; toute modification de données, `DATA_DICTIONARY.md` ; tout service ajouté, `INTEGRATIONS.md` ; tout incident, `JOURNAL_ERREURS.md`.
2. **Données de santé : option B demandée par Manon le 2026-10-26, limitée au prototype.** Seuls le semainier partagé (repas notés, semainier proposé, réponses de Manon) et la rubrique Évolution (poids facultatif, ressentis, suivi du cycle facultatif) en contiennent. Aucune mise en ligne de ces rubriques sans hébergeur certifié HDS, AIPD et consentement explicite : décision et contrats de Manon, pas de Claude. Toujours exclus : bilan, note médicale, messagerie intégrée (le contact passe par WhatsApp). Un programme porte un nom d'objectif (« Énergie »), jamais un nom de pathologie.
3. **Pas d'inscription libre.** Seule Manon crée les comptes (invitation par email).
4. **Aucune allégation thérapeutique.** « Adapté à », « en complément de votre suivi médical » ; jamais « soigne », « guérit », « brûle-graisse ».
5. **Aucun faux contenu présenté comme réel** : pas d'avis client inventé, pas de diplôme inventé. Les emplacements à remplir restent visibles `[entre crochets]`.
6. **Secrets** : jamais de valeur de clé dans le dépôt, les docs ou les messages. Noms de variables seulement (`INTEGRATIONS.md`). `.env*` est ignoré par git.
7. **Design** : utiliser uniquement les tokens de `BRAND_BRIEF.md` (couleurs, polices, rayons). Pas de nouvelle couleur, police ou ombre sans mise à jour du brief. Respecter la liste « À ne jamais faire » du brief.
8. **Accessibilité** : contraste AA, cibles tactiles ≥ 44 px, focus visible, `prefers-reduced-motion` respecté, chaque champ a un `id` et un `label`.
9. **Langue** : interface et docs en français ; vouvoiement côté patiente ; écriture simple, phrases courtes.
10. **Compatibilité avec la profession de diététicienne (priorité absolue, demande de Romain du 2026-11-24).** Toute fonctionnalité, tout texte et toute étape de mise en ligne doivent rester dans le cadre de l'exercice de la diététique (Code de la santé publique, art. L.4371-1 et suivants) et du coaching sportif (Code du sport, L.212-1) : conseil nutritionnel et éducation diététique, jamais de diagnostic ni de prescription ; prise en charge d'une pathologie seulement en complément du suivi médical ; secret professionnel ; titre et numéro d'enregistrement affichés ; prudence avec les troubles du comportement alimentaire. Liste de contrôle : `APP_SPEC.md` §8, « Profession ». En cas de doute, le signaler à Romain et le faire valider par un juriste ou l'AFDN, ne pas trancher seul.
11. **Vérifier avant de livrer** : `npm run check` doit afficher `NO ERRORS` et une largeur mobile de 390 px. Pour toute modification de `espace/` : `cd espace && npm run typecheck && npm test && npx next build`, puis `check:espace`, `check:securite`, `check:offres`, `check:pannes`, `check:csp` et `check:textes` doivent afficher `NO ERRORS` (lançables en même temps : chacun a sa base et son port).

## Architecture

### Actuelle (prototype, site vitrine et étape 1 de l'espace)
- `site/index.html` : **site public v4** (accueil seul), direction v6 « GM Sport et Nutrition » (`BRAND_BRIEF.md`) : dominante blanche (v6.1) : `--blanc` #FFFFFF, `--vert`/`--nuit` #18694B (vert du logo), `--ink` #0F3A2A (vert foncé), `--brume` et `--tilleul` (verts clairs) ; polices Poppins et Bellefair ; logo `img/logo.png` dans le héros et la capsule, `img/logoclair.png` sur fond vert. Surcharges dans le bloc « Surcharges v6.1 » en fin de feuille. Plus d'écran de chargement (retiré le 2026-10-27) : `body.ready` est posé au démarrage, puis `heroIntro()`. Accueil à trois boutons (`.ctas`), sections `#manifeste` (méthode Garry M), `#prestations`, `#programmes` (Votre besoin), `#formules` (parcours en trois étapes rendu par `renderPlans()` depuis l'objet `PLANS` : 01 bilan `.obilan` en tilleul, 02 Nutrition et All in `.oduo`, 03 à la carte `.orow`), `#lexique` (`details.lx`) ; test « Tester mon alimentation » : les 10 questions de Manon (`QUIZ`, la 4e à choix multiples ; résultat par `QPRIO`, `QPAST`, `QFIRST`, `QOFFER`, bouton de fin selon Q10, `DOCTOLIB_APPEL`), fenêtre `#quiz` ouverte par `[data-quiz]`, rien n'est envoyé. Un seul fichier ; bibliothèques hébergées sur le site depuis le 2026-12-07 (`site/vendor/` : GSAP 3.12.5 + ScrollTrigger, Lenis 1.1.13, copiées depuis npm ; `site/fonts/` : Poppins et Bellefair en woff2, `fonts.css`) : aucun appel à Google Fonts ni à un CDN. Promesses retirées tant que les étapes 2 et 3 ne sont pas ouvertes (semainier relu, évolution, vidéos, séances collectives ; dates `[à confirmer]`). Photos provisoires dans `site/img/` (crédits : `site/img/CREDITS.md`). Blocs du script : photos et lien Doctolib (`IMG`, `DOCTOLIB`), défilement doux, héros à deux photos en arches (`.hwrap`, `.hl`, `.arch.a1` « Sur le terrain », `.arch.a2` « Dans l'assiette » ; fruits 3D et three.js retirés le 2026-11-18), entrée (`heroIntro` : photos dévoilées dans leurs arches, titre ligne par ligne), animations au défilement, lignes topographiques (`drawTopo`, carrés marchants sur un bruit de Perlin), révélation au pointeur, formules (`PLANS`, `renderPlans`), curseur et aperçu du journal.
- `site/assiette.html` : **Mon assiette** (2026-11-22), suivi des repas ouvert à toutes : photo (`analyse()` → `POST api/analyse`, puis `search()` dans la table Ciqual `window.CIQUAL` de `site/data/ciqual-2020.js`), code-barres (`lookup()`, Open Food Facts), recherche, journal du jour (`render()`, `tot()`), fenêtres `openSheet()`, `sheetQty(item, { onDone })` ; journal dans `localStorage` (`gm-assiette-v1`). Hors ligne ou en `file://`, l'analyse photo passe en démonstration (`DEMO`) ; en ligne, la photo n'est proposée que si `<meta name="gm-photo" content="on">` (`PHOTO_ON`, « off » jusqu'à l'étape 5) et aucune réponse d'erreur ne bascule plus sur la démonstration. Fonction serveur `functions/api/analyse.js` (Cloudflare Pages Functions, SDK `@anthropic-ai/sdk`, `claude-opus-5-5`, sortie structurée `SCHEMA`, `fallbacks: "default"`). Le modèle ne donne que les aliments et les grammes : les calories viennent toujours de la table ou de l'étiquette.
- `prototype/index.html` : prototype cliquable à trois vues, en un seul fichier (HTML, CSS, JS vanilla), palette v6 (anciens noms de tokens v3, nouvelles valeurs). La vue « Site public » affiche `site/index.html` dans un cadre (`siteFrame()`, `SITE_URL`) ; le bouton « Mon espace » du site envoie `postMessage({ garrym: "login" })` et le prototype ouvre sa page de connexion. Espace patiente, back-office et page de connexion (`loginPage()`) dessinés ici, habillés comme le site par la couche « Harmonisation » en fin de feuille (fond `--topo` peint par `paintTopo()`) et animés par `animateView()` à chaque rendu (rideau, titres par mots, entrées, compteurs, curseur `.pcur`). L'**espace patiente** est une application mobile sombre à la TSE (`patient()`, `body.v-patient`, classes `.m*`) : onglets `MTABS` (Aujourd'hui `mHome`, Training `mTraining`, Nutrition `mNutrition`, Évolution `mEvolution`), sous-pages par `S.ptSub` (`mRecettes`, `mVideos`, `mSemainier`, `mProposer`, `mSeances`, `mProfil`), données `MEALLOG` (repas notés), `PROPOSALS` (semainiers proposés), `PROGRESS` (mesures), `SHOW_WEIGHT` ; images par `ASSET(nom)` (`window.ASSETS` dans le fichier autonome, sinon `../site/img/`). v7-v8 (fusionnée le 2026-10-30) : sous-onglets `SUBTABS`/`subTabs()`, planner `dayPlan()`/`monthCal()`/`PLANNED`, programme `mProgramme()`/`PROG_DONE`, playlists `mPlaylists()`/`PLAYLISTS`, sélection sport `quizModal()`/`QUIZ`/`PREFS`, filtres `recipeFilterModal()`, factures `adFactures()`/`INVOICES`/`BILLING`/`PRESTA`. Pages « Mes offres » (`mOffres()`, `OFFERS`, demandes `OFFER_REQ` affichées dans « À traiter ») et « Lexique » (`mLexique()`, `LEX`) ; bandeau « Mois offert » ; semainier libre sans modèle (`planLabel()`). Suivi du cycle dans Évolution (`mCycle()`, `cycleModal()`, `cycleCal()`, `cycleStats()`, données `CYCLE`/`CYCLE_ON`, fonctionnalité `cycle`) ; consignes sous les vidéos (`ex` de `VIDEOS`, `exTable()`). Back-office : « Suivi des repas » (`adSuivi()`, `suiviModal()` avec l'onglet « Cycle », `reviewModal()`) ; « Évolutions » (`adEvolutions()` puis `adEvoDetail()` selon `S.evoId`, action `evo` ; corps partagés avec le suivi : `evoAdmin()`, `cycleAdmin()`) ; sur téléphone (≤ 860 px), barre d'onglets en bas (`adTabbar()` : Accueil, Patientes, Suivi, Évolutions, Plus), panneau « Plus » (`adMoreSheet()`) et tableaux affichés en cartes (`labelTables()` recopie les en-têtes dans `data-label`). Thèmes fixes, indépendants du mode sombre de l'appareil. Le code de l'ancien site v3 subsiste mais n'est plus affiché. Données fictives en mémoire, rien n'est enregistré.
- Le bandeau « Prototype » bascule entre les trois vues et la formule de la patiente démo. Sa ligne « Affichage » choisit **Téléphone** (390 px) ou **Ordinateur** (1 280 px) pour chaque vue (`S.device`). Si la largeur réelle de l'écran ne correspond pas (`framed()`), le prototype se recharge lui-même dans un cadre `#devframe` : `loadDev()` écrit un `srcdoc` avec la feuille de style, le script (`SELF_SRC`) et `window.EMBED` (vue, page, formule) ; l'instance intégrée n'a pas de bandeau, reprend `SITE_HTML`/`ASSETS` du parent et lui renvoie sa page (`postMessage({ garrym: "state" })`) pour que le bandeau suive. Fond de l'espace patiente et du back-office : lignes topographiques (choix du 2026-10-30) ; `ambient()` pose `body.has-amb` et crée la couche fixe `#amb` (`.a1` lignes en parallaxe, `.a2` lueur), styles dans le bloc « Fond Topographie » en fin de feuille ; `paintTopo()` fournit `--topo` et `--topo-ink`. Sur ordinateur, l'espace patiente a une barre latérale et un accueil en deux colonnes (`.mcols`, bloc « Espace patiente sur ordinateur » en fin de feuille).
- `prototype/archive/` : versions précédentes, pour comparaison.
- `espace/` : **espace patiente et back-office réels, étape 1** (2026-11-24, `espace/README.md`). Next.js 16 (App Router ; lire `node_modules/next/dist/docs/` avant d'écrire du code Next, l'API diffère des versions connues) + TypeScript + PostgreSQL (`pg`), sans service d'authentification externe. Migrations `db/migrations/*.sql` (`npm run db:migrate`), données de base `scripts/seed.mjs` (`--demo` : contenu fictif lu dans le prototype). Couche serveur `lib/` : `crypto` (scrypt, TOTP, AES-256-GCM), `session` (cookie `gm_session`, empreinte en base), `auth` (`requirePatient`, `requireAdmin` avec double authentification obligatoire, `audit`), `data` (`patientAccess(id).can(clé)`, `unlock` = `minPlan`), `recipes`, `email` (`outbox` ou Brevo). Pages `app/espace/*` (thème sombre de l'application), `app/admin/*` (thème clair), connexion et mots de passe à la racine de `app/`. Chaque page et chaque action serveur vérifie la session elle-même. Aucune donnée de santé : les rubriques de l'étape 2 n'y existent pas encore. Sert aussi le site vitrine à l'adresse racine (copie de `site/` dans `public/` par `scripts/sync-site.mjs`, réécriture `/` → `/index.html`). Hébergement retenu le 2026-12-07 : Scalingo (HDS), déploiement automatique de la branche `production` publiée par `tools/publier-production.sh` (`Procfile`, migrations en `postdeploy`).

Organisation du script dans `index.html` :
| Bloc | Rôle |
| --- | --- |
| `DONNÉES FICTIVES` | `PLANS`, `FEATURES`, `ACCESS` (matrice formule × fonctionnalité), `RECIPES`, `VIDEOS`, `NUTRI_TEMPLATES`, `SPORT_TEMPLATES`, `ARTICLES`, `DOCUMENTS`, `PATIENTS`, `SESSIONS` |
| `ÉTAT` | objet `S` : vue, page courante, filtres, favoris, liste de courses |
| `FORMES DÉCOUPÉES` | `SH.*` : illustrations au trait (olivier, algue, citron, galet, étoile, feuille, baies, vague) ; `art()` et `artBox()` composent les visuels des recettes en attendant les photos |
| `SITE PUBLIC` / `ESPACE PATIENTE` / `BACK-OFFICE` | une fonction par écran, qui renvoie du HTML. Site : `siteNav()`, `siteHome()` et ses blocs (`themesSlider()`, `weekSection()`, `pricing()`), `footer()`. `ph(label, ton, illustration)` dessine un emplacement photo à remplacer par une vraie image |
| `ACTIONS` | `A` (clics `data-act`), `CHANGE` (`data-change`), `INPUT` (`data-input`), `FORMS` (`data-form`) |

L'accès à une fonctionnalité passe toujours par `can(featureKey)`, qui lit `ACCESS`. Ne jamais tester une formule en dur (`plan === "f3"`).

### Cible (hébergement validé le 2026-12-07 ; mise en ligne par étapes : `APP_SPEC.md` §9)
- **Site vitrine et « Mon assiette »** (étape 0) : fichiers de `site/`, servis par la même application Next.js chez Scalingo (copie dans `espace/public/` à la construction). Cloudflare Pages n'est plus prévu que pour la fonction photo `functions/api/analyse.js` (étape 5, en attente). Polices et bibliothèques hébergées sur le site, aucun appel à Google Fonts ni à un CDN en production.
- **Espace patiente et back-office** (étapes 1 à 4) : une seule application **Next.js (App Router) + TypeScript + PostgreSQL**, sur une **plateforme gérée certifiée HDS pour les 6 activités** (comparatif du 2026-11-24, `references/hebergement-hds-2026-11-24.md` : Scalingo 34,40 à 48,80 € HT/mois, HDS compris, confirmé par écrit le 2026-11-25 ; Clever Cloud (~216 € HT/mois avec l'abonnement HDS), Scaleway, OVHcloud et Azure écartés ; alternative moins chère : logiciel pour diététiciens déjà hébergé HDS (Nutriclo, NutriNovia, ~29 €/mois), § 8 du comparatif). L'hébergeur administre serveurs et base : le développeur ne déploie que le code et n'exerce pas l'activité 5 (infogérance), qui exigerait une certification. Comptes compris, car la liste des patientes d'une diététicienne est probablement une donnée de santé.
- **Écartés pour l'espace patiente** : Supabase et Vercel (non certifiés HDS à notre connaissance, à revérifier) ; Supabase installé soi-même sur un serveur HDS aussi (il ferait exercer l'activité 5).
- **Authentification** dans l'application : invitation par email (rien que Manon ne crée), double authentification obligatoire pour Manon, accès aux données de santé tracés.
- **Emails** : Brevo (français), sans aucune donnée de santé dans le texte. **Vidéos** : YouTube non répertorié au départ, Bunny Stream (Europe) si besoin. **Paiement** (étape 4) : Stripe ou GoCardless. **Application mobile** : web app installable (PWA), sans boutiques d'applications.
- La matrice `ACCESS` est la table `plan_features` ; `can()` est côté serveur : `patientAccess(id).can(clé)` (`espace/lib/access.ts`, `data.ts`). Pas de fonction SQL `has_feature()`.

## Commandes utiles

```bash
# Ouvrir le prototype
open prototype/index.html            # macOS ; sinon double-clic sur le fichier

# Vérifier le prototype (parcours automatisé, erreurs JS, débordement mobile)
npm install                          # une fois (installe Playwright)
npm run check                        # trois vues (site dans le cadre, connexion, patiente, admin), puis aperçus Téléphone sur PC et Ordinateur sur téléphone (captures 7-*, 8-*) ; attendu : "mobile scrollWidth 390" puis "NO ERRORS"
npm run check:site                   # site v4 : photos du héros, chevauchement accroche/titre, erreurs JS, 390 px, captures tools/shots/site-*.png ; attendu "NO ERRORS"

npm run check:espace                 # espace réel (étape 1) : base locale remise à zéro, parcours Manon + patiente, 390 px, captures tools/shots/espace-*.png ; prérequis : PostgreSQL, espace/.env.local, build (espace/README.md) ; attendu "NO ERRORS"
npm run check:securite               # droits d'accès de chaque action et page, essais de connexion limités
npm run check:offres                 # offre à venir, en cours, terminée ; aperçu des recettes ; suppression d'un compte
npm run check:pannes                 # email ou base en panne, page inconnue, valeurs invalides ; captures tools/shots/panne-*.png
npm run check:csp                    # chaque page sous sa règle CSP, script injecté refusé, mise en cache
npm run check:textes                 # textes et prix affichés identiques à tools/reference-textes.json ; « -- --accepter » après un changement voulu
node tools/pret-a-publier.mjs        # ce qui reste provisoire avant la mise en ligne (crochets, articles factices)
node tools/photos-avif.mjs           # après tout changement de photo : refait les versions AVIF du site
tools/publier-production.sh          # met à jour la branche production (déployée par Scalingo) : application seule + site vitrine + textes juridiques ; --sans-push pour vérifier sans envoyer
npm run check:assiette               # Mon assiette : test de la fonction d'analyse (client simulé, sans clé) puis parcours complet de la page ; attendu deux fois "NO ERRORS"
node tools/eval-assiette/score.mjs <dossier> pred-*.json   # banc d'essai de l'analyse photo sur repas pesés (voir tools/eval-assiette/README.md)

# Fichier HTML unique et autonome (trois vues + site intégré, photos en data URI)
npm run build:standalone             # produit dist/garrym-prototype.html (ignoré par git), à envoyer tel quel
npm run check:standalone             # même parcours que npm run check, sur ce fichier

# Brief fonctionnel en PDF (source : references/brief-fonctionnalites.html, à mettre à jour avec APP_SPEC.md)
npm run build:brief                  # produit dist/Brief-fonctionnel-Garrym.pdf
npm run build:tarification           # produit references/Tarification-GM-Sport-et-Nutrition.pdf depuis references/tarification.html (mise en ligne + coût mensuel, sources) ; revérifier les prix avant chaque envoi

# Publier l'aperçu en ligne (page privée claude.ai, lisible sur téléphone)
node tools/build-artifact.mjs        # produit dist/prototype-garrym.html (ignoré par git)
# puis republier ce fichier avec l'outil Artifact sur la même URL, en joignant le site (option files) :
# "site/index.html" → site/index.html, "site/img/xxx.jpg" → site/img/xxx.jpg, et site/fonts/* et site/vendor/* aux mêmes chemins
# https://claude.ai/artifact/TFtcKDNYB3zCkUfyoQKbPz
# Ce lien est désormais le lien partagé (« toute personne disposant du lien ») ; l'ancien lien GaowBpyDd9xSvNujvoimSo a été supprimé le 2026-10-30.
npm run build:standalone && node tools/build-artifact.mjs standalone
# produit dist/garrym-trois-espaces.html (trois espaces, site et photos intégrés, aucun fichier joint), à envoyer en fichier si besoin
```

Après chaque livraison visuelle : republier l'aperçu et envoyer des captures (`tools/shots/`), Romain consulte depuis l'application mobile.

## Pièges connus

- **Délégation de clic** : l'overlay des modales porte `data-act="overlay"`. Il est traité à part et ne doit jamais appeler `preventDefault`, sinon cases à cocher et boutons d'envoi ne marchent plus dans les modales (voir journal, incident 2).
- **Injection d'attributs par `replace`** : ne jamais faire `html.replace("<div", '<div style="…"')` sur un élément qui a déjà un `style` (le second attribut est ignoré). Passer un paramètre (`artBox(seed, meal, extra)`).
- **Cascade CSS** : les media queries qui surchargent une règle vont dans le bloc « Surcharges responsives » en fin de feuille, jamais avant la règle de base (incidents 4 et 13).
- **État initial `S`** : ne référencer que des constantes déjà déclarées (incident 14).
- **Références visuelles** : reprendre la structure de page, pas seulement la palette (incident 12).
- **View Transitions** : une capture d'écran prise moins de 400 ms après un changement de page montre l'animation en cours, pas la page. Attendre avant de capturer.
- **Animations au défilement** (`animation-timeline: view()`) : l'état de départ reste lisible (opacité ≥ 0,5). Ne jamais partir d'une opacité nulle.
- **Doctolib** : aucune API publique. Le domaine n'est pas joignable depuis certains environnements cloud ; demander une capture plutôt que deviner.
- **Direction artistique d'après un site** : toujours le voir rendu et mesurer les styles calculés ; ne jamais déduire une palette de codes hex seuls (journal, incident 10).
- **Sites de référence (Awwwards…)** : souvent bloqués par le réseau de l'environnement cloud. Ne rien inventer de leur direction artistique ; passer par la recherche web, des captures, ou l'ajout du domaine aux domaines autorisés.
- **Renommage** : après un renommage de classe ou de token, `grep -rn "ancien_nom" .`, tests compris.
- **GitHub depuis une session cloud** : vérifier `gh auth status` avant toute création de dépôt.
- **GSAP et transformations** : ne jamais animer avec GSAP (`x`, `y`, `scale`) un élément déjà positionné par `transform` (barre centrée en `translateX(-50%)`) ; passer par une classe CSS ou animer un enfant (incident 22).
- **WebGL en test** : Chromium lancé à la main en headless n'a pas de WebGL. Lancer Playwright avec `--use-angle=swiftshader --enable-unsafe-swiftshader` ; en root, un Chromium manuel exige `--no-sandbox` (incidents 17, 19).
- **Réseau depuis Node** : `fetch` ignore le proxy de la session ; lancer avec `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt` (incident 20).
- **Photos libres** : Unsplash et Pexels bloquent les robots ; passer par l'API Wikimedia Commons, lire la licence, créditer dans `site/img/CREDITS.md` (incident 21).
- **`pkill -f`** : jamais avec un motif présent dans sa propre commande, il tue le shell (incident 18).
- **Analyse de sites de référence** : REA (`npx -y rea-agents@6.7.0 inspect-web-page <cdp> <target>`) pour la preuve, captures Playwright pour le rendu. Ne reprendre que les techniques et compositions, jamais le code, les images, les modèles 3D ni les polices payantes.
- **Simulation** : toute physique suit le temps réel en sous-pas et protège les divisions par l'intervalle de temps (incidents 23, 24). Le navigateur de test rend la 3D à moins d'une image par seconde : attendre longtemps avant de capturer.
- **Site dans le cadre du prototype** : chemins relatifs à `site/` ; à la publication, joindre `site/index.html` et `site/img/*` au prototype (voir Commandes).
- **`String.replace` avec une chaîne de remplacement** : `$$`, `$&`, `$1` y sont des motifs. Pour injecter du code ou du HTML, passer une fonction (`s.replace(x, () => code)`) (incident 26).
- **Masques de texte** : un titre animé derrière `overflow:hidden` coupe les accents des capitales ; garder une marge haute (incident 28).
- **Mode sombre de l'appareil** : capturer aussi avec `colorScheme: "dark"` ; le prototype et le site ont des fonds fixes (incident 27).
- **Classes du prototype** : le CSS de l'ancien site v3 est toujours dans la feuille ; `grep` un nom de classe avant de le réutiliser (`.circles`, `.fan` ont cassé l'application, incident 29). `.mcard` impose `display:block` : mettre la mise en ligne flex en style local.
- **Image dans une barre flexible** : `flex:none`, sinon elle s'écrase (incident 30).
- **Chemins dans un `srcdoc`** : `location.pathname` y vaut `srcdoc` ; calculer les chemins relatifs avec `new URL(document.baseURI).pathname` (incident 31).
- **`order` et grille** : un bloc à `order` en ligne garde cet ordre dans une grille ; le forcer dans la media query (`order:-1!important`) (incident 32).
- **Survol** : toute règle `:hover` va dans `@media (hover:hover) and (pointer:fine)` ; appui par la propriété `scale` (pas `transform`, qui écraserait les rotations) ; champs en 16 px ; animations de navigation sous 300 ms (`QUICK` dans `animateView()`). Règles : `references/audit-design-2026-10-30.md`.
- **Héros du site** : il doit tenir en entier, boutons compris, sur un portable de 1 366 × 657 (règles `max-height:780px`) ; jamais de bloc en position absolue qui puisse chevaucher le titre.
- **Section figée au défilement** (`pin` de ScrollTrigger) : elle doit tenir dans la hauteur de l'écran, y compris un portable de 1 366 × 657 ; mesurer, ne pas supposer 1 080 px de haut (incident 34).
- **Chromium des tests** : si le Chromium attendu par la version de Playwright du projet manque (session cloud), `tools/browser.mjs` (`launchOptions()`) prend `/opt/pw-browsers/chromium` (incident 37).
- **Interrupteurs** : l'`input` transparent doit passer au-dessus de la pastille dessinée (`z-index`), sinon un appui ne fait rien (incident 37).
- **Précision de « Mon assiette »** : ne jamais annoncer de chiffre sans le banc d'essai `tools/eval-assiette/` ; toute modification de `search()` se revérifie avec `score.mjs` sur les prédictions enregistrées (incident 38).
- **YouTube depuis la session cloud** : pages, sous-titres et miroirs bloqués (« Sign in to confirm you're not a bot ») ; demander la transcription ou des captures à Romain, ou passer par son ordinateur.
- **Tests de cases à cocher** : l'`input` transparent couvre son `span` ; cliquer l'`input`, pas le texte.
- **Bandeau du prototype sur téléphone** : replié par défaut (`.pbtoggle`, `S.pbOpen`) ; dans les tests à 390 px, l'ouvrir avant de cliquer une vue.
- **Aperçus en ligne modifiés hors dépôt** : si la publication est refusée parce qu'une autre session a publié, lire la version en ligne, la fusionner à trois versions (`git merge-file`) avec le dépôt, puis republier (incident 33).
- **Formulaires de l'espace** : React 19 vide un formulaire après une action serveur passée à `action` ; tout formulaire qui peut afficher une erreur passe par `StateForm` (`espace/components/state-form.tsx`). Jamais de `<form>` dans un `<p>` (incident 39).
- **Cadre défilant** (`.scroll`) : `position:relative`, sinon les libellés `.sr` en position absolue débordent de la page (incident 40).
- **Double authentification dans les tests** : un code ne sert qu'une fois par période de 30 s ; les tests calculent la période et attendent la suivante plutôt que de supposer (`tools/check-espace.mjs`).
- **Règle CSP** (liste de ce qu'une page a le droit de charger) : celle du site est calculée à la construction dans `next.config.ts`, celle de l'espace vient de `proxy.ts`. Pas d'attribut `onclick=` ni de script d'un autre domaine ; un nouveau service appelé par le navigateur s'ajoute à `connect-src`. Vérifier avec `check:csp`.
- **Dimensions d'image** : ajouter `width` et `height` à un `<img>` dont le CSS ne fixe que la largeur l'étire ; mettre `height:auto` (incident 41).
- **Dates de l'espace** : `today()`, `daysUntil()`, `addMonths()` de `lib/format.ts` (calendrier de Paris), jamais `toISOString().slice(0, 10)` sur l'heure courante (incident 41).
- **Copyright des références** : le dépôt `justinhartman/ui-ux-design-library` contient des livres sous droits. Ne pas les copier ici ; lien seulement.
