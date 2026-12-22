// En-têtes de sécurité (STANDARDS.md, S5) : chaque page fonctionne avec sa règle CSP, sans aucun blocage, et un script injecté est refusé.
// Vérifie aussi l'appareil photo (Mon assiette seulement) et la mise en cache des fichiers du site. Prérequis et usage : comme check:securite.
import crypto from "node:crypto";
import { chromium } from "playwright";
import { launchOptions } from "./browser.mjs";
import { demarrer } from "./espace-serveur.mjs";

const errors = [], check = (cond, m) => { if (cond) console.log("ok :", m); else { errors.push(m); console.log("ERREUR :", m); } };
const { BASE, db, session, arreter } = await demarrer({ base: "garrym_csp", port: 3191 });
const un = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const b = await chromium.launch(launchOptions());
try {
  const manon = (await un("update profiles set totp_enabled = true where role = 'admin' returning id")).id;
  const pat = (await un("select p.id from profiles p join subscriptions s on s.patient_id = p.id where s.plan_code = 'f2' limit 1")).id;
  await db.query("update subscriptions set end_date = null where patient_id = $1", [pat]);
  const slug = (await un("select slug from recipes where status = 'published' limit 1")).slug, art = (await un("select slug from articles where status = 'published' limit 1"))?.slug;
  const sans = await un("insert into profiles (email, first_name, last_name, role, status) values ('sans2fa@exemple.fr', 'Sans', 'Code', 'admin', 'active') returning id").catch(() => null);
  const P = await session(pat), A = await session(manon, true), N = sans && await session(sans.id);
  const pages = [["/", ""], ["/index.html", ""], ["/assiette.html", ""], ["/connexion", ""], ["/mot-de-passe-oublie", ""], ["/conditions", ""], ["/confidentialite", ""], ["/mentions-legales", ""], ["/inconnue", ""],
    ["/espace", P], ["/espace/recettes", P], [`/espace/recettes/${slug}`, P], ["/espace/courses", P], ["/espace/offres", P], ["/espace/profil", P], ["/espace/ressources", P], ...(art ? [[`/espace/ressources/${art}`, P]] : []),
    ["/admin", A], ["/admin/patientes", A], ["/admin/patientes/nouvelle", A], [`/admin/patientes/${pat}`, A], ["/admin/recettes", A], ["/admin/recettes/nouvelle", A], ["/admin/ressources", A], ["/admin/parametres", A], ...(N ? [["/admin", N]] : [])];
  // Pages atteintes par un lien reçu ou une étape de connexion
  const lien = async kind => { const t = crypto.randomBytes(24).toString("base64url"); await db.query("insert into auth_tokens (token_hash, user_id, kind, expires_at) values ($1,$2,$3, now() + interval '1 hour')", [crypto.createHash("sha256").update(t).digest("hex"), pat, kind]); return t; };
  const rid = (await un("select id from recipes limit 1")).id, aid = (await un("select id from articles limit 1"))?.id, C = await session(manon, false);
  pages.push([`/invitation/${await lien("invitation")}`, ""], [`/reinitialisation/${await lien("reinitialisation")}`, ""], ["/connexion/verification", C], ["/admin/securite", A], ["/admin/journal", A], ["/admin/articles/nouveau", A], [`/admin/recettes/${rid}`, A], ...(aid ? [[`/admin/articles/${aid}`, A]] : []));
  const codes = new Set();
  const visite = async ([url, cookie]) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } }), soucis = [];
    if (cookie) await c.addCookies([{ name: "gm_session", value: cookie, url: BASE }]);
    await c.addInitScript(() => { window.__csp = []; document.addEventListener("securitypolicyviolation", e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)); });
    const p = await c.newPage(); p.on("pageerror", e => soucis.push("erreur " + e.message));
    p.on("console", m => { if (m.type() === "error" && /Content Security|Refused|violates/i.test(m.text())) soucis.push(m.text().slice(0, 160)); });
    const r = await p.goto(BASE + url, { waitUntil: "load" }), h = r.headers()["content-security-policy"] ?? "";
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 900) { scrollTo(0, y); await new Promise(f => setTimeout(f, 40)); } }); await p.waitForTimeout(400);
    // Script ajouté à la page par un tiers (faille XSS simulée) : il ne doit pas s'exécuter.
    const avant = await p.evaluate(() => window.__csp.length ? [...window.__csp] : null), relevé = [...soucis];
    const pris = await p.evaluate(async () => { const i = document.createElement("div"); i.innerHTML = '<img src="/rien.png" onerror="window.__pris = 1">'; document.body.append(i); await new Promise(f => setTimeout(f, 300)); return !!window.__pris; });
    const nonce = h.match(/'nonce-([^']+)'/)?.[1]; if (nonce) codes.add(nonce);
    check(h.includes("object-src 'none'") && !/script-src[^;]*unsafe/.test(h) && !avant && !relevé.length && !pris, `${url}${cookie === A ? " (Manon)" : cookie && cookie === N ? " (sans code)" : ""} : règle présente, rien de bloqué, script injecté refusé${avant || relevé.length ? " · " + [...(avant ?? []), ...relevé].join(" | ") : ""}`);
    await c.close();
  };
  for (let i = 0; i < pages.length; i += 7) await Promise.all(pages.slice(i, i + 7).map(visite));
  check(codes.size >= 20, `code à usage unique différent à chaque page (${codes.size})`);

  // Les parties interactives marchent sous cette règle
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage();
  await p.goto(BASE + "/"); await p.locator("[data-quiz]").first().click(); await p.locator("#qbody button").first().waitFor(); check(true, "site : le test « Tester mon alimentation » s'ouvre");
  check(await p.locator(".arch.a1 img").evaluate(i => i.complete && i.naturalWidth > 0 && /\.avif$/.test(i.currentSrc)), "site : photo légère affichée");
  await p.goto(BASE + "/connexion"); await p.fill("input[type=email]", "personne@exemple.fr"); await p.fill("input[type=password]", "mauvais mot de passe"); await p.click("button[type=submit]"); await p.locator("[role=alert]").filter({ hasText: /\w/ }).first().waitFor({ timeout: 8000 }); check(true, "connexion : le formulaire répond");

  const tete = async u => (await fetch(BASE + u)).headers;
  check((await tete("/assiette.html")).get("permissions-policy") === "camera=(self), microphone=(), geolocation=()" && (await tete("/")).get("permissions-policy").startsWith("camera=()") && (await tete("/connexion")).get("permissions-policy").startsWith("camera=()"), "appareil photo : permis sur « Mon assiette » seulement");
  for (const u of ["/img/logo.png", "/fonts/fonts.css", "/vendor/gsap.min.js", "/data/ciqual-2020.js"]) check((await tete(u)).get("cache-control") === "public, max-age=86400, stale-while-revalidate=604800", `${u} : gardé un jour par le navigateur`);
  const prive = (await fetch(BASE + "/espace", { headers: { cookie: `gm_session=${P}` } })).headers.get("cache-control");
  check(/no-store/.test(prive), "pages de l'espace : jamais gardées en cache");
} catch (e) { errors.push(e.stack || String(e)); console.log("ERREUR :", e.stack || e); }
finally { await b.close(); await arreter(); }
console.log(errors.length ? `${errors.length} ERREUR(S)` : "NO ERRORS");
process.exit(errors.length ? 1 : 0);
