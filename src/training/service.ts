import { Platform } from 'react-native';
import { sessionStorage } from '../config/sessionStorage';
import { fileKey, firstAddress, type Payload } from './live';
import type { ResetPayload } from './reset';
import type { Block } from './model';

const deviceKey = 'training-sheets-v1';
const messages: Record<string, string> = {
  auth: 'Proveri kod za uparivanje ili ponovo upari telefon.',
  disabled: 'Ponovo uključi upis za ovaj blok.',
  mapping: 'Red ili raspored tabele se promenio. Proveri plan.',
  formula: 'Polje sadrži formulu. Upis je zaustavljen.',
  conflict: 'Rezultat u tabeli je drugačiji. Proveri ga pre izmene.',
  access: 'Proveri dozvolu za uređivanje i podešavanje Google servisa.',
  busy: 'Servis je zauzet. Pokušaj ponovo.',
  verify: 'Proveri tabelu. Google nije potvrdio sve vrednosti.',
};
async function post(url: string, body: object) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(url))
    throw Error('Proveri adresu NutritionAI servisa.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let reply;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    reply = await r.json();
  } catch {
    throw Error('Nema potvrde od Google-a. Proveri vezu i tabelu.');
  } finally {
    clearTimeout(timer);
  }
  if (reply?.ok !== true) throw Error(messages[reply?.code] ?? 'Google nije potvrdio zahtev.');
  return reply;
}
export async function pair(url: string, code: string) {
  if (Platform.OS === 'web') throw Error('Za uparivanje koristi telefon.');
  const reply = await post(url, { action: 'pair', code: code.toLowerCase().trim() });
  if (!/^[a-f0-9-]{72}$/i.test(reply.token)) throw Error('Uparivanje nije potvrđeno.');
  await sessionStorage.setItem(deviceKey, JSON.stringify({ url, token: reply.token }));
}
export async function paired() {
  return Platform.OS !== 'web' && !!(await sessionStorage.getItem(deviceKey));
}
async function request(block: Block, action: 'enable' | 'disable' | 'write' | 'reset', payload: object) {
  if (Platform.OS === 'web') throw Error('Upis se uključuje na telefonu.');
  const raw = await sessionStorage.getItem(deviceKey);
  const key = fileKey(block);
  if (!raw || !key.startsWith('google/')) throw Error('Prvo upari telefon sa Google servisom.');
  const { url, token } = JSON.parse(raw);
  return post(url, { ...payload, action, id: key.slice(7), token, grant: block.grant });
}
export async function permission(block: Block, enable: boolean) {
  if (!enable) {
    await request(block, 'disable', {});
    return undefined;
  }
  const r = await request(block, 'enable', firstAddress(block));
  if (!/^[a-f0-9-]{36}$/i.test(r.grant)) throw Error('Dozvola nije potvrđena.');
  return r.grant as string;
}
export async function writeResult(block: Block, payload: Payload) {
  const r = await request(block, 'write', payload);
  if (
    'google/' + r.id !== fileKey(block) ||
    r.sheet !== payload.sheet ||
    r.row !== payload.row ||
    r.kind !== payload.kind
  )
    throw Error('Google nije potvrdio odgovarajući red.');
  if (payload.kind !== 'set') return 'Google je potvrdio komentar u „Klijent“.';
  if (!payload.mirrorLoad || r.loadStatus === 'preserved')
    return 'Serija je upisana u „Klijent“. Plan je sačuvan.';
  if (r.loadStatus === 'confirmed') return 'Upisano u „Klijent“ i „Trener → LOAD“.';
  if (r.loadStatus === 'formula') return 'Upisano u „Klijent“. LOAD sadrži formulu i ostaje nepromenjen.';
  return 'Potvrđen je samo „Klijent“. Proveri verziju Google servisa za LOAD.';
}
export async function resetResults(block: Block, payload: ResetPayload): Promise<number[]> {
  const r = await request(block, 'reset', payload);
  if (
    r.action !== 'reset' ||
    'google/' + r.id !== fileKey(block) ||
    r.sheet !== payload.sheet ||
    r.header !== payload.header ||
    r.workout !== payload.workout ||
    !Array.isArray(r.loads) ||
    !r.loads.every((row: unknown) => payload.entries.some((e) => e.kind === 'set' && e.row === row))
  )
    throw Error('Google nije potvrdio resetovanje tog treninga.');
  return r.loads;
}
