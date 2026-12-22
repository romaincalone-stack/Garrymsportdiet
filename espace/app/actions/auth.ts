"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { q, one, tx } from "@/lib/db";
import { hashPassword, verifyPassword, passwordProblem, sha256, newToken, totpStep, decrypt } from "@/lib/crypto";
import { createSession, readSession, markSecondFactor, destroySession, destroyAllSessions, revokeLinks } from "@/lib/session";
import { audit, appSecret } from "@/lib/auth";
import { overLimit, overIpLimit, clearLimit } from "@/lib/limits";
import { trySendEmail, resetEmail } from "@/lib/email";
import type { FormState } from "@/components/state-form";

const MAX_FAILS = 5, LOCK_MIN = 15;
/** Version des conditions d'utilisation acceptées à l'activation (legal/cgu-espace.md). À changer quand le texte change. */
const TERMS_VERSION = "v1";
// Empreinte factice : la vérification prend le même temps qu'un compte existe ou non.
const DUMMY = "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

type Account = { id: string; role: "admin" | "patient"; status: string; password_hash: string | null; totp_enabled: boolean };

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").toLowerCase(), password = String(form.get("password") ?? "");
  const generic = { error: "Email ou mot de passe incorrect." };
  if (!email || !password || password.length > 200) return generic;
  // L'essai est compté avant la vérification, que le compte existe ou non : même réponse dans les deux cas.
  const locked = { error: `Trop d'essais. Réessayez dans ${LOCK_MIN} minutes ou choisissez « Mot de passe oublié ».` };
  if (await overIpLimit("connexion", 20, LOCK_MIN) || await overLimit("connexion", email, MAX_FAILS, LOCK_MIN)) return locked;
  const u = await one<Account>("select id, role, status, password_hash, totp_enabled from profiles where lower(email) = $1", [email]);
  const ok = await verifyPassword(password, u?.password_hash ?? DUMMY);
  if (!u || !ok || u.status !== "active" || !u.password_hash) {
    if (u) after(() => audit(null, "connexion_refusee", "compte", u.id)); // après la réponse : même durée que le compte existe ou non
    return generic;
  }
  await clearLimit("connexion", email);
  await createSession(u.id, u.role);
  if (u.role === "admin") {
    await audit(u.id, "connexion", "compte", u.id);
    redirect(u.totp_enabled ? "/connexion/verification" : "/admin/securite");
  }
  redirect("/espace");
}

/** Second facteur du back-office : code à 6 chiffres de l'application d'authentification. */
export async function verifySecondFactor(_: FormState, form: FormData): Promise<FormState> {
  const s = await readSession();
  if (!s || s.role !== "admin" || !s.totp_enabled) redirect("/connexion");
  // Compteur propre au code, remis à zéro seulement par un code juste : ressaisir le mot de passe n'offre pas de nouveaux essais.
  // Compté avant la vérification, en une requête : des essais simultanés sont tous comptés.
  const locked = { error: `Trop d'essais. Réessayez dans ${LOCK_MIN} minutes.` };
  if (await overIpLimit("code", 20, LOCK_MIN)) return locked;
  const u = await one<{ totp_secret_enc: string; fails: number }>(
    `update profiles set failed_logins = case when locked_until < now() then 1 else failed_logins + 1 end,
                         locked_until = now() + make_interval(mins => $2)
      where id = $1 and (failed_logins < $3 or locked_until < now()) returning totp_secret_enc, failed_logins fails`, [s.id, LOCK_MIN, MAX_FAILS]);
  if (!u) return locked;
  const step = totpStep(decrypt(u.totp_secret_enc, appSecret()), str(form, "code"));
  // Un code ne sert qu'une fois, même envoyé deux fois au même instant.
  const accepted = step !== null && await one("update profiles set totp_last_step = $2, failed_logins = 0, locked_until = null where id = $1 and (totp_last_step is null or totp_last_step < $2) returning 1", [s.id, step]);
  if (!accepted) {
    await audit(s.id, u.fails >= MAX_FAILS ? "verrouillage_code" : "code_refuse", "compte", s.id);
    return { error: "Code incorrect ou déjà utilisé. Attendez le code suivant." };
  }
  await markSecondFactor(s.token_hash);
  await audit(s.id, "double_authentification", "compte", s.id);
  redirect("/admin");
}

