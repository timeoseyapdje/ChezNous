-- AkwaOne — candidatures vendeur approuvées par l'administration, villes gérées depuis l'admin,
-- compte de versement vérifié avant de publier.
-- À exécuter après 0017_revisions_rev00.sql dans l'éditeur SQL Supabase. Rejouable.

-- ===== Candidatures vendeur =====
-- Un membre ne devient plus vendeur tout seul : il dépose une candidature (api/seller-apply.js),
-- l'équipe est prévenue par courriel et l'approuve ou la refuse dans le tableau de bord admin (api/moderation.js).
create table if not exists public.seller_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  shop_name text not null check (length(shop_name) between 2 and 80),
  city text not null check (length(city) between 2 and 60),
  category text,
  description text not null check (length(description) between 10 and 2000),
  plan text not null default 'basique' check (plan in ('basique', 'pro', 'premium')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_note text,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists seller_applications_status_idx on public.seller_applications (status, created_at);
-- Une seule candidature en attente par membre.
create unique index if not exists seller_applications_one_pending on public.seller_applications (user_id) where status = 'pending';
alter table public.seller_applications enable row level security;
drop policy if exists "Members read their applications" on public.seller_applications;
create policy "Members read their applications" on public.seller_applications
  for select using (auth.uid() = user_id or public.is_admin());
-- Création et décision uniquement par le serveur (clé service_role).

-- Le passage en vendeur en libre-service est fermé : seule l'approbation d'un admin donne le rôle.
do $$
begin
  if exists (select 1 from pg_proc where proname = 'become_seller' and pronamespace = 'public'::regnamespace) then
    revoke execute on function public.become_seller() from public, anon, authenticated;
  end if;
end $$;

-- ===== Villes =====
-- active : on y achète et on y vend. soon : affichée « bientôt disponible », pas encore sélectionnable.
create table if not exists public.cities (
  name text primary key check (length(name) between 2 and 60),
  province text not null default 'NB' check (length(province) between 2 and 4),
  status text not null default 'active' check (status in ('active', 'soon')),
  position int not null default 0,
  created_at timestamptz not null default now()
);
insert into public.cities (name, status, position) values
  ('Bathurst', 'active', 1), ('Moncton', 'active', 2), ('Shippagan', 'active', 3), ('Tracadie', 'active', 4)
on conflict (name) do nothing;
alter table public.cities enable row level security;
drop policy if exists "Cities are public" on public.cities;
create policy "Cities are public" on public.cities for select using (true);
-- Ajout, modification et suppression uniquement par le serveur après vérification du rôle admin.

-- ===== Compte de versement vérifié =====
-- Recopié depuis Stripe (api/payments.js à chaque consultation, et webhook account.updated) : les coordonnées
-- bancaires restent chez Stripe, qui vérifie lui-même l'identité et le compte.
alter table public.payment_accounts add column if not exists payouts_enabled boolean not null default false;
alter table public.payment_accounts add column if not exists payouts_checked_at timestamptz;

-- Une annonce de la marketplace ne peut être publiée (nouvelle, ou brouillon / annonce inactive mise en ligne)
-- que si le vendeur a un compte de versement vérifié. Les annonces déjà en ligne ne sont pas touchées
-- (la baisse du stock à chaque vente continue de fonctionner). Admin et Boutique AkwaOne exemptés.
create or replace function public.require_payout_account()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  publishing boolean;
begin
  if coalesce(auth.role(), '') = 'service_role' or nullif(current_setting('request.jwt.claims', true), '') is null then
    return new;
  end if;
  publishing := new.active and not coalesce(new.draft, false) and coalesce(new.channel, 'marketplace') <> 'boutique'
    and (tg_op = 'INSERT' or not old.active or coalesce(old.draft, false));
  if publishing
     and not public.is_admin()
     and not exists (select 1 from public.official_shops where seller_id = new.seller_id)
     and not exists (select 1 from public.payment_accounts where user_id = new.seller_id and payouts_enabled) then
    raise exception 'Ajoutez et faites vérifier votre compte bancaire avant de publier une annonce.';
  end if;
  return new;
end;
$$;
drop trigger if exists listings_require_payout_account on public.listings;
create trigger listings_require_payout_account
  before insert or update on public.listings
  for each row execute function public.require_payout_account();
