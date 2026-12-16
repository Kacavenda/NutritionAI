import { openDatabaseAsync } from 'expo-sqlite';
import { sqliteRepository } from '../repositories/sqliteRepository';
import type { NutritionRepository } from '../domain/models';

let pending: Promise<NutritionRepository> | undefined;
export function openRepository(): Promise<NutritionRepository> {
  pending ??= openDatabaseAsync('nutritionai-demo-v1.db').then(async (db) => {
    const repository = sqliteRepository(db);
    await repository.initialize();
    return repository;
  }).catch((error) => { pending = undefined; throw error; });
  return pending;
}
export const storageLabel = 'SQLite · na ovom uređaju';
