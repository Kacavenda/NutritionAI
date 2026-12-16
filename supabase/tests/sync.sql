-- Disposable local database only. Owner fixture ...1111 is enrolled before applying migration 002.
begin;
insert into auth.users(id) values('22222222-2222-4222-8222-222222222222');
set local role authenticated;
set local request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$
declare op jsonb; ack jsonb; uid uuid:=auth.uid();
begin
  op:=jsonb_build_array(jsonb_build_object('operation_id',gen_random_uuid(),'kind','goals','item_id','current',
    'body',jsonb_build_object('energy',2300,'protein',null,'carbs',null,'fat',null,'fluids',null),'base',0));
  ack:=public.nutritionai_push(uid,op);
  if ack is distinct from public.nutritionai_push(uid,op) then raise exception 'Retry mismatch'; end if;
  if (select daily_energy_goal_kcal from public.goals) is distinct from 2300 then raise exception 'Missing projection'; end if;
  begin
    perform public.nutritionai_push(uid,jsonb_set(op,'{0,operation_id}',to_jsonb(gen_random_uuid())));
    raise exception 'Stale revision accepted';
  exception when serialization_failure then null;
  end;
  if jsonb_array_length(public.nutritionai_pull(uid,0))<>1 then raise exception 'Cursor'; end if;
  begin
    perform public.nutritionai_pull('22222222-2222-4222-8222-222222222222',0);
    raise exception 'Owner substitution';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$
begin
  if exists (select from public.nutrients) or exists (select from public.goals) then raise exception 'Unauthorized read'; end if;
  begin
    perform public.nutritionai_pull(auth.uid(),0);
    raise exception 'Other account read';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.nutritionai_push(auth.uid(),'[]');
    raise exception 'Other account write';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.profiles(user_id) values(auth.uid());
    raise exception 'Other account profile';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role anon;
do $$
begin
  if has_function_privilege('public.nutritionai_pull(uuid,bigint)','execute')
    or has_function_privilege('public.nutritionai_push(uuid,jsonb)','execute')
    then raise exception 'Public functions'; end if;
end $$;
rollback;
