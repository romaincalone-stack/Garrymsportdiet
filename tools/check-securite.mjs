// Droits d'accès (STANDARDS.md, S2) et limites d'essais de connexion (S4) :
// chaque page et chaque action de l'espace refuse les personnes non autorisées ; les essais répétés sont bloqués.
// Les pages sont lues dans app/, les actions dans la construction : une page ou une action ajoutée est testée sans rien changer ici.
// Prérequis : PostgreSQL local, espace/.env.local et `cd espace && npm run build`. Usage : npm run check:securite → « NO ERRORS ».
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { demarrer, actions, appeler, app } from "./espace-serveur.mjs";

const errors = [];
const check = (cond, m) => { if (cond) console.log("ok :", m); else { errors.push(m); console.log("ERREUR :", m); } };
const { BASE, db, env, session, arreter } = await demarrer({ base: "garrym_securite", port: 3198 });
const un = async (sql, p = []) => (await db.query(sql, p)).rows[0];
try {
  const manon = (await un("select id from profiles where role = 'admin'")).id;
  const patiente = (await un("select p.id from profiles p join subscriptions s on s.patient_id = p.id where s.plan_code = 'f1' and s.status = 'active' limit 1")).id;
  await db.query("update subscriptions set end_date = null where patient_id = $1", [patiente]); // offre en cours, quelle que soit la date du jour
  const fiche = (await un("select id from documents limit 1")).id;

  // ---------- Pages ----------
  const pages = d => fs.readdirSync(path.join(app, "app", d), { recursive: true }).map(String).filter(f => f.endsWith("page.tsx"))
    .map(f => `/${d}/${path.dirname(f)}`.replace(/\/\.$/, "").replace("[id]", patiente).replace("[slug]", "porridge-pomme-et-cannelle"));
  const pAdmin = pages("admin"), pEspace = pages("espace");
  // Destination d'une page : en-tête de redirection, ou balise de redirection quand l'affichage a déjà commencé.
  const vers = async (url, cookie) => {
    const r = await fetch(BASE + url, { redirect: "manual", headers: cookie ? { cookie: `gm_session=${cookie}` } : {} }), t = await r.text();
    return new URL(r.headers.get("location") ?? t.match(/http-equiv="refresh" content="\d+;url=([^"]+)"/)?.[1] ?? url, BASE).pathname;
  };
  const toutes = async (liste, cookie, attendu, m, sauf = []) => {
    const res = await Promise.all(liste.filter(u => !sauf.includes(u)).map(async u => [u, await vers(u, cookie)])), ko = res.filter(([, v]) => v !== attendu);
    check(res.length > 0 && !ko.length, `${m} (${res.length} pages → ${attendu})${ko.length ? " ; en défaut : " + ko.map(x => x.join(" → ")).join(", ") : ""}`);
  };
  const cPat = await session(patiente), cSans2fa = await session(manon);
  await toutes([...pAdmin, ...pEspace], null, "/connexion", "sans connexion, aucune page ne s'ouvre");
  await toutes(pAdmin, cPat, "/espace", "une patiente n'ouvre aucune page du back-office");
  await toutes(pAdmin, cSans2fa, "/admin/securite", "Manon sans double authentification : seule la page Sécurité", ["/admin/securite"]);
  await db.query("update profiles set totp_enabled = true where id = $1", [manon]);
  await toutes(pAdmin, cSans2fa, "/connexion/verification", "Manon sans le code de cette session : renvoyée au code");
  const c2fa = await session(manon, true);
  await toutes(pEspace, c2fa, "/admin", "Manon n'ouvre pas l'espace d'une patiente");

  // ---------- Actions, par requête directe ----------
  const acts = actions(), admin = acts.filter(a => a.fichier === "app/admin/actions.ts"), esp = acts.filter(a => a.fichier === "app/espace/actions.ts"), auth = acts.filter(a => a.fichier === "app/actions/auth.ts");
  check(acts.length === admin.length + esp.length + auth.length, `toutes les actions sont dans un fichier connu (${admin.length} back-office, ${esp.length} patiente, ${auth.length} connexion)`);
  const refus = async (liste, page, cookie, attendu, m) => {
    const res = await Promise.all(liste.map(async a => [a.nom, await appeler(BASE, page, a.id, { cookie })])), ko = res.filter(([, r]) => r.versPage !== attendu);
    check(res.length > 0 && !ko.length, `${m} (${res.length} actions → ${attendu})${ko.length ? " ; en défaut : " + ko.map(([n, r]) => `${n} (${r.status} ${r.versPage})`).join(", ") : ""}`);
  };
  await refus([...admin, ...esp], "/connexion", null, "/connexion", "sans connexion, aucune action ne s'exécute");
  await refus(admin, "/connexion", cPat, "/espace", "une patiente n'exécute aucune action du back-office");
  await refus(admin, "/connexion", cSans2fa, "/connexion/verification", "aucune action du back-office sans le code");
  await refus(esp, "/connexion", c2fa, "/admin", "Manon n'exécute pas d'action à la place d'une patiente");

  // ---------- Fiches et boîte d'envoi de test ----------
  const f = async c => (await fetch(`${BASE}/espace/fiches/${fiche}`, { headers: c ? { cookie: `gm_session=${c}` } : {} })).status;
  check(await f(null) === 401 && await f(cSans2fa) === 403 && await f(cPat) === 200, "fiches : refusées sans connexion ni code, ouvertes avec l'offre");

  // ---------- Ressources d'une autre patiente ----------
  const autre = (await un("select id from profiles where role = 'patient' and id <> $1 limit 1", [patiente])).id, rec = (await un("select id from recipes where status = 'published' limit 1")).id;
  await db.query("insert into shopping_list_items (patient_id, recipe_id, portions) values ($1, $2, 2), ($3, $2, 2)", [autre, rec, patiente]);
  const act = n => acts.find(a => a.nom === n).id;
  await appeler(BASE, "/espace/courses", act("removeFromList"), { cookie: cPat, champs: { recipe: rec, patient_id: autre }, etat: false });
  check(!(await un("select count(*)::int n from shopping_list_items where patient_id = $1", [patiente])).n, "une patiente retire une recette de sa propre liste");
  await appeler(BASE, "/espace/courses", act("clearList"), { cookie: cPat });
  check((await un("select count(*)::int n from shopping_list_items where patient_id = $1", [autre])).n === 1, "une patiente ne modifie pas la liste d'une autre");

  // ---------- Connexion : essais comptés, même simultanés, et réponses identiques que le compte existe ou non ----------
  const PASS = "Une phrase facile 2026", ip = n => ({ "x-real-ip": `198.51.100.${n}` });
  const jeton = async (qui, kind = "reinitialisation") => { const t = crypto.randomBytes(24).toString("base64url"); await db.query("insert into auth_tokens (token_hash, user_id, kind, expires_at) values ($1,$2,$3, now() + interval '1 hour')", [crypto.createHash("sha256").update(t).digest("hex"), qui, kind]); return t; };
  const secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", cle = crypto.createHash("sha256").update(env.APP_SECRET).digest(), iv = crypto.randomBytes(12), ch = crypto.createCipheriv("aes-256-gcm", cle, iv), ct = Buffer.concat([ch.update(secret, "utf8"), ch.final()]);
  await db.query("update profiles set totp_secret_enc = $2, totp_last_step = null where id = $1", [manon, Buffer.concat([iv, ch.getAuthTag(), ct]).toString("base64url")]);
  const post = (nom, champs, o = {}) => appeler(BASE, "/connexion", act(nom), { champs, ...o });
  const cookieDe = r => r.cookie?.match(/gm_session=([^;]+)/)?.[1];
  check((await post("resetPassword", { token: await jeton(manon), password: PASS, confirm: PASS }, { entetes: ip(1) })).versPage === "/admin/securite", "nouveau mot de passe de Manon par le lien");
  const login = (email, password, n) => post("login", { email, password }, { entetes: ip(n) });
  const manonMail = (await un("select email from profiles where id = $1", [manon])).email;
  const c1 = cookieDe(await login(manonMail, PASS, 2));
  // 40 codes faux d'un coup : 5 comptés, le reste bloqué
  const code = (c, v, n) => post("verifySecondFactor", { code: v }, { cookie: c, entetes: ip(n) });
  const totp = (d = 0) => { const k = Buffer.alloc(8); k.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + d)); const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let b = 0, v = 0; const o = []; for (const x of secret) { v = (v << 5) | A.indexOf(x); b += 5; if (b >= 8) { o.push((v >>> (b - 8)) & 255); b -= 8; } } const h = crypto.createHmac("sha1", Buffer.from(o)).update(k).digest(), i = h[19] & 15; return String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, "0"); };
  const faux = () => { const bons = [-2, -1, 0, 1, 2].map(totp); let v; do v = String(crypto.randomInt(1e6)).padStart(6, "0"); while (bons.includes(v)); return v; };
  const rafale = await Promise.all(Array.from({ length: 40 }, (_, i) => code(c1, faux(), 10 + i)));
  check(rafale.filter(r => r.texte.includes("Code incorrect")).length === 5 && rafale.filter(r => r.texte.includes("Trop d'essais")).length === 35, "code : 40 essais simultanés, 5 vérifiés et 35 bloqués");
  const c2 = cookieDe(await login(manonMail, PASS, 3));
  check((await code(c2, totp(), 60)).texte.includes("Trop d'essais"), "code : ressaisir le mot de passe ne redonne pas d'essais");
  await db.query("update profiles set locked_until = now() - interval '1 minute' where id = $1", [manon]);
  const bon = totp(), deux = await Promise.all([code(c2, bon, 61), code(c2, bon, 62)]);
  check(deux.filter(r => r.versPage === "/admin").length === 1, "code : le même code envoyé deux fois au même instant ne sert qu'une fois");
  // Mot de passe : compte réel et compte inconnu, réponses comparées essai par essai
  const suite = async email => { const o = []; for (let i = 0; i < 7; i++) o.push((await login(email, "faux mot de passe", 100 + i)).texte.match(/"error":"([^"]+)"/)?.[1]); return o; };
  const reel = await suite(manonMail), inconnu = await suite("personne@exemple.fr");
  check(reel.join() === inconnu.join() && reel[4].includes("incorrect") && reel[5].includes("Trop d'essais"), "mot de passe : bloqué après 5 essais, réponses identiques pour un compte inconnu");
  check((await login(manonMail, PASS, 120)).texte.includes("Trop d'essais"), "mot de passe : blocage valable depuis une autre adresse");
  check((await post("resetPassword", { token: await jeton(manon), password: PASS, confirm: PASS }, { entetes: ip(121) })).versPage && cookieDe(await login(manonMail, PASS, 122)), "mot de passe : un nouveau mot de passe débloque la connexion");
  const memeIp = await Promise.all(Array.from({ length: 30 }, (_, i) => login(`inconnue${i}@exemple.fr`, "x", 200)));
  check(memeIp.filter(r => r.texte.includes("Trop d'essais")).length === 10, "mot de passe : 20 essais au plus par adresse internet, comptes différents compris");
  // Mot de passe oublié : même réponse, et un seul email pour le compte réel
  await db.query("delete from auth_tokens where kind = 'reinitialisation'"); // sinon la pause de 2 minutes entre deux liens bloque l'envoi
  const avant = (await un("select count(*)::int n from email_outbox")).n;
  const oubli = await Promise.all([manonMail, "personne@exemple.fr"].map((email, i) => post("forgotPassword", { email }, { entetes: ip(210 + i) })));
  await new Promise(r => setTimeout(r, 800));
  const texteOubli = oubli.map(r => r.texte.match(/"ok":"([^"]+)"/)?.[1]);
  check(texteOubli[0] && texteOubli[0] === texteOubli[1] && (await un("select count(*)::int n from email_outbox")).n - avant === 1, "mot de passe oublié : même réponse pour un compte inconnu, un seul email envoyé");
  check(!(await db.query("select 1 from rate_limits where key ~ '[@.]' or key !~ '^[a-z-]+:[0-9a-f]{64}$'")).rowCount, "compteurs : des empreintes seulement, ni email ni adresse internet");
} catch (e) { errors.push(e.stack || String(e)); console.log("ERREUR :", e.stack || e); }
finally { await arreter(); }
console.log(errors.length ? `${errors.length} ERREUR(S)` : "NO ERRORS");
process.exit(errors.length ? 1 : 0);
