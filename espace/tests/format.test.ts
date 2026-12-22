import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, addMonths, daysUntil, isDate, isUuid, today } from "../lib/format.ts";

test("mois : pas de débordement en fin de mois", () => {
  assert.equal(addMonths("2026-11-30", 3), "2027-02-28");
  assert.equal(addMonths("2027-11-30", 3), "2028-02-29");
  assert.equal(addMonths("2026-12-22", 3), "2027-03-22");
  assert.equal(addMonths("2026-10-31", 1), "2026-11-30");
  assert.equal(addDays("2026-12-22", 30), "2027-01-21");
});

test("jours restants : calendrier de Paris, été comme hiver", () => {
  const soir = new Date("2026-12-22T22:30:00Z"), nuit = new Date("2026-12-22T23:30:00Z"); // 23 h 30 le 22, puis 0 h 30 le 23
  assert.equal(today(soir), "2026-12-22");
  assert.equal(today(nuit), "2026-12-23");
  const fin = new Date("2026-12-23T00:00:00Z");
  assert.equal(daysUntil(fin, soir), 1);
  assert.equal(daysUntil(fin, nuit), 0);
  assert.equal(daysUntil(new Date("2026-12-20T00:00:00Z"), soir), -2);
  assert.equal(daysUntil(new Date("2026-04-01T00:00:00Z"), new Date("2026-03-25T12:00:00Z")), 7); // changement d'heure
});

test("dates et identifiants invalides refusés", () => {
  assert.equal(isDate("2026-02-31"), false);
  assert.equal(isDate("2028-02-29"), true);
  assert.equal(isDate("2026-13-01"), false);
  assert.equal(isUuid("-".repeat(36)), false);
  assert.equal(isUuid("6ec3719f-d7c2-4a7f-9ba7-0eb193742b2f"), true);
});
