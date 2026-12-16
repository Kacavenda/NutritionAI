-- NutritionAI Phase 3 / migration 001
-- Intended for a NEW Supabase project. Review before applying.
-- All local_date fields mean the user's calendar date in their saved IANA timezone.
-- Timestamps are timestamptz (UTC in transit). All nutrition quantities are snapshots.

begin;

create extension if not exists pgcrypto;

create or replace function public.touch_owned_row()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.revision := old.revision + 1;
  else
    new.revision := 1;
  end if;
  return new;
end;
$$;
revoke execute on function public.touch_owned_row() from public, anon, authenticated;

-- Global, read-only catalogue of measurable nutrients (not user-supplied claims).
create table public.nutrients (
  code text primary key,
  name text not null,
  category text not null check (category in ('macro','mineral','vitamin','other')),
  unit text not null check (unit in ('g','mg','mcg','kcal')),
  created_at timestamptz not null default now()
);
insert into public.nutrients (code,name,category,unit) values
('energy','Energy','macro','kcal'),
('protein','Protein','macro','g'),
('carbs','Carbohydrates','macro','g'),
('fat','Fat','macro','g'),
('fiber','Fiber','other','g'),
('sugars','Total sugars','other','g'),
('saturated_fat','Saturated fat','other','g'),
('cholesterol','Cholesterol','other','mg'),
('potassium','Potassium','mineral','mg'),
('sodium','Sodium','mineral','mg'),
('magnesium','Magnesium','mineral','mg'),
('calcium','Calcium','mineral','mg'),
('iron','Iron','mineral','mg'),
('zinc','Zinc','mineral','mg'),
('phosphorus','Phosphorus','mineral','mg'),
('selenium','Selenium','mineral','mcg'),
('iodine','Iodine','mineral','mcg'),
('copper','Copper','mineral','mg'),
('manganese','Manganese','mineral','mg'),
('chloride','Chloride','mineral','mg'),
('chromium','Chromium','mineral','mcg'),
('molybdenum','Molybdenum','mineral','mcg'),
('fluoride','Fluoride','mineral','mg'),
('vitamin_a','Vitamin A (RAE)','vitamin','mcg'),
('vitamin_c','Vitamin C','vitamin','mg'),
('vitamin_d','Vitamin D','vitamin','mcg'),
('vitamin_e','Vitamin E','vitamin','mg'),
('vitamin_k','Vitamin K','vitamin','mcg'),
('vitamin_b1','Thiamin (B1)','vitamin','mg'),
('vitamin_b2','Riboflavin (B2)','vitamin','mg'),
('vitamin_b3','Niacin (B3)','vitamin','mg'),
('vitamin_b5','Pantothenic acid (B5)','vitamin','mg'),
('vitamin_b7','Biotin (B7)','vitamin','mcg'),
('vitamin_b6','Vitamin B6','vitamin','mg'),
('vitamin_b9','Folate (B9, DFE)','vitamin','mcg'),
('vitamin_b12','Vitamin B12','vitamin','mcg');

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  height_cm numeric(5,1) check (height_cm > 0 and height_cm < 300),
  birth_date date,
  body_fat_percent numeric(5,2) check (body_fat_percent between 0 and 100),
  timezone text not null default 'Europe/Belgrade',
  theme text not null default 'system' check (theme in ('system','light','dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  valid_from date not null default current_date,
  starting_weight_kg numeric(6,2) check (starting_weight_kg > 0),
  starting_weight_morning_verified boolean not null default false,
  target_weight_kg numeric(6,2) check (target_weight_kg > 0),
  target_date date,
  daily_energy_goal_kcal numeric(9,2) check (daily_energy_goal_kcal > 0),
  target_protein_g numeric(9,2) check (target_protein_g >= 0),
  target_carbs_g numeric(9,2) check (target_carbs_g >= 0),
  target_fat_g numeric(9,2) check (target_fat_g >= 0),
  fluid_goal_ml numeric(9,2) check (fluid_goal_ml > 0),
  estimated_maintenance_kcal numeric(9,2) check (estimated_maintenance_kcal > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1,
  unique (user_id, id),
  unique (user_id, valid_from)
);

create table public.food_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  brand text,
  barcode text,
  base_unit text not null default 'g' check (base_unit in ('g','ml')),
  preparation_state text not null default 'unspecified'
    check (preparation_state in ('unspecified','raw','cooked','dry','prepared')),
  serving_amount numeric(10,2) check (serving_amount > 0),
  -- Per 100g or per 100ml, according to base_unit. NULL means unknown.
  energy_kcal_100 numeric(10,3) check (energy_kcal_100 >= 0),
  protein_g_100 numeric(10,3) check (protein_g_100 >= 0),
  carbs_g_100 numeric(10,3) check (carbs_g_100 >= 0),
  fat_g_100 numeric(10,3) check (fat_g_100 >= 0),
  evidence text not null default 'estimated'
    check (evidence in ('label','verified_database','estimated','user_entered')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id)
);

create table public.food_product_nutrients (
  user_id uuid not null,
  product_id uuid not null,
  nutrient_code text not null references public.nutrients(code),
  amount_per_100 numeric(12,4) not null check (amount_per_100 >= 0),
  evidence text not null default 'estimated'
    check (evidence in ('label','verified_database','estimated','user_entered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  primary key (user_id, product_id, nutrient_code),
  foreign key (user_id, product_id) references public.food_products(user_id, id)
);

create table public.meal_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  title text not null,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id)
);

create table public.supplement_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  amount_per_serving numeric(10,2) not null check (amount_per_serving > 0),
  serving_unit text not null default 'tablet',
  servings_per_day numeric(8,2) not null check (servings_per_day >= 0),
  starts_on date not null default current_date,
  ends_on date,
  auto_add_daily boolean not null default false,
  -- Store confirmed element amounts per serving in supplement_routine_nutrients.
  source_label_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id),
  check (ends_on is null or ends_on >= starts_on)
);

