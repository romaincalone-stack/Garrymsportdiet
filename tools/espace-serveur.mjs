// Démarre l'application construite sur une base locale à part (vidée et remplie de contenu fictif), pour les vérifications.
// Chaque outil a sa base et son port : plusieurs vérifications peuvent tourner en même temps. Jamais de base distante.
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const app = path.join(root, "espace");
const pg = createRequire(path.join(app, "package.json"))("pg");
const sha256 = s => crypto.createHash("sha256").update(s).digest("hex");

export async function demarrer({ base, port, env: extra = {} }) {
  const local = Object.fromEntries(fs.readFileSync(path.join(app, ".env.local"), "utf8").split("\n").filter(l => l.includes("=") && !l.startsWith("#")).map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const url = new URL(local.DATABASE_URL);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("Refusé : la base de .env.local n'est pas locale.");
  const maint = new pg.Client({ connectionString: url.href }); await maint.connect();
  if (!(await maint.query("select 1 from pg_database where datname = $1", [base])).rowCount) await maint.query(`create database "${base}"`);
  await maint.end();
  url.pathname = "/" + base;
  const BASE = `http://localhost:${port}`;
  const env = { ...process.env, ...local, DATABASE_URL: url.href, APP_URL: BASE, EMAIL_DRIVER: "outbox", ALLOW_DEV_OUTBOX: "1", ...extra };
  execFileSync(path.join(app, "scripts", "reset-dev.sh"), { env: { ...env, NODE_ENV: "" }, cwd: app, stdio: ["ignore", "pipe", "pipe"] });
  const db = new pg.Client({ connectionString: url.href }); await db.connect();
  const server = spawn(process.execPath, [path.join(app, "node_modules/next/dist/bin/next"), "start", "-p", String(port)], { cwd: app, env: { ...env, NODE_ENV: "production" }, stdio: ["ignore", "pipe", "pipe"] });
  let journal = ""; server.stdout.on("data", d => (journal += d)); server.stderr.on("data", d => (journal += d));
  let pret = false;
  for (let i = 0; i < 80 && !pret; i++) { try { pret = (await fetch(BASE + "/img/logo.png")).ok; } catch {} if (!pret) await new Promise(r => setTimeout(r, 250)); }
  if (!pret) { server.kill(); throw new Error("Le serveur n'a pas démarré :\n" + journal); }
  /** Ouvre une session en base pour un compte (sans passer par l'écran de connexion) et renvoie la valeur du cookie. */
  const session = async (id, secondFacteur = false) => {
    const t = crypto.randomBytes(32).toString("base64url");
    await db.query("insert into sessions (token_hash, user_id, second_factor_ok, expires_at) values ($1,$2,$3, now() + interval '1 day')", [sha256(t), id, secondFacteur]);
    return t;
  };
  return { BASE, db, env, session, journal: () => journal, arreter: async () => { await db.end(); server.kill(); } };
}

/** Actions serveur de la construction : [{ id, nom, fichier }]. */
export const actions = () => Object.entries(JSON.parse(fs.readFileSync(path.join(app, ".next/server/server-reference-manifest.json"), "utf8")).node)
  .map(([id, a]) => ({ id, nom: a.exportedName, fichier: a.filename }));

/** Appelle une action serveur par une requête directe, comme le ferait un script malveillant. `champs` : contenu du formulaire. */
export async function appeler(BASE, page, id, { cookie, champs, etat = true, entetes = {} } = {}) {
  let body = "[]"; const headers = { "next-action": id, origin: BASE, accept: "text/x-component", ...entetes };
  if (cookie) headers.cookie = `gm_session=${cookie}`;
  if (champs) {
    body = new FormData();
    for (const [k, v] of Object.entries(champs)) body.append(`_1_${k}`, v);
    body.append("0", etat ? '["$undefined","$K1"]' : '["$K1"]');
  } else headers["content-type"] = "text/plain;charset=UTF-8";
  const r = await fetch(BASE + page, { method: "POST", headers, body, redirect: "manual" });
  return { status: r.status, versPage: (r.headers.get("x-action-redirect") ?? "").split(";")[0], cookie: r.headers.get("set-cookie"), texte: await r.text() };
}
