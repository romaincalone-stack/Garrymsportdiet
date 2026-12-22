import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { appSecret } from "./auth";
import { one, q } from "./db";
import { networkOf } from "./network";

// Limites d'essais, partagées par tous les conteneurs (table rate_limits). Compter avant de vérifier, en une seule requête :
// des essais simultanés sont donc tous comptés.

/** Empreinte d'une valeur personnelle : permet de la reconnaître, jamais de la relire. */
export const fingerprint = (s: string) => createHmac("sha256", appSecret()).update(s).digest("hex");

/** Compte un essai et dit s'il dépasse la limite sur la période (en minutes). */
export async function overLimit(action: string, who: string, max: number, minutes: number): Promise<boolean> {
  const r = await one<{ count: number }>(
    `insert into rate_limits as l (key, window_start, count) values ($1, now(), 1)
     on conflict (key) do update set
       count = case when l.window_start < now() - make_interval(mins => $2) then 1 else l.count + 1 end,
       window_start = case when l.window_start < now() - make_interval(mins => $2) then now() else l.window_start end
     returning count`, [`${action}:${fingerprint(`${action}:${who}`)}`, minutes]);
  return r!.count > max;
}
export const clearLimit = (action: string, who: string) => q("delete from rate_limits where key = $1", [`${action}:${fingerprint(`${action}:${who}`)}`]);

/** Même limite, par adresse internet. X-Real-IP est écrit par le routeur de Scalingo (le visiteur ne peut pas le choisir), contrairement au début de X-Forwarded-For. */
export async function overIpLimit(action: string, max: number, minutes: number): Promise<boolean> {
  const ip = (await headers()).get("x-real-ip");
  return ip ? overLimit(`ip-${action}`, networkOf(ip), max, minutes) : false;
}
