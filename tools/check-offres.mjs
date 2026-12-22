// Vie d'une offre et d'un compte : offre à venir, en cours, dernier jour, terminée ; aperçu des recettes ; suppression définitive.
// Prérequis et usage : comme check:securite.
import path from "node:path";
import { chromium } from "playwright";
import { launchOptions } from "./browser.mjs";
import { demarrer, actions, appeler, root } from "./espace-serveur.mjs";

const errors = [], shots = path.join(root, "tools", "shots");
const check = (cond, m) => { if (cond) console.log("ok :", m); else { errors.push(m); console.log("ERREUR :", m); } };
const { BASE, db, session, arreter } = await demarrer({ base: "garrym_offres", port: 3193 });
const un = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const b = await chromium.launch(launchOptions()), act = n => actions().find(a => a.nom === n).id;
const jour = n => new Date(Date.parse(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })) + n * 864e5).toISOString().slice(0, 10);
const fr = n => new Date(jour(n)).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
try {
  const manon = (await un("update profiles set totp_enabled = true where role = 'admin' returning id")).id, cAdm = await session(manon, true);
  const p = await un("select id, first_name, last_name, email from profiles where role = 'patient' limit 1"), c = await session(p.id);
  const ctx = async cookie => { const x = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await x.addCookies([{ name: "gm_session", value: cookie, url: BASE }]); return x.newPage(); };
  const pt = await ctx(c), ad = await ctx(cAdm);
  const texte = async (pg, url) => { await pg.goto(BASE + url); return (await pg.locator("main").innerText()).replace(/\s+/g, " "); };
  const offre = async (plan, debut, fin) => { await db.query("delete from subscriptions where patient_id = $1", [p.id]); await db.query("insert into subscriptions (patient_id, plan_code, start_date, end_date) values ($1,$2,$3,$4)", [p.id, plan, jour(debut), fin == null ? null : jour(fin)]); };

  // ---------- Offre en cours, dernier jour, terminée ----------
  await offre("f1", -90, 0);
  let t = await texte(pt, "/espace");
  check(t.includes("Votre offre : Offre Nutrition") && !t.includes("terminée"), "dernier jour : l'offre est encore ouverte");
  await offre("f1", -90, -1);
  t = await texte(pt, "/espace"); await pt.screenshot({ path: path.join(shots, "offre-terminee-accueil.png"), fullPage: true });
  check(t.includes(`Votre offre est terminée depuis le ${fr(-1)}`) && !t.includes("Votre offre : "), "offre terminée : l'accueil le dit, avec la date");
  t = await texte(pt, "/espace/recettes");
  check(await pt.locator("a.rcard").count() === 3 && t.includes("autres recettes"), "offre terminée : contenus fermés, 3 recettes en aperçu");
  t = await texte(pt, "/espace/offres"); await pt.screenshot({ path: path.join(shots, "offre-terminee-offres.png"), fullPage: true });
  const carte = pt.locator("article").filter({ has: pt.locator("h2", { hasText: /^Offre Nutrition$/ }) });
  check((await carte.innerText()).includes("Terminée depuis le") && await carte.locator("button").count() === 1, "offre terminée : bouton « Je suis intéressée » sur son ancienne offre");
  await carte.locator("button").click(); await carte.locator("text=Demande envoyée").waitFor();
  t = await texte(ad, "/admin");
  check(t.includes("est terminée depuis le") && t.includes("est intéressée par Offre Nutrition"), "Manon voit la fin de l'offre et la demande dans « À traiter »");
  check(/terminée depuis le/.test(await texte(pt, "/espace/profil")), "offre terminée : le profil le dit aussi");
  await offre("decouverte", -30, 0);
  check((await texte(pt, "/espace")).includes("dernier jour d'accès aujourd'hui"), "mois offert : « dernier jour », plus jamais « encore 0 jour »");
  await offre("decouverte", -29, 1);
  check((await texte(pt, "/espace")).includes("encore 1 jour d'accès"), "mois offert : la veille, « encore 1 jour »");
  await offre("decouverte", -40, -10);
  t = await texte(pt, "/espace"); check(!t.includes("Mois offert après votre bilan") && t.includes("terminée depuis"), "mois offert terminé : le bandeau disparaît");

  // ---------- Offre enregistrée pour plus tard : l'ancienne reste ouverte jusque-là ----------
  await offre("f1", -10, 60);
  const ch = (plan, debut) => appeler(BASE, `/admin/patientes/${p.id}`, act("changePlan"), { cookie: cAdm, champs: { id: p.id, plan, start_date: jour(debut), end_date: "" } });
  check((await ch("f2", 20)).texte.includes("Offre enregistrée"), "Manon prépare une offre All in dans 20 jours");
  check((await texte(pt, "/espace")).includes("Votre offre : Offre Nutrition"), "offre à venir : l'actuelle reste ouverte d'ici là");
  t = await texte(ad, `/admin/patientes/${p.id}`); check(t.includes(`Prévue : Offre All in à partir du ${fr(20)}`), "la fiche de Manon indique « Prévue »");
  await ch("f3", 0);
  check((await texte(pt, "/espace")).includes("Votre offre : Recettes + sport"), "changement le jour même : immédiat");
  await offre("f1", 5, 90);
  t = await texte(pt, "/espace"); check(t.includes(`Offre Nutrition, à partir du ${fr(5)}`), "première offre à venir : date de début affichée");

  // ---------- Aperçu : les recettes montrées sont celles qu'on peut ouvrir et garder, même publiées le même jour ----------
  await offre("suivi", -5, null);
  await db.query("update recipes set publish_at = '2026-10-14'");
  await pt.goto(BASE + "/espace/recettes");
  const liens = await pt.locator("a.rcard").evaluateAll(a => a.map(x => x.getAttribute("href")));
  for (const l of liens) { await pt.goto(BASE + l); await pt.click("button[aria-label='Ajouter aux favoris']"); await pt.locator("button[aria-label='Retirer des favoris']").waitFor({ timeout: 6000 }); }
  check(liens.length === 3 && (await un("select count(*)::int n from favorites where patient_id = $1", [p.id])).n === 3, "aperçu : les 3 recettes visibles acceptent toutes l'étoile");
  const fermee = (await un("select id from recipes where status = 'published' and slug <> all($1) limit 1", [liens.map(l => l.split("/").pop())])).id;
  await appeler(BASE, "/espace/recettes", act("toggleFavorite"), { cookie: c, champs: { recipe: fermee }, etat: false });
  check((await un("select count(*)::int n from favorites where patient_id = $1", [p.id])).n === 3, "aperçu : une recette fermée reste fermée, même par requête directe");

  // ---------- Suppression définitive ----------
  await db.query("update profiles set terms_version = 'v1', terms_accepted_at = now() - interval '100 days' where id = $1", [p.id]);
  const nom = `${p.first_name} ${p.last_name}`, autres = (await un("select count(*)::int n from profiles")).n;
  await ad.goto(`${BASE}/admin/patientes/${p.id}`); await ad.click("summary:has-text('Supprimer définitivement')");
  await ad.fill("#confirm_name", "Quelqu'un d'autre"); await ad.click("button:has-text('Supprimer définitivement')"); await ad.locator("text=Rien n'est supprimé").waitFor();
  check((await un("select count(*)::int n from profiles where id = $1", [p.id])).n === 1, "suppression : un mauvais nom ne supprime rien");
  await ad.locator("section", { hasText: "Compte" }).last().screenshot({ path: path.join(shots, "suppression-compte.png") });
  await ad.fill("#confirm_name", nom.toLowerCase()); await ad.click("button:has-text('Supprimer définitivement')"); await ad.waitForURL(/supprimee=1/);
  const tables = (await db.query("select c.table_name t, c.column_name k from information_schema.columns c join information_schema.tables x using (table_schema, table_name) where c.table_schema = 'public' and x.table_type = 'BASE TABLE' and c.column_name in ('patient_id', 'user_id')")).rows;
  let reste = 0; for (const { t: tb, k } of tables) reste += (await un(`select count(*)::int n from ${tb} where ${k} = $1`, [p.id])).n;
  const preuve = await un("select * from consent_proofs");
  check(tables.length >= 6 && !reste && (await un("select count(*)::int n from profiles")).n === autres - 1, `suppression : plus aucune ligne à son nom (${tables.length} tables contrôlées), les autres comptes intacts`);
  check(preuve?.terms_version === "v1" && !JSON.stringify(preuve).includes(p.email) && !JSON.stringify(preuve).includes(p.last_name), "suppression : preuve d'acceptation gardée, sans nom ni email");
  await pt.goto(BASE + "/espace"); check(pt.url().endsWith("/connexion"), "suppression : la patiente est déconnectée");
  check((await appeler(BASE, "/admin/patientes", act("deletePatient"), { cookie: cAdm, champs: { id: manon, confirm_name: "Manon Garrione" } })).texte.includes("inconnue"), "suppression : le compte de Manon ne peut pas être supprimé ainsi");
} catch (e) { errors.push(e.stack || String(e)); console.log("ERREUR :", e.stack || e); }
finally { await b.close(); await arreter(); }
console.log(errors.length ? `${errors.length} ERREUR(S)` : "NO ERRORS");
process.exit(errors.length ? 1 : 0);
