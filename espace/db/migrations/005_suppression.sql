-- Effacement d'une patiente : seule reste la preuve qu'elle avait accepté les conditions d'utilisation, sans son nom ni son email.
create table consent_proofs (
  id uuid primary key default gen_random_uuid(),
  email_hash text not null,                 -- empreinte de l'email (HMAC avec APP_SECRET)
  terms_version text,
  accepted_at timestamptz not null,
  deleted_at timestamptz not null default now()   -- effacée 5 ans après
);