create table public.supplement_routine_nutrients (
  user_id uuid not null,
  routine_id uuid not null,
  nutrient_code text not null references public.nutrients(code),
  amount_per_serving numeric(12,4) not null check (amount_per_serving >= 0),
  evidence text not null default 'user_entered' check (evidence in ('label','verified_database','estimated','user_entered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  primary key (user_id, routine_id, nutrient_code),
  foreign key (user_id, routine_id) references public.supplement_routines(user_id, id)
);

-- A single source of truth for food, beverages and supplement occurrences.
-- fluid_ml / plain_water_ml are stored HERE: no second caloric hydration log.
create table public.consumption_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  local_date date not null,
  item_kind text not null check (item_kind in ('food','beverage','supplement')),
  title text not null,
  meal_group_id uuid,
  product_id uuid,
  routine_id uuid,
  quantity numeric(12,3) not null check (quantity > 0),
  quantity_unit text not null check (quantity_unit in ('g','ml','piece','serving','tablet','scoop')),
  fluid_ml numeric(12,2) not null default 0 check (fluid_ml >= 0),
  plain_water_ml numeric(12,2) not null default 0 check (plain_water_ml >= 0),
  energy_kcal numeric(12,3) check (energy_kcal >= 0),
  protein_g numeric(12,3) check (protein_g >= 0),
  carbs_g numeric(12,3) check (carbs_g >= 0),
  fat_g numeric(12,3) check (fat_g >= 0),
  evidence text not null default 'estimated'
    check (evidence in ('label','verified_database','estimated','user_entered')),
  entry_origin text not null default 'manual'
    check (entry_origin in ('manual','ai_confirmed','recurring')),
  confirmed_intake boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id),
  foreign key (user_id, meal_group_id) references public.meal_groups(user_id, id),
  foreign key (user_id, product_id) references public.food_products(user_id, id),
  foreign key (user_id, routine_id) references public.supplement_routines(user_id, id),
  check (plain_water_ml <= fluid_ml),
  check (item_kind = 'beverage' or (fluid_ml = 0 and plain_water_ml = 0)),
  check (item_kind <> 'beverage' or fluid_ml > 0),
  check (routine_id is null or item_kind = 'supplement')
);
-- Recurring supplement is generated once per day (editing/rejecting it is allowed).
create unique index uniq_active_recurring_supplement_day
  on public.consumption_entries (user_id, routine_id, local_date)
  where routine_id is not null and entry_origin = 'recurring' and deleted_at is null;

