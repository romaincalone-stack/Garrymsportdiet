// Pannes et cas limites (STANDARDS.md, Q2) : envoi d'email impossible, base indisponible, adresse inconnue, valeurs invalides.
// La patiente et Manon doivent toujours lire un message clair en français. Prérequis et usage : comme check:securite.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { launchOptions } from "./browser.mjs";
import { demarrer, actions, appeler, root } from "./espace-serveur.mjs";

const errors = [], shots = path.join(root, "tools", "shots"); fs.mkdirSync(shots, { recursive: true });
const check = (cond, m) => { if (cond) console.log("ok :", m); else { errors.push(m); console.log("ERREUR :", m); } };
const sha256 = s => crypto.createHash("sha256").update(s).digest("hex");
// EMAIL_DRIVER inconnu : chaque envoi échoue, sans rien contacter à l'extérieur.
const { BASE, db, session, arreter } = await demarrer({ base: "garrym_pannes", port: 3196, env: { EMAIL_DRIVER: "panne" } });
const un = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const b = await chromium.launch(launchOptions());
const act = n => actions().find(a => a.nom === n).id;
try {
  const manon = (await un("update profiles set totp_enabled = true where role = 'admin' returning id")).id;
  const pat = await un("select p.id, p.email, p.first_name, p.last_name from profiles p join subscriptions s on s.patient_id = p.id where s.plan_code = 'f1' limit 1");
  await db.query("update subscriptions set end_date = null where patient_id = $1", [pat.id]);
  const cAdm = await session(manon, true), cPat = await session(pat.id);
  const page = async (cookie, mobile = true) => { const c = await b.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 860 }, deviceScaleFactor: 2 }); if (cookie) await c.addCookies([{ name: "gm_session", value: cookie, url: BASE }]); return c.newPage(); };
  const lire = async p => (await p.locator("body").innerText()).replace(/\s+/g, " ");

  // ---------- Service d'envoi en panne ----------
  const a = await page(cAdm, false);
  await a.goto(BASE + "/admin/patientes/nouvelle");
  await a.fill("#first_name", "Julie"); await a.fill("#last_name", "Panne"); await a.fill("#email", "julie.panne@exemple.fr"); await a.selectOption("#plan", "f1");
  await a.click("text=Créer le compte"); await a.waitForURL(/\/admin\/patientes\/[0-9a-f-]{36}/);
  let t = await lire(a);
  check(t.includes("n'est pas parti") && t.includes("Renvoyer l'invitation") && t.includes("Julie Panne"), "email en panne : compte créé, message clair et bouton de renvoi");
  await a.screenshot({ path: path.join(shots, "panne-email.png") });
  await a.click("text=Renvoyer l'invitation"); await a.waitForURL(/email=0/);
  check((await lire(a)).includes("n'est pas parti"), "email en panne : le renvoi le dit aussi");
  await db.query("update profiles set password_hash = 'x' where id = $1", [pat.id]);
  const oubli = await appeler(BASE, "/mot-de-passe-oublie", act("forgotPassword"), { champs: { email: pat.email } });
  await new Promise(r => setTimeout(r, 500));
  check(oubli.texte.includes("Si un compte existe") && !(await db.query("select 1 from auth_tokens where user_id = $1 and kind = 'reinitialisation'", [pat.id])).rowCount, "mot de passe oublié en panne : même réponse, et un nouvel essai reste possible tout de suite");

  // ---------- Email corrigé : l'ancien lien et l'ancienne session ne marchent plus ----------
  const lien = crypto.randomBytes(24).toString("base64url"), c2 = await session(pat.id);
  await db.query("insert into auth_tokens (token_hash, user_id, kind, expires_at) values ($1,$2,'invitation', now() + interval '7 days')", [sha256(lien), pat.id]);
  const maj = email => appeler(BASE, `/admin/patientes/${pat.id}`, act("updatePatient"), { cookie: cAdm, champs: { id: pat.id, first_name: pat.first_name, last_name: pat.last_name, email, phone: "" } });
  await maj(pat.email);
  check((await un("select used_at from auth_tokens where token_hash = $1", [sha256(lien)])).used_at === null, "coordonnées sans changement d'email : le lien reste valable");
  await maj("nouvelle.adresse@exemple.fr");
  const ancien = await appeler(BASE, "/connexion", act("acceptInvitation"), { champs: { token: lien, password: "Une phrase facile 2026", confirm: "Une phrase facile 2026", consent: "on" } });
  check(ancien.texte.includes("plus valable") && (await fetch(BASE + "/espace", { redirect: "manual", headers: { cookie: `gm_session=${c2}` } })).headers.get("location")?.endsWith("/connexion"), "email changé : ancien lien et anciennes sessions annulés");

  // ---------- Adresses inconnues ou invalides ----------
  const cPat2 = await session(pat.id), p = await page(cPat2);
  for (const [url, attendu, nom] of [["/nimporte-quoi", "Page introuvable", "page-introuvable"], ["/espace/recettes/inconnue", "Page introuvable", "contenu-introuvable"]]) {
    const r = await p.goto(BASE + url); await p.locator("h1", { hasText: attendu }).waitFor({ timeout: 8000 }).catch(() => {}); t = await lire(p);
    check(r.status() === 404 && t.includes(attendu) && !/not be found|error/i.test(t), `${url} : « ${attendu} »`);
    await p.screenshot({ path: path.join(shots, `panne-${nom}.png`) });
  }
  const tirets = "-".repeat(36);
  const inv = await a.goto(BASE + `/admin/patientes/${tirets}`); await a.locator("h1", { hasText: "Page introuvable" }).waitFor({ timeout: 8000 }).catch(() => {});
  check(inv.status() === 404 && (await lire(a)).includes("Page introuvable"), "identifiant invalide : page introuvable");
  check((await fetch(`${BASE}/espace/fiches/${tirets}`, { headers: { cookie: `gm_session=${cPat2}` } })).status === 404, "fiche invalide : introuvable");
  const slug = (await un("select slug from recipes where status = 'published' limit 1")).slug;
  await p.goto(`${BASE}/espace/recettes/${slug}?portions=2.5`); await p.click("text=Ajouter à la liste de courses"); await p.locator("text=Dans la liste de courses").waitFor({ timeout: 5000 });
  check(true, "nombre de portions à virgule : arrondi, sans erreur");
  const d = await appeler(BASE, `/admin/patientes/${pat.id}`, act("changePlan"), { cookie: cAdm, champs: { id: pat.id, plan: "f1", start_date: "2026-02-31", end_date: "" } });
  check(d.texte.includes("Vérifiez les dates"), "date qui n'existe pas : refusée avec un message");

  // ---------- Une page en panne, puis la base entière ----------
  await db.query("alter table recipes rename to recipes_panne");
  await p.goto(BASE + "/espace/recettes"); await p.locator("text=Un problème est survenu").waitFor({ timeout: 8000 });
  t = await lire(p); check(t.includes("Réessayer") && t.includes("Recettes"), "page en panne : message en français, onglets toujours là");
  await p.screenshot({ path: path.join(shots, "panne-page.png") });
  await db.query("alter table recipes_panne rename to recipes");
  await p.click("text=Réessayer"); await p.locator("a.rcard").first().waitFor({ timeout: 8000 });
  check(true, "« Réessayer » affiche la page une fois la panne finie");
  await db.query("update pg_database set datallowconn = false where datname = current_database()");
  await db.query("select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()");
  const debut = Date.now(); await p.goto(BASE + "/espace"); await p.locator("text=Un problème est survenu").waitFor({ timeout: 15000 });
  check(Date.now() - debut < 12000, `base indisponible : message en ${((Date.now() - debut) / 1000).toFixed(1)} s`);
  check((await fetch(BASE + "/")).status === 200, "base indisponible : le site vitrine reste ouvert");
  await db.query("update pg_database set datallowconn = true where datname = current_database()");
  await p.goto(BASE + "/espace"); await p.locator("text=Bonjour").first().waitFor({ timeout: 8000 });
  check(true, "base revenue : l'espace repart sans redémarrage");
} catch (e) { errors.push(e.stack || String(e)); console.log("ERREUR :", e.stack || e); }
finally { await db.query("update pg_database set datallowconn = true where datname = current_database()").catch(() => {}); await b.close(); await arreter(); }
console.log(errors.length ? `${errors.length} ERREUR(S)` : "NO ERRORS");
process.exit(errors.length ? 1 : 0);