/** Activation d'un compte : la patiente (ou Manon) choisit son mot de passe depuis le lien d'invitation. */
export async function acceptInvitation(_: FormState, form: FormData): Promise<FormState> {
  return usePasswordToken(form, "invitation");
}
export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  return usePasswordToken(form, "reinitialisation");
}

async function usePasswordToken(form: FormData, kind: "invitation" | "reinitialisation"): Promise<FormState> {
  const token = str(form, "token"), password = String(form.get("password") ?? ""), confirm = String(form.get("confirm") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  if (password !== confirm) return { error: "Les deux mots de passe ne sont pas identiques." };
  if (kind === "invitation" && form.get("consent") !== "on") return { error: "Merci d'accepter les conditions d'utilisation pour activer votre espace." };
  const expired = { error: "Ce lien n'est plus valable. Demandez-en un nouveau à Manon, ou utilisez « Mot de passe oublié »." };
  if (await overIpLimit("lien", 10, LOCK_MIN)) return { error: `Trop d'essais. Réessayez dans ${LOCK_MIN} minutes.` };
  if (!(await one("select 1 from auth_tokens where token_hash = $1 and kind = $2 and used_at is null and expires_at > now()", [sha256(token), kind]))) return expired;
  const hash = await hashPassword(password);
  const user = await tx(async c => {
    const t = (await c.query<{ user_id: string }>(
      `update auth_tokens set used_at = now() where token_hash = $1 and kind = $2 and used_at is null and expires_at > now() returning user_id`,
      [sha256(token), kind])).rows[0];
    if (!t) return null;
    return (await c.query<{ id: string; role: "admin" | "patient"; email: string }>(
      `update profiles set password_hash = $2,
              terms_version = coalesce($3, terms_version), terms_accepted_at = case when $3::text is null then terms_accepted_at else now() end
        where id = $1 and status = 'active' returning id, role, email`, [t.user_id, hash, kind === "invitation" ? TERMS_VERSION : null])).rows[0] ?? null;
  });
  if (!user) return expired;
  await clearLimit("connexion", user.email.toLowerCase());
  await revokeLinks(user.id);
  await destroyAllSessions(user.id);
  await audit(user.id, kind === "invitation" ? "activation" : "reinitialisation", "compte", user.id);
  await createSession(user.id, user.role);
  redirect(user.role === "admin" ? "/admin/securite" : "/espace");
}

/** Réponse identique que le compte existe ou non (on ne révèle pas qui est patiente). */
export async function forgotPassword(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").toLowerCase();
  const done = { ok: "Si un compte existe avec cette adresse, vous allez recevoir un email avec un lien valable 1 heure." };
  if (!email.includes("@")) return { error: "Indiquez votre adresse email." };
  if (await overIpLimit("oubli", 5, 60)) return { error: "Trop de demandes. Réessayez dans une heure." };
  // Recherche du compte et envoi après la réponse : ni le message, ni sa durée, ni une panne d'envoi ne disent si le compte existe.
  after(async () => {
    const u = await one<{ id: string; first_name: string; email: string }>(
      "select id, first_name, email from profiles where lower(email) = $1 and status = 'active' and password_hash is not null", [email]);
    if (!u || await one("select 1 from auth_tokens where user_id = $1 and kind = 'reinitialisation' and created_at > now() - interval '2 minutes'", [u.id])) return;
    const t = newToken();
    await q("insert into auth_tokens (token_hash, user_id, kind, expires_at) values ($1, $2, 'reinitialisation', now() + interval '1 hour')", [sha256(t), u.id]);
    const m = resetEmail(u.first_name, t);
    // Email non parti : le lien est effacé, pour qu'un nouvel essai en renvoie un tout de suite.
    if (!await trySendEmail(u.email, m.subject, m.body)) await q("delete from auth_tokens where token_hash = $1", [sha256(t)]);
  });
  return done;
}

export async function logout() {
  await destroySession();
  redirect("/connexion");
}
