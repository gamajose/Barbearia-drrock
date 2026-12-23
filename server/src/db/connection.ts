import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from './schema.js';
import { randomToken } from '../utils/crypto.js';

export type DbInstance = DatabaseSync;

let activeDb: DatabaseSync | null = null;
let activeDbPath = '';

export function initDatabase(dbFilePath: string): DatabaseSync {
  const dir = path.dirname(dbFilePath);
  if (dbFilePath !== ':memory:' && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbFilePath);
  db.exec(SCHEMA_SQL);

  ensureDefaultSettings(db);

  activeDb = db;
  activeDbPath = dbFilePath;
  return db;
}

export function getDb(): DatabaseSync {
  if (!activeDb) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return activeDb;
}

export function getDbPath(): string {
  return activeDbPath;
}

export function closeDatabase(): void {
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
}

export function getSetting(db: DatabaseSync, key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setSetting(db: DatabaseSync, key: string, value: string): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, now);
}

export function getAllSettings(db: DatabaseSync): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

function ensureDefaultSettings(db: DatabaseSync): void {
  const defaults: Record<string, string> = {
    business_name: 'Barbearia Dr. Rock',
    setup_completed: 'false',
    public_base_url: '',
    tunnel_mode: 'quick',
    tunnel_token: '',
    tunnel_autostart: 'false',
    whatsapp_mode: 'baileys',
    evolution_url: '',
    evolution_api_key: '',
    evolution_instance: '',
    reminder_hours_before: '2',
    currency: 'BRL',
    timezone: 'America/Sao_Paulo',
    jwt_secret: randomToken(32),
    global_ical_token: randomToken(24),
  };

  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`
  );
  for (const [k, v] of Object.entries(defaults)) {
    stmt.run(k, v, now);
  }
}
