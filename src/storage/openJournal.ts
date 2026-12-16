import { openDatabaseAsync } from 'expo-sqlite';
import { journalRepository } from '../repositories/journalRepository';
import type { JournalRepository } from '../domain/journal';
import { randomUUID } from 'expo-crypto';
let pending: Promise<JournalRepository> | undefined;
export function openJournal(): Promise<JournalRepository> {
  pending ??= openDatabaseAsync('nutritionai-personal-v1.db').then(async (db) => {
    const repo = journalRepository(db, randomUUID); await repo.initialize(); return repo;
  }).catch((error) => { pending = undefined; throw error; });
  return pending;
}
