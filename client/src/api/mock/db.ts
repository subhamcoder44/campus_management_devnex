import { createSeedDatabase, type MockDatabase } from './seedData';

const STORAGE_KEY = 'sms_mock_db_v1';

/**
 * Loads the mock database from localStorage, seeding it on first run.
 */
export function getDb(): MockDatabase {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as MockDatabase;
    } catch {
      // Fall through to re-seed if localStorage data is corrupted
    }
  }

  const seeded = createSeedDatabase();
  saveDb(seeded);
  return seeded;
}

/**
 * Persists the current mock database state to localStorage.
 */
export function saveDb(db: MockDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

/**
 * Resets the mock database back to the deterministic initial seed state.
 */
export function resetDb(): MockDatabase {
  const seeded = createSeedDatabase();
  saveDb(seeded);
  return seeded;
}
