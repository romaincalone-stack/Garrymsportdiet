// Garde-fou de mise en ligne : cherche ce qui est encore provisoire dans le site et les textes juridiques.
// Appelé par tools/publier-production.sh, qui refuse d'envoyer la branche production tant qu'il reste une ligne.
// Usage : node tools/pret-a-publier.mjs [dossier du site=site] [dossier des textes=espace/content/legal]
import fs from "node:fs";
import path from "node:path";
const [site = "site", legal = "espace/content/legal"] = process.argv.slice(2), restes = [];
const lignes = f => fs.readFileSync(f, "utf8").split("\n");
const RULES = [
  [/\[(?:date )?à (?:confirmer|compléter|valider)[^\]]*\]|\[à[^\]]*\]/i, "information à compléter"],
  [/data-toast="(?:Article de démonstration|Page à rédiger)[^"]*"/, "lien ou article factice"],
  [/>[^<]*\bPrototype\b[^<]*</, "mention « Prototype »"],
  [/>[^<]*photos provisoires[^<]*</, "photos provisoires"]
];
for (const f of ["index.html", "assiette.html"]) {
  const src = lignes(path.join(site, f));
  // La photo de démonstration de « Mon assiette » ne s'affiche qu'hors ligne : elle n'est pas concernée.
  src.forEach((l, i) => { if (/^\s*(\/\/|\/\*|<!--)/.test(l)) return; for (const [re, quoi] of RULES) if (re.test(l)) restes.push([`${site}/${f}:${i + 1}`, quoi, l.match(re)[0].replace(/^>|<$/g, "")]); });
}
// Textes juridiques : tout passage entre crochets, sauf les liens [texte](adresse).
for (const f of fs.readdirSync(legal).filter(f => f.endsWith(".md"))) lignes(path.join(legal, f)).forEach((l, i) => { for (const m of l.matchAll(/\[[^\][]+\](?!\()/g)) restes.push([`${legal}/${f}:${i + 1}`, "texte juridique à compléter", m[0]]);
  // Décision du 2026-12-22 : les contenus se ferment le lendemain de la fin d'offre. Un texte qui promet autre chose bloque la publication.
  if (/reste (?:lisible|accessible) pendant/i.test(l)) restes.push([`${legal}/${f}:${i + 1}`, "contredit l'application (fin d'offre)", l.match(/.{0,30}reste (?:lisible|accessible) pendant.{0,30}/i)[0]]); });
if (!restes.length) { console.log("Contenu : rien de provisoire."); process.exit(0); }
console.log(`Contenu provisoire : ${restes.length} passage(s) à régler avant la mise en ligne.`);
for (const [ou, quoi, t] of restes) console.log(`  ${ou} · ${quoi} · ${t.trim().slice(0, 90)}`);
process.exit(1);
