-- Connexion : compteurs d'essais communs aux deux conteneurs.
-- Aucune adresse email ni adresse internet en clair : la clé est une empreinte (HMAC avec APP_SECRET), effacée après 24 heures.
create table rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count int not null default 0
);
comment on column profiles.failed_logins is 'Essais du code à 6 chiffres depuis le dernier code juste (le mot de passe est compté dans rate_limits)';
comment on column profiles.locked_until is 'Saisie du code à 6 chiffres bloquée jusqu''à cette date quand failed_logins atteint la limite';
