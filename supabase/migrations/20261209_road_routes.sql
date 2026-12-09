-- Curated road trips, edited by staff in the admin (Routes & Road Trips) through the staff API.
-- The public can read published routes; only the service role (staff API) writes.
create table if not exists public.road_routes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  origin text not null,
  destination text not null,
  distance_km numeric check (distance_km is null or distance_km > 0),
  duration text,
  description text,
  stops text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.road_routes enable row level security;
create policy road_routes_public_read on public.road_routes for select using (status = 'published');

-- The four routes the admin page showed as hardcoded examples.
insert into public.road_routes (title, origin, destination, distance_km, duration, status) values
  ('Kolli Hills 70 Hairpin Ghats Expedition', 'Namakkal', 'Semmedu (Kolli Hills)', 55, '3.5 hours', 'published'),
  ('East Coast Road (ECR) Coastal Heritage Drive', 'Chennai', 'Puducherry / Cuddalore', 152, '4 hours', 'published'),
  ('Madurai Temple Circuit to Rameswaram Pamban', 'Madurai', 'Dhanushkodi', 190, '4.5 hours', 'published'),
  ('Nilgiris Cloud Trail: Coimbatore to Ooty via Kotagiri', 'Coimbatore', 'Ooty', 88, '3.5 hours', 'published');
