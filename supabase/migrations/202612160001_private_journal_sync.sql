-- NutritionAI private installation. Apply after 001 with exactly one existing owner account.
begin;
create schema nutritionai_private;
revoke all on schema nutritionai_private from public, anon, authenticated;
create table nutritionai_private.owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid unique not null references auth.users(id) on delete cascade,
  cursor_id bigint not null default 0
);
do $$
begin
  if (select count(*) from auth.users) <> 1 then raise exception 'Expected one existing NutritionAI account'; end if;
  insert into nutritionai_private.owner (user_id) select id from auth.users;
end $$;

create function nutritionai_private.is_owner() returns boolean language sql stable
security definer set search_path = '' as $$
  select exists(select 1 from nutritionai_private.owner where user_id = auth.uid())
$$;
revoke all on function nutritionai_private.is_owner() from public,anon;
grant usage on schema nutritionai_private to authenticated;
grant execute on function nutritionai_private.is_owner() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles','goals','food_products','food_product_nutrients','meal_groups',
    'supplement_routines','supplement_routine_nutrients','consumption_entries','consumption_nutrients',
    'saved_meals','saved_meal_items','weight_entries','user_highlighted_nutrients','symptom_entries',
    'ai_conversations','ai_messages','ai_memory_items','ai_pending_actions','media_assets','nutrients']
  loop
    execute format('create policy nutritionai_only_owner on public.%I as restrictive for all to authenticated
      using ((select nutritionai_private.is_owner())) with check ((select nutritionai_private.is_owner()))',t);
  end loop;
end $$;
create policy nutritionai_owner_storage on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'nutrition-private' or (select nutritionai_private.is_owner()))
  with check (bucket_id <> 'nutrition-private' or (select nutritionai_private.is_owner()));

-- Full-fidelity per-record state, including tombstones and undo receipts.
-- The owner row lock serializes cursor allocation and commit order, including concurrent devices.
create table nutritionai_private.journal (
  user_id uuid not null references nutritionai_private.owner(user_id) on delete cascade,
  kind text not null check (kind in ('food','weight','symptom','goals','profile','turn','memory','insight')),
  item_id text not null,
  rev bigint not null,
  body jsonb not null,
  updated_at timestamptz not null default now(),
  primary key(user_id,kind,item_id), unique(user_id,rev)
);
create table nutritionai_private.receipts (
  user_id uuid not null references nutritionai_private.owner(user_id) on delete cascade,
  operation_id uuid not null,
  fingerprint text not null,
  rev bigint not null,
  primary key(user_id,operation_id)
);
revoke all on all tables in schema nutritionai_private from public,anon,authenticated;
alter table nutritionai_private.owner enable row level security;
alter table nutritionai_private.journal enable row level security;
alter table nutritionai_private.receipts enable row level security;

-- No competing legacy client writes to the relational projections.
revoke insert, update on public.goals,public.consumption_entries,public.weight_entries,public.symptom_entries,
  public.consumption_nutrients from authenticated;

-- Import targets saved by the previous client. No client identifiers or measurements in the SQL file.
insert into nutritionai_private.journal(user_id,kind,item_id,rev,body)
select user_id,'goals','current',1,jsonb_build_object('energy',daily_energy_goal_kcal,'protein',target_protein_g,
  'carbs',target_carbs_g,'fat',target_fat_g,'fluids',fluid_goal_ml)
from public.goals where valid_from <= (now() at time zone 'Europe/Belgrade')::date
order by valid_from desc limit 1;
update nutritionai_private.owner set cursor_id = (select coalesce(max(rev),0) from nutritionai_private.journal);

