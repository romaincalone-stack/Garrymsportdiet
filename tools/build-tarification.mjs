// Produit le PDF de la tarification à partir de references/tarification.html (A4, polices du site).
// Usage : node tools/build-tarification.mjs  →  references/Tarification-GM-Sport-et-Nutrition.pdf
import { chromium } from "playwright";
import path from "node:path";
import { launchOptions } from "./browser.mjs";
const src = path.resolve("references/tarification.html"), out = path.resolve("references/Tarification-GM-Sport-et-Nutrition.pdf");
const b = await chromium.launch(launchOptions());
const p = await b.newPage();
await p.goto("file://" + src, { waitUntil: "networkidle" });
await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true });
await b.close();
console.log(out);
