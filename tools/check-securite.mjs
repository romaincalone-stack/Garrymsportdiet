// Droits d'accès : chaque page et chaque action de l'espace refuse les personnes non autorisées (STANDARDS.md, S2).
// Les pages sont lues dans app/, les actions dans la construction : une page ou une action ajoutée est testée sans rien changer ici.
// Prérequis : PostgreSQL local, espace/.env.local et `cd espace && npm run build`. Usage : npm run check:securite → « NO ERRORS ».
import fs from "node:fs";
import path from "node:path";
import { demarrer, actions, appeler, app } from "./espace-serveur.mjs";

const errors = [];
const check = (cond, m) => { if (cond) console.log("ok :", m); else { errors.push(m); console.log("ERREUR :", m); } };
const { BASE, db, session, arreter } = await demarrer({ base: "garrym_securite", port: 3198 });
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
  await db.query("insert into shopping_list_items (patient_id, recipe_id, portions) values ($1, $2, 2)", [autre, rec]);
  const act = n => acts.find(a => a.nom === n).id;
  await appeler(BASE, "/espace/courses", act("removeFromList"), { cookie: cPat, champs: { recipe: rec, patient_id: autre }, etat: false });
  await appeler(BASE, "/espace/courses", act("clearList"), { cookie: cPat });
  check((await un("select count(*)::int n from shopping_list_items where patient_id = $1", [autre])).n === 1, "une patiente ne modifie pas la liste d'une autre");
} catch (e) { errors.push(e.stack || String(e)); console.log("ERREUR :", e.stack || e); }
finally { await arreter(); }
console.log(errors.length ? `${errors.length} ERREUR(S)` : "NO ERRORS");
process.exit(errors.length ? 1 : 0);
