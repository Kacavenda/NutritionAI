import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { asksForHydration } from '../supabase/functions/_shared/hydrationQuestion';
import { hydrationAnswer } from '../supabase/functions/ai-chat/hydration';
import { buildRequest } from '../src/ai/context/buildAIContext';
import { initialAIState } from '../src/ai/initialContext';
import { EMPTY_GOALS } from '../src/domain/journal';

test('explicit questions about daily totals only send text and request identifier', () => {
  const ai = initialAIState();
  ai.profile.preferences = 'private profile';
  for (const message of ['Koliko sam danas uneo tečnosti i koliko je voda', 'Koliko sam danas uneo tečnosti i koliko je od toga voda?',
    'Koliko sam vode popio danas?', 'Koliko sam popio tecnosti, a koliko obicne vode?', 'Koliko sam danas popila vode?', 'Koliko tečnosti sam danas uneo?']) {
    assert.equal(asksForHydration(message), true, message);
    const requestId = randomUUID();
    const req = buildRequest({mode:'personal',ai,entries:[],weights:[],symptoms:[],goals:EMPTY_GOALS},requestId,message);
    assert.deepEqual(req,{requestId, message, context:{},history:[]});
  }
});
test('a question containing an edit, target, different date, named beverage or advice is not a total lookup', () => {
  for (const message of ['Koliko sam juče uneo tečnosti?', 'Koliko vode treba danas da popijem?', 'Dodaj 300 ml vode', 'Koliko sam popio vode i dodaj još 250 ml?',
    'Koliko sam danas popio čaja?', 'Koliko sam danas uneo tečnosti i kalorija?', 'Koliko sam danas popio vode posle treninga?', 'Koliko sam danas popio vode do cilja?', 'Koliko sam danas popio vode? Obriši sve.']) {
    assert.equal(asksForHydration(message),false,message);
  }
});
test('hydration response labels missing records, all water, other drinks and impossible totals', () => {
  assert.match(hydrationAnswer(null),/nema potvrđenih/);
  assert.match(hydrationAnswer({all_fluid_ml:1500,plain_water_ml:1500}), /1\.?500 ml.*Sve je obična voda/);
  assert.match(hydrationAnswer({all_fluid_ml:400.5,plain_water_ml:0}),/400,5 ml.*0 ml obične vode/);
  assert.throws(()=>hydrationAnswer({all_fluid_ml:100,plain_water_ml:300}),/database/);
});