create table public.consumption_nutrients (
  user_id uuid not null,
  entry_id uuid not null,
  nutrient_code text not null references public.nutrients(code),
  amount numeric(12,4) not null check (amount >= 0),
  evidence text not null default 'estimated'
    check (evidence in ('label','verified_database','estimated','user_entered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  primary key (user_id, entry_id, nutrient_code),
  foreign key (user_id, entry_id) references public.consumption_entries(user_id, id)
);

create table public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id)
);
create table public.saved_meal_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  saved_meal_id uuid not null,
  product_id uuid,
  name_snapshot text not null,
  quantity numeric(12,3) not null check (quantity > 0),
  quantity_unit text not null check (quantity_unit in ('g','ml','piece','serving','tablet','scoop')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id),
  foreign key (user_id, saved_meal_id) references public.saved_meals(user_id, id),
  foreign key (user_id, product_id) references public.food_products(user_id, id)
);

create table public.weight_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  measured_at timestamptz not null default now(),
  local_date date not null,
  period text not null check (period in ('morning','night','unknown')),
  weight_kg numeric(6,2) not null check (weight_kg > 0 and weight_kg < 500),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id)
);

create table public.user_highlighted_nutrients (
  user_id uuid not null references auth.users(id) on delete cascade,
  nutrient_code text not null references public.nutrients(code),
  slot smallint not null check (slot between 1 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1,
  primary key (user_id, nutrient_code),
  unique (user_id, slot)
);

create table public.symptom_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  local_date date not null,
  kind text not null,
  severity smallint check (severity between 1 and 5),
  details text,
  user_hypothesis text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id)
);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id)
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user','assistant','tool')),
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id),
  foreign key (user_id, conversation_id) references public.ai_conversations(user_id, id)
);

create table public.ai_memory_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  statement text not null,
  kind text not null check (kind in ('explicit_fact','confirmed_pattern')),
  evidence jsonb not null default '{}'::jsonb,
  approved_at timestamptz,
  review_after date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id),
  check (kind <> 'confirmed_pattern' or approved_at is not null)
);

-- AI proposal is read-only from the device; backend must validate all actions
-- independently of status/payload and write via a trusted service endpoint.
create table public.ai_pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null,
  summary text not null,
  payload jsonb not null,
  status text not null default 'pending'
    check (status in ('pending','confirmed','rejected','applied','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  expires_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id)
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_key text not null,
  mime_type text,
  related_product_id uuid,
  related_entry_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 1,
  unique (user_id, id),
  unique (storage_key),
  foreign key (user_id, related_product_id) references public.food_products(user_id, id),
  foreign key (user_id, related_entry_id) references public.consumption_entries(user_id, id)
);

-- Server-maintained sync metadata on all user-owned mutable tables.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','goals','food_products','food_product_nutrients','meal_groups',
    'supplement_routines','supplement_routine_nutrients','consumption_entries',
    'consumption_nutrients','saved_meals','saved_meal_items','weight_entries',
    'user_highlighted_nutrients','symptom_entries','ai_conversations',
    'ai_messages','ai_memory_items','ai_pending_actions','media_assets'
  ] loop
    execute format('create trigger trg_touch_%I before insert or update on public.%I for each row execute function public.touch_owned_row()',t,t);
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select, insert, update on public.%I to authenticated',t);
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',t||'_select_own',t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',t||'_insert_own',t);
    execute format('create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',t||'_update_own',t);
  end loop;
end $$;

-- Highlight selections are a tiny replacement-set configuration: hard deletion is
-- allowed (and must be synced as a set by application code).
grant delete on public.user_highlighted_nutrients to authenticated;
create policy highlighted_delete_own on public.user_highlighted_nutrients
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Pending proposals are created and applied ONLY by backend service.
revoke insert, update on public.ai_pending_actions from authenticated;

-- Global nutrient list is read-only; users cannot edit catalogue units or names.
alter table public.nutrients enable row level security;
revoke all on public.nutrients from public, anon, authenticated;
grant select on public.nutrients to authenticated;
create policy nutrients_read on public.nutrients for select to authenticated using (true);

