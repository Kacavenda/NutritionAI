-- Run only against a disposable local database after the initial migration.
begin;
insert into auth.users (id) values
('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');

set local role anon;
do $$
begin
  if public.nutritionai_status() is distinct from 'nutritionai-v1' then raise exception 'Missing schema'; end if;
  begin
    perform 1 from public.consumption_entries;
    raise exception 'Anonymous journal access';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
insert into public.consumption_entries(user_id,local_date,item_kind,title,quantity,quantity_unit,fluid_ml,energy_kcal)
values(auth.uid(),current_date,'beverage','Test',250,'ml',250,120);
insert into public.weight_entries(user_id,local_date,period,weight_kg) values
(auth.uid(),current_date,'morning',80),(auth.uid(),current_date,'night',81),(auth.uid(),current_date,'unknown',82);
insert into storage.objects(bucket_id,name) values ('nutrition-private',auth.uid()::text||'/test.png');
insert into public.goals(user_id,valid_from,daily_energy_goal_kcal) values(auth.uid(),current_date,2300);
update public.goals set daily_energy_goal_kcal = 2400 where user_id = auth.uid() and revision = 1;
do $$
begin
  update public.goals set daily_energy_goal_kcal = 2000 where user_id = auth.uid() and revision = 1;
  if found or (select daily_energy_goal_kcal from public.goals) is distinct from 2400 then
    raise exception 'A stale goal update was accepted';
  end if;
end $$;
update public.consumption_entries set notes = 'revision test';
do $$
begin
  if (select count(*) from public.nutrients) <> 36
     or (select revision from public.consumption_entries) is distinct from 2
     or (select known_energy_kcal from public.daily_nutrition_totals) is distinct from 120
     or (select all_fluid_ml from public.daily_hydration_totals) is distinct from 250
     or (select weight_kg from public.morning_weight_entries) is distinct from 80
     or (select count(*) from storage.objects where bucket_id = 'nutrition-private') <> 1
     then raise exception 'Incorrect user data or aggregate'; end if;
  if has_table_privilege('public.weight_entries','truncate')
     or has_table_privilege('public.consumption_entries','delete')
     or has_table_privilege('public.ai_pending_actions','insert')
     or has_table_privilege('public.nutrients','update')
     then raise exception 'Unexpected permission'; end if;
end $$;

set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
do $$
begin
  if exists(select from public.goals)
    or exists(select from public.daily_nutrition_totals)
    or exists(select from public.morning_weight_entries)
    or exists(select from public.weight_entries)
    or exists(select from public.consumption_entries)
    or exists(select from storage.objects where bucket_id = 'nutrition-private')
    then raise exception 'Cross-account read'; end if;
  update public.weight_entries set weight_kg = 100;
  if found then raise exception 'Cross-account update'; end if;
  begin
    insert into public.profiles(user_id) values ('11111111-1111-4111-8111-111111111111');
    raise exception 'Impersonation allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id,name) values ('nutrition-private','11111111-1111-4111-8111-111111111111/test2.png');
    raise exception 'Cross-account media upload';
  exception when insufficient_privilege then null;
  end;
  insert into public.profiles(user_id) values(auth.uid());
  begin
    update public.profiles set user_id = '11111111-1111-4111-8111-111111111111';
    raise exception 'Reassignment allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
