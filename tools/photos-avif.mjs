// Versions AVIF des photos du site, à partir des JPEG de site/img/ (qui restent en secours). À relancer après tout changement de photo.
// Usage : (cd espace && npm ci) puis node tools/photos-avif.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
const sharp = createRequire(new URL("../espace/package.json", import.meta.url))("sharp"); // fourni par Next, rien à installer
const D = "site/img/", avif = (img, nom, quality = 60) => img.avif({ quality, effort: 6, chromaSubsampling: "4:2:0" }).toFile(`${D}${nom}.avif`).then(i => console.log(`${nom}.avif`.padEnd(24), `${i.width}×${i.height}`, `${Math.round(i.size / 1024)} Kio`));
for (const f of ["etirement", "assiette", "terrain", "yoga", "bilan", "citrons", "table"]) await avif(sharp(`${D}${f}.jpg`), f);
// Héros, écran d'ordinateur courant : 960 px de large suffisent
for (const f of ["etirement", "assiette"]) await avif(sharp(`${D}${f}.jpg`).resize({ width: 960 }), `${f}-moyen`);
// Héros, téléphone : seulement la partie visible. Grande arche : proportions 0,6936, cadrée à 38 % (object-position dans index.html). Rond : carré central.
const e = await sharp(`${D}etirement.jpg`).metadata(), w = Math.round(e.height * 0.6936);
await avif(sharp(`${D}etirement.jpg`).extract({ left: Math.round((e.width - w) * 0.38), top: 0, width: w, height: e.height }), "etirement-tel");
await avif(sharp(`${D}assiette.jpg`).resize({ width: 512, height: 512, fit: "cover" }), "assiette-tel", 65);
