import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { journalRepository } from '../src/repositories/journalRepository';
import { type SqlDatabase } from '../src/repositories/sqliteRepository';
import { draftFor, buildEntry, EMPTY_GOALS, type JournalRepository } from '../src/domain/journal';
import { localDate, dailySummary } from '../src/domain/summary';
import { initialAIState } from '../src/ai/initialContext';
import { synchronize, type Transport, type Decision } from '../src/sync/engine';
import { type Action } from '../src/ai/models';

function adapter(db: DatabaseSync): SqlDatabase {
  const api: SqlDatabase = {
    async execAsync(sql) { db.exec(sql); },
    async runAsync(sql, ...params) { return db.prepare(sql).run(...params); },
    async getAllAsync<T>(sql: string, ...params: (string | number | null)[]) { return db.prepare(sql).all(...params) as T[]; },
    async withExclusiveTransactionAsync(task) {
      db.exec('BEGIN IMMEDIATE');
      try { await task(api); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  return api;
}

const owner = '11111111-1111-4111-8111-111111111111';
const hash = async (s: string) => createHash('sha256').update(s).digest('hex').slice(0,32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
const setup = async () => {
  const db = new DatabaseSync(':memory:');
  const repo = journalRepository(adapter(db));
  await repo.initialize();
  await repo.setMode('personal');
  await repo.applyAI({ type:'bind_owner',id:owner });
  return { db,repo };
};
const sync = (repo: JournalRepository, api: Transport, decision?: Decision) =>
  synchronize(repo,owner,api,hash,new AbortController().signal,decision);
const day = localDate();
const drink = () => buildEntry({ ...draftFor(undefined,day,'beverage'), title:'Test', quantity:'250',energy:'120' },randomUUID());

test('no outbound data in demo, after abort, or for another owner',async () => {
  const {repo,db} = await setup();
  let calls = 0;
  const api: Transport = { pull:async () => { calls++; return []; },push: async () => { calls++; return []; } };
  await assert.rejects(synchronize(repo,randomUUID(),api,hash,new AbortController().signal),/unauthorized/);
  await assert.rejects(synchronize(repo,owner,api,hash,AbortSignal.abort()),/cancelled/);
  await repo.setMode('demo');
  await assert.rejects(sync(repo,api),/unauthorized/);
  assert.equal(calls,0);
  db.close();
});

test('invalid data and writes while offline cannot overwrite or acknowledge local edits',async () => {
  const {repo,db} = await setup();
  const row=drink();
  await repo.save(row,randomUUID(),0);
  const api: Transport = { pull:async () => [],push:async () => { throw new Error('offline'); } };
  await assert.rejects(sync(repo,api),/offline/);
  await assert.rejects(sync(repo,{ ...api, pull:async()=>[{ kind:'food',item_id:row.id,rev:1,body:{...row,unsafe:1} }] }));
  assert.equal((await repo.syncSnapshot()).checkpoint,null);
  await assert.rejects(sync(repo,{ ...api, push:async changes => {
    await repo.setGoals({ ...EMPTY_GOALS, energy:2200 });
    return [{operation_id:changes[0].operation_id,rev:1}];
  } }),/retry/);
  assert.equal((await repo.read()).goals.energy,2200);
  assert.equal(db.prepare("select count(*) as n from sync_outbox where status='pending'").get()?.n,1);
  db.close();
});

// An isolated PostgreSQL runtime can be installed under node_modules/.db-test for integration checks.
const moduleName = process.env.NUTRITIONAI_TEST_PGLITE;
test('two SQLite journals and real PostgreSQL RPCs: owner, retries, paging, projections, edits, conflicts, tombstones and AI history',
 {skip:!moduleName},async () => {
  const { PGlite } = await import(moduleName!);
  const db = new PGlite();
  const a=await setup(), b=await setup();
  try {
    await db.exec(`
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
grant usage on schema auth, storage to anon,authenticated;
grant all on storage.objects to authenticated;
alter table storage.objects enable row level security;
alter default privileges in schema public grant all on tables to authenticated,anon;
`);
await db.exec(readFileSync('supabase/migrations/202610140001_initial_schema.sql','utf8').replace('create extension if not exists pgcrypto;', ''));
await db.exec(readFileSync('supabase/tests/initial_rls.sql','utf8'));
await db.exec("insert into auth.users values ('11111111-1111-4111-8111-111111111111')");
await db.exec(readFileSync('supabase/migrations/202612160001_private_journal_sync.sql','utf8'));
await db.exec(readFileSync('supabase/tests/sync.sql','utf8'));

    await db.exec("set role authenticated; set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';");
    const query=async (sql:string,params:unknown[]=[]) => (await db.query(sql,params)).rows[0]?.v;
    const api: Transport = {
      pull: cursor => query('select public.nutritionai_pull($1,$2) v',[owner,cursor]),
      push: changes => query('select public.nutritionai_push($1,$2) v',[owner,JSON.stringify(changes)]),
    };
    const add = async (action:Action, text:string) => {
      const id=randomUUID(),now=new Date().toISOString();
      await a.repo.applyAI({type:'start_turn',id,text,now});
      await a.repo.applyAI({type:'receive',id,now,ids:[randomUUID()],response:{requestId:id,sources:[],webUsed:false,
        reply:{actions:[action],message:'Test',recommendation:'',recommendation_basis:'current_context',
          clarification:null,proactiveInsight:null,research:null}}});
    };
    await add({type:'add_weight',payload:{date:day,weight_kg:80,period:'morning',evidence:'Jutros 80 kg'}},'Jutros 80 kg');
    await add({type:'add_symptom',payload:{date:day,category:'fatigue',original_text:'Umor'}},'Umor');
    await a.repo.applyAI({type:'profile',profile:{...initialAIState().profile, sport:'Test'}});
    await a.repo.setGoals({...EMPTY_GOALS,energy:2000});
    const first=drink();
    await a.repo.save(first,randomUUID(),0);
    await assert.rejects(sync(a.repo,{...api,push:async changes=>{await api.push(changes); throw new Error('lost response');}}),/lost response/);
    await sync(a.repo,api);
    await sync(b.repo,api);
    const restored=await b.repo.read();
    assert.equal(restored.weights[0].period,'morning');
    assert.equal(restored.symptoms[0].category,'fatigue');
    assert.equal(restored.ai.profile.sport,'Test');
    assert.equal(restored.ai.turns.length,2);
    assert.equal(restored.goals.energy,2000);
    assert.equal(dailySummary(restored.entries,day).fluidMl,250);
    assert.equal(Number(await query('select known_energy_kcal v from public.daily_nutrition_totals')),120);
    assert.equal(Number(await query('select all_fluid_ml v from public.daily_hydration_totals')),250);
    assert.equal(Number(await query('select count(*) v from public.morning_weight_entries')),1);
    assert.equal(Number(await query('select count(*) v from public.symptom_entries')),1);
    const edit = async (repo:JournalRepository, title:string) => repo.save(
      buildEntry({...draftFor(first),title},first.id,new Date(),first),randomUUID(),1);
    await edit(a.repo,'A'); await edit(b.repo,'B');
    await a.repo.setGoals({...EMPTY_GOALS,energy:2100});
    await b.repo.setGoals({...EMPTY_GOALS,energy:2200});
    await sync(a.repo,api);
    const one=(await sync(b.repo,api)).conflict!;
    assert.equal(one.cloud.body.title,'A');
    const two=(await sync(b.repo,api,{...one,keep:'device'})).conflict!;
    assert.equal(two.cloud.body.energy,2100);
    await sync(b.repo,api,{...two,keep:'cloud'});
    await sync(a.repo,api);
    assert.equal((await b.repo.read()).goals.energy,2100);
    const saved=(await a.repo.read()).entries[0];
    assert.equal(saved.title,'B');
    await a.repo.save({...saved,deleted_at:new Date().toISOString(),local_revision:3},randomUUID(),2);
    for(let i=0;i<53;i++) await a.repo.save(drink(),randomUUID(),0);
    await sync(a.repo,api); await sync(b.repo,api);
    const rows=(await b.repo.read()).entries;
    assert.equal(rows.length,54);
    assert.ok(rows.find(r=>r.id===first.id)?.deleted_at);
    assert.equal(dailySummary(rows,day).count,53);
    assert.equal(Number(await query('select known_energy_kcal v from public.daily_nutrition_totals')),53*120);
    await sync(a.repo,api); await sync(b.repo,api);
    assert.equal(Number(await query('select count(*) v from public.consumption_entries')),54);

    // A single assistant action must survive a lost acknowledgement without double counting.
    const text = 'Popio sam 300 ml vode.';
    await add({ type:'add_beverage', payload: {
      title:'Voda', date:day, quantity:300, unit:'ml', meal:null, plain_water:true,
      nutrients:{energy_kcal:0,protein_g:0,carbs_g:0,fat_g:0,potassium_mg:null,sodium_mg:null,magnesium_mg:null},
      source_type:'ai_estimate',source_id:null,source_url:null,confidence:1,
      quantity_source:'explicit',evidence:text,preparation:'not_applicable',
    } }, text);
    await assert.rejects(sync(a.repo,{...api,push:async changes=>{await api.push(changes); throw new Error('lost response');}}),/lost response/);
    await sync(a.repo,api); await sync(b.repo,api);
    const onB = await b.repo.read();
    const turn = onB.ai.turns.find(t => t.userText === text)!;
    assert.equal(turn.receipts[0].status,'applied');
    assert.equal(dailySummary(onB.entries,day).fluidMl,53*250+300);
    assert.equal(Number(await query('select plain_water_ml v from public.daily_hydration_totals')),300);
    assert.equal(Number(await query('select known_energy_kcal v from public.daily_nutrition_totals')),53*120);
    await b.repo.applyAI({type:'resolve',decision:'undo',turnId:turn.id,actionId:turn.receipts[0].id,now:new Date().toISOString()});
    await sync(b.repo,api); await sync(a.repo,api);
    const onA = await a.repo.read();
    assert.equal(onA.ai.turns.find(t => t.id === turn.id)!.receipts[0].status,'undone');
    assert.equal(dailySummary(onA.entries,day).fluidMl,53*250);
    assert.equal(Number(await query('select plain_water_ml v from public.daily_hydration_totals')),0);
  } finally { a.db.close(); b.db.close(); await db.close(); }
});
