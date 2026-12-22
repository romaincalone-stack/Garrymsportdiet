// Textes et prix affichés : compare ce que voient les visiteuses et les patientes à la référence validée (STANDARDS.md, Q1).
// Référence : tools/reference-textes.json. Si un changement est voulu : npm run check:textes -- --accepter, puis relire le diff git.
// Prérequis : PostgreSQL local, espace/.env.local et `cd espace && npm run build`. Attendu : « NO ERRORS ».
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { launchOptions } from "./browser.mjs";
import { demarrer, root } from "./espace-serveur.mjs";

const REF = path.join(root, "tools", "reference-textes.json");
const MOIS = "janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre", JOURS = "lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche";
// Les dates du jour, jetons et identifiants changent à chaque lancement : masqués.
const masque = s => s.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "‹id›").replace(/(invitation|reinitialisation)\/[\w-]{20,}/g, "$1/‹jeton›").replace(/http:\/\/localhost:\d+/g, "")
  .replace(/(?:sha256|[?&]dpl)[-=][\w+/=]+/g, "").replace(new RegExp(`(?:(?:${JOURS}) )?\\d{1,2}(?:er)? (?:${MOIS})(?: \\d{4})?(?: à \\d{2}:\\d{2})?`, "gi"), "‹date›").replace(/\d{4}-\d{2}-\d{2}/g, "‹date›").replace(/\s+/g, " ").trim();
/** Tout ce qui se lit ou s'entend sur une page : textes (même repliés), textes d'images, libellés, liens. */
const lire = page => page.evaluate(() => {
  const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 && /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|NEXT-ROUTE-ANNOUNCER)$/.test(n.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  out.push("titre : " + document.title);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) { if (n.data.trim()) out.push(n.data); continue; }
    for (const a of ["alt", "aria-label", "placeholder", "title", "data-toast", "data-count", "href"]) { const v = n.getAttribute(a); if (v) out.push(`${a} : ${v}`); }
  }
  return out;
});

const { BASE, db, session, arreter } = await demarrer({ base: "garrym_textes", port: 3197 });
const b = await chromium.launch(launchOptions()), vu = {}, soucis = [];
try {
  await db.query("update subscriptions set start_date = current_date - 5, end_date = case when plan_code = 'decouverte' then current_date + 20 end");
  const { rows: [pat] } = await db.query("select p.id from profiles p join subscriptions s on s.patient_id = p.id where s.plan_code = 'f1' order by p.email limit 1");
  const { rows: [unite] } = await db.query("select p.id from profiles p join subscriptions s on s.patient_id = p.id where p.id <> $1 order by p.email limit 1", [pat.id]);
  await db.query("update subscriptions set plan_code = 'suivi' where patient_id = $1", [unite.id]);
  const { rows: [adm] } = await db.query("update profiles set totp_enabled = true where role = 'admin' returning id");
  const cPat = await session(pat.id), cUnite = await session(unite.id), cAdm = await session(adm.id, true);
  const pages = [
    ["/", null], ["/assiette.html", null], ["/connexion", null], ["/mot-de-passe-oublie", null], ["/conditions", null], ["/confidentialite", null], ["/mentions-legales", null],
    ...["", "/recettes", "/recettes/porridge-pomme-et-cannelle", "/courses", "/ressources", "/offres", "/profil"].map(p => ["/espace" + p, cPat, "Nutrition"]),
    ...["", "/recettes", "/offres"].map(p => ["/espace" + p, cUnite, "consultation à l'unité"]),
    ...["", "/patientes", `/patientes/${pat.id}`, "/patientes/nouvelle", "/recettes", "/recettes/nouvelle", "/ressources", "/articles/nouveau", "/parametres", "/securite"].map(p => ["/admin" + p, cAdm, "Manon"])
  ];
  await Promise.all(pages.map(async ([url, cookie, qui]) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    if (cookie) await ctx.addCookies([{ name: "gm_session", value: cookie, url: BASE }]);
    const p = await ctx.newPage();
    await p.goto(BASE + url, { waitUntil: "load", timeout: 90000 });
    if (url === "/") {
      await p.waitForFunction(() => document.body.classList.contains("ready"), null, { timeout: 60000 }); await p.waitForTimeout(1500);
      // Prix et textes qui n'apparaissent qu'à la fin du test « Tester mon alimentation »
      const src = fs.readFileSync(path.join(root, "site/index.html"), "utf8"), bout = (de, a) => { const i = src.indexOf(de), j = src.indexOf(a, i); if (i < 0 || j < 0) throw new Error(`« ${de} » introuvable dans site/index.html`); return src.slice(i, j); };
      const noms = "PLANS, QUIZ, QPRIO, QPAST, QFIRST, QOFFER, DOCTOLIB, DOCTOLIB_APPEL";
      const valeurs = Function(`"use strict"; ${bout("const DOCTOLIB =", "\n")}\n${bout("const PLANS =", "const ARROW")}\n${bout("const QUIZ =", "const QARROW")}\nreturn { ${noms} };`)();
      const o = [], f = (v, k) => v && typeof v === "object" ? Object.entries(v).forEach(([k2, x]) => f(x, k ? `${k}.${k2}` : k2)) : o.push(`${k} : ${v}`);
      f(valeurs); vu["/ · questions, résultats et formules"] = o;
    }
    vu[masque(url) + (qui ? ` · ${qui}` : "")] = await lire(p);
    await ctx.close();
  }));
  const emails = fs.readFileSync(path.join(root, "espace/lib/email.ts"), "utf8");
  vu["emails"] = [...emails.matchAll(/(?:subject: "|body: `)([\s\S]*?)(?:"|`)[,\n]/g)].flatMap(m => m[1].split("\\n"));
  vu["offres en base"] = (await db.query("select code, name, price_cents, billing_unit, commitment_months, upfront_price_cents, upfront_months, highlights from plans order by sort_order")).rows.map(r => JSON.stringify(r));
  for (const k of Object.keys(vu)) vu[k] = vu[k].map(masque).filter(Boolean);
} catch (e) { soucis.push(e.stack || String(e)); }
finally { await b.close(); await arreter(); }

const trie = Object.fromEntries(Object.entries(vu).sort(([a], [c]) => (a < c ? -1 : 1)));
if (soucis.length) console.log("ERREUR :", soucis.join("\n"));
else if (process.argv.includes("--accepter")) { fs.writeFileSync(REF, JSON.stringify(trie, null, 1) + "\n"); console.log(`Référence enregistrée : ${Object.keys(trie).length} écrans, ${Object.values(trie).flat().length} textes. Relisez le diff git avant de la commiter.`); }
else {
  const ref = JSON.parse(fs.readFileSync(REF, "utf8"));
  for (const k of new Set([...Object.keys(ref), ...Object.keys(trie)])) {
    const compte = a => (a ?? []).reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map()), A = compte(ref[k]), B = compte(trie[k]);
    for (const [x, n] of A) if ((B.get(x) ?? 0) < n) soucis.push(`${k} : disparu « ${x.slice(0, 160)} »`);
    for (const [x, n] of B) if ((A.get(x) ?? 0) < n) soucis.push(`${k} : nouveau « ${x.slice(0, 160)} »`);
  }
  soucis.slice(0, 40).forEach(s => console.log("ERREUR :", s));
  if (!soucis.length) console.log(`ok : ${Object.keys(ref).length} écrans, ${Object.values(ref).flat().length} textes identiques à la référence`);
}
console.log(soucis.length ? `${soucis.length} ERREUR(S)` : "NO ERRORS");
process.exit(soucis.length ? 1 : 0);