create index idx_goals_user_date on public.goals(user_id, valid_from desc);
create index idx_products_user on public.food_products(user_id) where deleted_at is null;
create index idx_meals_user_day on public.meal_groups(user_id, local_date) where deleted_at is null;
create index idx_consumption_user_day on public.consumption_entries(user_id, local_date) where deleted_at is null;
create index idx_consumption_user_sync on public.consumption_entries(user_id, updated_at);
create index idx_weight_morning_user_date on public.weight_entries(user_id, local_date)
  where period = 'morning' and deleted_at is null;
create index idx_symptoms_user_day on public.symptom_entries(user_id, local_date) where deleted_at is null;
create index idx_messages_user_conv on public.ai_messages(user_id, conversation_id, created_at) where deleted_at is null;
create index idx_memories_user on public.ai_memory_items(user_id) where deleted_at is null;
create index idx_pending_user_status on public.ai_pending_actions(user_id, status);
create index idx_media_user on public.media_assets(user_id);

-- Secure daily summaries; these views execute as the querying user, honoring RLS.
-- Nutrient sums ONLY include confirmed entries and exclude tombstones.
-- Known sums are not equivalent to complete micronutrient data.
create view public.daily_nutrition_totals with (security_invoker = true) as
select user_id, local_date,
       sum(energy_kcal) as known_energy_kcal,
       sum(protein_g) as known_protein_g,
       sum(carbs_g) as known_carbs_g,
       sum(fat_g) as known_fat_g,
       count(*) as entry_count,
       count(*) filter (where energy_kcal is null) as unknown_energy_entries,
       count(*) filter (where protein_g is null) as unknown_protein_entries
from public.consumption_entries
where deleted_at is null and confirmed_intake
 group by user_id, local_date;

create view public.daily_hydration_totals with (security_invoker = true) as
select user_id, local_date,
       sum(fluid_ml) as all_fluid_ml,
       sum(plain_water_ml) as plain_water_ml
from public.consumption_entries
where deleted_at is null and confirmed_intake and item_kind = 'beverage'
 group by user_id, local_date;

create view public.daily_micronutrient_totals with (security_invoker = true) as
select e.user_id, e.local_date, n.nutrient_code,
       sum(n.amount) as known_amount,
       count(*) as recorded_entries
from public.consumption_entries e
join public.consumption_nutrients n on n.user_id = e.user_id and n.entry_id = e.id
where e.deleted_at is null and n.deleted_at is null and e.confirmed_intake
 group by e.user_id, e.local_date, n.nutrient_code;

-- Included for convenient morning-only query. 7-day averages belong in app/SQL analytics.
create view public.morning_weight_entries with (security_invoker = true) as
select user_id, local_date, measured_at, weight_kg
from public.weight_entries
where deleted_at is null and period = 'morning';

revoke all on public.daily_nutrition_totals, public.daily_hydration_totals,
  public.daily_micronutrient_totals, public.morning_weight_entries from public, anon, authenticated;
grant select on public.daily_nutrition_totals, public.daily_hydration_totals,
  public.daily_micronutrient_totals, public.morning_weight_entries to authenticated;

-- All client uploads go into <auth.uid()>/<uuid>.<ext>, inside this private bucket.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('nutrition-private','nutrition-private',false,10485760,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif'])
on conflict (id) do nothing;
create policy nutrition_files_read on storage.objects for select to authenticated
  using (bucket_id = 'nutrition-private' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy nutrition_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'nutrition-private' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy nutrition_files_update on storage.objects for update to authenticated
  using (bucket_id = 'nutrition-private' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'nutrition-private' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy nutrition_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'nutrition-private' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Non-sensitive readiness signal for the signed-out app. No journal access.
create function public.nutritionai_status() returns text
language sql stable security invoker set search_path = '' as $$
  select case when to_regclass('public.consumption_entries') is not null
               and to_regclass('public.weight_entries') is not null
               and to_regclass('public.nutrients') is not null
              then 'nutritionai-v1' else 'incomplete' end;
$$;
revoke all on function public.nutritionai_status() from public, anon, authenticated;
grant execute on function public.nutritionai_status() to anon, authenticated;

commit;
