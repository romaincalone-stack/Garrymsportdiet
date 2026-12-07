// Copie le site vitrine (../site) dans public/ pour que l'application le serve : / , /assiette.html, /img, /data, /fonts, /vendor.
// Dans le dépôt complet, ces copies sont ignorées par git ; sur la branche production (sans ../site), elles sont déjà là.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(here, "..", "..", "site"), pub = path.join(here, "..", "public");
if (!fs.existsSync(path.join(site, "index.html"))) { console.log("site vitrine : copie déjà présente (branche production)"); process.exit(0); }
for (const name of ["index.html", "assiette.html"]) fs.copyFileSync(path.join(site, name), path.join(pub, name));
for (const dir of ["img", "data", "fonts", "vendor"]) {
  fs.rmSync(path.join(pub, dir), { recursive: true, force: true });
  fs.cpSync(path.join(site, dir), path.join(pub, dir), { recursive: true, filter: f => !f.endsWith(".md") });
}
console.log("site vitrine copié dans public/");