-- Mirror the journal into the existing typed tables for summaries and reporting.
create function nutritionai_private.project_row(u uuid,k text,i text,b jsonb) returns void
language plpgsql set search_path = '' as $$
declare n text;
begin
  if k = 'food' then
    insert into public.consumption_entries(id,user_id,occurred_at,local_date,item_kind,title,quantity,quantity_unit,
      fluid_ml,plain_water_ml,energy_kcal,protein_g,carbs_g,fat_g,evidence,entry_origin,confirmed_intake,
      created_at,deleted_at,notes)
    values(i::uuid,u,(b->>'occurred_at')::timestamptz,(b->>'local_date')::date,b->>'item_kind',b->>'title',
      (b->>'quantity')::numeric,case when b->>'unit'='portion' then 'serving' else b->>'unit' end,
      (b->>'fluid_ml')::numeric,(b->>'plain_water_ml')::numeric,(b->>'energy_kcal')::numeric,
      (b->>'protein_g')::numeric,(b->>'carbs_g')::numeric,(b->>'fat_g')::numeric,
      case b->>'source' when 'label' then 'label' when 'water' then 'user_entered' else 'estimated' end,
      case when b->'ai_metadata'->>'action_id' is null then 'manual' else 'ai_confirmed' end,
      (b->>'confirmed_intake')::int=1,(b->>'created_at')::timestamptz,(b->>'deleted_at')::timestamptz,b->>'meal_label')
    on conflict(user_id,id) do update set
      (occurred_at,local_date,item_kind,title,quantity,quantity_unit,fluid_ml,plain_water_ml,energy_kcal,
       protein_g,carbs_g,fat_g,evidence,entry_origin,confirmed_intake,deleted_at,notes) =
      (excluded.occurred_at,excluded.local_date,excluded.item_kind,excluded.title,excluded.quantity,
       excluded.quantity_unit,excluded.fluid_ml,excluded.plain_water_ml,excluded.energy_kcal,excluded.protein_g,
       excluded.carbs_g,excluded.fat_g,excluded.evidence,excluded.entry_origin,excluded.confirmed_intake,excluded.deleted_at,excluded.notes);
    foreach n in array array['potassium','sodium','magnesium'] loop
      if b->'ai_metadata'->>(n||'_mg') is not null then
        insert into public.consumption_nutrients(user_id,entry_id,nutrient_code,amount,evidence,deleted_at)
        values(u,i::uuid,n,(b->'ai_metadata'->>(n||'_mg'))::numeric,'label',(b->>'deleted_at')::timestamptz)
        on conflict(user_id,entry_id,nutrient_code) do update set amount=excluded.amount,deleted_at=excluded.deleted_at;
      else
        update public.consumption_nutrients set deleted_at=now()
          where user_id=u and entry_id=i::uuid and nutrient_code=n and deleted_at is null;
      end if;
    end loop;
  elsif k='weight' then
    insert into public.weight_entries(id,user_id,measured_at,local_date,period,weight_kg,notes,created_at,deleted_at)
    values(i::uuid,u,(b->>'measured_at')::timestamptz,(b->>'local_date')::date,b->>'period',
      (b->>'weight_kg')::numeric,b->>'original_text',(b->>'created_at')::timestamptz,(b->>'deleted_at')::timestamptz)
    on conflict(user_id,id) do update set (measured_at,local_date,period,weight_kg,notes,deleted_at)=
      (excluded.measured_at,excluded.local_date,excluded.period,excluded.weight_kg,excluded.notes,excluded.deleted_at);
  elsif k='symptom' then
    insert into public.symptom_entries(id,user_id,occurred_at,local_date,kind,details,created_at,deleted_at)
    values(i::uuid,u,(b->>'created_at')::timestamptz,(b->>'local_date')::date,b->>'category',b->>'original_text',
      (b->>'created_at')::timestamptz,(b->>'deleted_at')::timestamptz)
    on conflict(user_id,id) do update set (local_date,kind,details,deleted_at)=
      (excluded.local_date,excluded.kind,excluded.details,excluded.deleted_at);
  elsif k='goals' then
    insert into public.goals(user_id,valid_from,daily_energy_goal_kcal,target_protein_g,target_carbs_g,target_fat_g,fluid_goal_ml)
    values(u,(now() at time zone 'Europe/Belgrade')::date,(b->>'energy')::numeric,(b->>'protein')::numeric,
      (b->>'carbs')::numeric,(b->>'fat')::numeric,(b->>'fluids')::numeric)
    on conflict(user_id,valid_from) do update set (daily_energy_goal_kcal,target_protein_g,target_carbs_g,target_fat_g,fluid_goal_ml)=
      (excluded.daily_energy_goal_kcal,excluded.target_protein_g,excluded.target_carbs_g,excluded.target_fat_g,excluded.fluid_goal_ml);
  end if;
