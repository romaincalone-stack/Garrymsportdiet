#!/usr/bin/env bash
# Publie la branche `production`, celle que Scalingo déploie automatiquement.
# Elle contient uniquement l'application (le dossier espace/ placé à la racine), avec le site vitrine copié dans public/
# et les textes juridiques à jour. Rien d'autre du dépôt (prototype, outils, références) ne part en ligne.
#
# Avant de lancer : tests au vert (CLAUDE.md, règle 11) et branche main poussée.
# Usage : tools/publier-production.sh            → construit, vérifie la construction, publie
#         tools/publier-production.sh --sans-push → construit et vérifie seulement (rien n'est envoyé)
# L'envoi est refusé s'il reste du contenu provisoire (tools/pret-a-publier.mjs) ou si la branche courante n'est pas main.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
PUSH=1; [ "${1:-}" = "--sans-push" ] && PUSH=0

if [ -n "$(git status --porcelain -- espace site legal)" ]; then
  echo "Des modifications ne sont pas commitées dans espace/, site/ ou legal/ : commitez-les d'abord." >&2; exit 1
fi
SRC=$(git rev-parse --short HEAD)
if [ "$PUSH" = 1 ] && [ "$(git branch --show-current)" != "main" ]; then
  echo "La publication part de la branche main (ici : $(git branch --show-current)). Rien n'est envoyé." >&2; exit 1
fi

# 1. Copies à jour : site vitrine et textes juridiques
node espace/scripts/sync-site.mjs
(cd espace && node scripts/sync-legal.mjs)
if [ -n "$(git status --porcelain -- espace/content)" ]; then
  echo "Les textes juridiques de legal/ ont changé : lancez « cd espace && npm run sync:legal », commitez, puis relancez." >&2; exit 1
fi

# Contenu provisoire (articles factices, crochets, « Prototype ») : l'envoi est refusé, la vérification seule continue.
if ! node tools/pret-a-publier.mjs; then
  if [ "$PUSH" = 1 ]; then echo "Publication refusée : rien n'est envoyé." >&2; exit 1; fi
  echo "(vérification seule : la construction est quand même testée)"
fi

# 2. Arbre de la branche production dans un dossier de travail séparé
DIR="$(git rev-parse --git-dir)/publication"
git worktree remove --force "$DIR" 2>/dev/null || rm -rf "$DIR"
git fetch -q origin production 2>/dev/null || true
if git rev-parse -q --verify origin/production >/dev/null; then
  git worktree add -q -B production "$DIR" origin/production
else
  git worktree add -q --detach "$DIR"
  git -C "$DIR" checkout -q --orphan production
fi
find "$DIR" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +

# 3. Contenu : fichiers suivis de espace/ + copies du site, à la racine de la branche
{ git ls-files -z espace; find espace/public/index.html espace/public/assiette.html espace/public/img espace/public/data espace/public/fonts espace/public/vendor -type f -print0; } \
  | tar --null -T - -cf - | tar -xf - -C "$DIR" --strip-components=1
printf 'node_modules/\n.next/\n.env\n.env.*\n!.env.example\n*.tsbuildinfo\n' > "$DIR/.gitignore"

# 4. Vérification : la branche doit se construire seule, sans le reste du dépôt
echo "Vérification de la construction de la branche production…"
(cd "$DIR" && npm ci --silent --no-audit --no-fund && NEXT_TELEMETRY_DISABLED=1 npx next build >/dev/null && rm -rf node_modules .next)
echo "Construction : OK"

# 5. Commit et envoi
git -C "$DIR" add -A
if git -C "$DIR" diff --cached --quiet; then
  echo "Rien de nouveau à publier."
else
  git -C "$DIR" commit -q -m "Publication depuis main ($SRC)"
  echo "Commit de publication créé."
fi
if [ "$PUSH" = 1 ]; then
  git -C "$DIR" push -q -u origin production
  echo "Branche production envoyée sur GitHub (Scalingo la déploie s'il y est relié)."
fi
git worktree remove --force "$DIR"
