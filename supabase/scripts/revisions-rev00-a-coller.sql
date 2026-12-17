-- AkwaOne — À COLLER dans l'éditeur SQL Supabase : migration 0017 (rabais, stock, code produit, photos multiples, brouillons, villes NB, paiement invité).
-- À exécuter après formules-livraison-suivi-a-coller.sql (migration 0016).

-- AkwaOne — révisions Rev00 : prix promotionnels, stock et seuil d'alerte, code produit, plusieurs photos,
-- brouillons, villes du Nouveau-Brunswick et paiement en tant qu'invité.
-- À exécuter après 0016_plans_tracking_shipping.sql dans l'éditeur SQL Supabase. Rejouable.

-- ===== Annonces =====
alter table public.listings add column if not exists compare_at_cad numeric(10,2);   -- prix « Était » (barré) quand l'annonce est en rabais
alter table public.listings add column if not exists stock integer;                   -- quantité restante (vide = non suivie)
alter table public.listings add column if not exists low_stock_threshold integer;     -- seuil d'alerte stock bas (tableau de bord vendeur)
alter table public.listings add column if not exists sku text;                        -- code produit choisi par le vendeur
alter table public.listings add column if not exists images text[] not null default '{}'; -- photos supplémentaires (la première reste cover_url)
alter table public.listings add column if not exists draft boolean not null default false; -- brouillon : enregistré, pas publié (active = false)

alter table public.listings drop constraint if exists listings_compare_at_range;
alter table public.listings add constraint listings_compare_at_range check (compare_at_cad is null or (compare_at_cad > price_cad and compare_at_cad <= 100000));
alter table public.listings drop constraint if exists listings_stock_range;
alter table public.listings add constraint listings_stock_range check (
  (stock is null or (stock >= 0 and stock <= 100000)) and (low_stock_threshold is null or (low_stock_threshold >= 0 and low_stock_threshold <= 100000))
);
alter table public.listings drop constraint if exists listings_sku_length;
alter table public.listings add constraint listings_sku_length check (sku is null or char_length(sku) between 1 and 40);
alter table public.listings drop constraint if exists listings_images_https;
alter table public.listings add constraint listings_images_https check (
  cardinality(images) <= 8
  and (cardinality(images) = 0 or (' ' || array_to_string(images, ' ')) !~ ' (?!https://)')
);

-- Villes du Nouveau-Brunswick : Bathurst en premier choix.
alter table public.listings alter column city set default 'Bathurst';

-- Stock : décrémenté par le serveur (clé service_role) une fois le paiement vérifié, jamais sous zéro.
create or replace function public.decrement_listing_stock(p_listing uuid, p_qty integer)
returns void
language sql
security definer set search_path = public
as $$
  update public.listings
     set stock = greatest(0, stock - greatest(p_qty, 0)), updated_at = now()
   where id = p_listing and stock is not null;
$$;
revoke all on function public.decrement_listing_stock(uuid, integer) from public, anon, authenticated;

-- ===== Commandes d'invités =====
-- Un invité paie sans compte : la commande n'a pas d'acheteur membre, seulement le courriel donné à Stripe.
alter table public.orders alter column buyer_id drop not null;
alter table public.orders add column if not exists guest_email text;
alter table public.orders add column if not exists guest_name text;
alter table public.orders drop constraint if exists orders_buyer_or_guest;
alter table public.orders add constraint orders_buyer_or_guest check (buyer_id is not null or guest_email is not null);
alter table public.orders drop constraint if exists orders_guest_length;
alter table public.orders add constraint orders_guest_length check (
  (guest_email is null or char_length(guest_email) <= 254) and (guest_name is null or char_length(guest_name) <= 120)
);