end $$;
revoke all on function nutritionai_private.project_row(uuid,text,text,jsonb) from public,anon,authenticated;

create function public.nutritionai_pull(p_owner uuid, p_after bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_owner is null or p_owner is distinct from auth.uid() or not nutritionai_private.is_owner()
    then raise exception 'Private account required' using errcode='42501'; end if;
  if p_after is null or p_after<0 then raise exception 'Invalid cursor'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r) order by rev),'[]'::jsonb) from (
    select kind,item_id,rev,body from nutritionai_private.journal
    where user_id=p_owner and rev>p_after order by rev limit 50
  ) r);
end $$;

create function public.nutritionai_push(p_owner uuid, p_changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb; k text; i text; b jsonb; previous bigint; seq bigint; op uuid; fp text;
  old nutritionai_private.receipts%rowtype; result jsonb := '[]'::jsonb;
begin
  if p_owner is null or p_owner is distinct from auth.uid() or not nutritionai_private.is_owner()
    then raise exception 'Private account required' using errcode='42501'; end if;
  if p_changes is null or jsonb_typeof(p_changes)<>'array' or jsonb_array_length(p_changes) not between 1 and 25
    then raise exception 'Invalid sync batch'; end if;
  select cursor_id into strict seq from nutritionai_private.owner where user_id=p_owner for update;
  for x in select * from jsonb_array_elements(p_changes) loop
    k:=x->>'kind'; i:=x->>'item_id'; b:=x->'body'; op:=(x->>'operation_id')::uuid;
    fp:=encode(sha256(convert_to(x::text,'UTF8')),'hex');
    select * into old from nutritionai_private.receipts where user_id=p_owner and operation_id=op;
    if found then
      if old.fingerprint<>fp then raise exception 'Operation mismatch'; end if;
      result:=result||jsonb_build_array(jsonb_build_object('operation_id',op,'rev',old.rev));
      continue;
    end if;
    if k is null or i is null or op is null or b is null or jsonb_typeof(b)<>'object'
      or (b ? 'user_id') or (b ? 'ownerId') or (x->>'base') is null or length(b::text)>1500000
      then raise exception 'Invalid journal item'; end if;
    if k in ('goals','profile') then
      if i<>'current' or (k='goals' and not b ?& array['energy','protein','carbs','fat','fluids'])
         or (k='profile' and not b ?& array['revision','aliases','supplement','verified_labels','preferences'])
        then raise exception 'Invalid settings'; end if;
    elsif i is distinct from b->>'id' or i::uuid is null
      or (k in ('food','weight','symptom') and not b ?& array['local_date','local_revision','created_at','updated_at','deleted_at'])
      or (k='turn' and not b ?& array['userText','createdAt','receipts','status'])
      or (k='memory' and not (b ? 'removed' or b ?& array['text','evidence','confirmed_at']))
      or (k='insight' and not b ?& array['text','createdAt','status'])
      then raise exception 'Invalid record'; end if;
    select rev into previous from nutritionai_private.journal where user_id=p_owner and kind=k and item_id=i;
    if coalesce(previous,0)<>(x->>'base')::bigint then
      raise exception 'Journal changed' using errcode='40001';
    end if;
    seq:=seq+1;
    insert into nutritionai_private.journal(user_id,kind,item_id,rev,body) values(p_owner,k,i,seq,b)
    on conflict(user_id,kind,item_id) do update set rev=excluded.rev,body=excluded.body,updated_at=now();
    perform nutritionai_private.project_row(p_owner,k,i,b);
    insert into nutritionai_private.receipts values(p_owner,op,fp,seq);
    result:=result||jsonb_build_array(jsonb_build_object('operation_id',op,'rev',seq));
  end loop;
  update nutritionai_private.owner set cursor_id=seq where user_id=p_owner;
  return result;
end $$;

revoke all on function public.nutritionai_push(uuid,jsonb),public.nutritionai_pull(uuid,bigint) from public,anon,authenticated;
grant execute on function public.nutritionai_push(uuid,jsonb),public.nutritionai_pull(uuid,bigint) to authenticated;
notify pgrst, 'reload schema';
commit;
