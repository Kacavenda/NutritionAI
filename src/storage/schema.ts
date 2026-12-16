// Isolated demo database. Production ownership/auth and transactional outbox come in a later iteration.
export const SCHEMA_VERSION = 1;
export const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS weight_entries (
  id TEXT PRIMARY KEY, local_date TEXT NOT NULL, measured_at TEXT NOT NULL,
  period TEXT NOT NULL CHECK(period IN ('morning','night','unknown')),
  weight_kg REAL NOT NULL CHECK(weight_kg > 0 AND weight_kg < 500), deleted_at TEXT
);
CREATE TABLE IF NOT EXISTS consumption_entries (
  id TEXT PRIMARY KEY, local_date TEXT NOT NULL, occurred_at TEXT NOT NULL, title TEXT NOT NULL,
  item_kind TEXT NOT NULL CHECK(item_kind IN ('food','beverage','supplement')),
  energy_kcal REAL CHECK(energy_kcal >= 0), protein_g REAL CHECK(protein_g >= 0),
  carbs_g REAL CHECK(carbs_g >= 0), fat_g REAL CHECK(fat_g >= 0),
  fluid_ml REAL NOT NULL DEFAULT 0 CHECK(fluid_ml >= 0),
  plain_water_ml REAL NOT NULL DEFAULT 0 CHECK(plain_water_ml >= 0 AND plain_water_ml <= fluid_ml),
  confirmed_intake INTEGER NOT NULL CHECK(confirmed_intake IN (0,1)), deleted_at TEXT,
  CHECK((item_kind = 'beverage' AND fluid_ml > 0) OR (item_kind <> 'beverage' AND fluid_ml = 0 AND plain_water_ml = 0))
);
CREATE INDEX IF NOT EXISTS consumption_day ON consumption_entries(local_date);
CREATE INDEX IF NOT EXISTS morning_day ON weight_entries(local_date) WHERE period = 'morning' AND deleted_at IS NULL;
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
PRAGMA user_version = 1;
`;
