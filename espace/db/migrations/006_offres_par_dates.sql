-- Offre d'une patiente lue par ses dates seulement, avec une règle unique pour l'espace patiente et le back-office.
-- Une offre s'arrête à sa date de fin, ou la veille du début de la suivante. Rien n'est réécrit quand Manon prépare une offre :
-- la modifier ou la remplacer avant son début ne laisse donc ni trou ni ancienne version.
drop index subscriptions_one_active;
comment on column subscriptions.status is 'Plus lue depuis la migration 006 : la vue offers donne la situation (phase)';

create view offers as
with jour as (select (now() at time zone 'Europe/Paris')::date d),
fins as (
  select s.id, s.patient_id, s.plan_code, s.start_date, s.commitment_end, s.created_at,
         -- least() ignore les valeurs vides : sans date de fin ni offre suivante, l'offre continue
         least(s.end_date, lead(s.start_date) over (partition by s.patient_id order by s.start_date, s.created_at, s.id) - 1) end_date
    from subscriptions s where s.end_date is null or s.end_date >= s.start_date),
phases as (
  select f.*, case when f.start_date > j.d then 'a_venir' when f.end_date < j.d then 'terminee' else 'en_cours' end phase
    from fins f, jour j where f.end_date is null or f.end_date >= f.start_date)
select p.*, row_number() over (partition by p.patient_id order by
         case p.phase when 'en_cours' then 0 when 'a_venir' then 1 else 2 end,
         case when p.phase = 'a_venir' then p.start_date end, p.start_date desc) rang -- 1 : celle à afficher
  from phases p;

-- Le bilan (70 €) est facturé à part de l'offre Nutrition (décision du 2026-12-22) : corrige une base déjà remplie.
update plans set highlights = array_replace(highlights, 'Le bilan, puis 1 suivi par mois (cabinet ou visio)', '1 suivi par mois (cabinet ou visio)') where code = 'f1';
