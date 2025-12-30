import { drizzle } from 'drizzle-orm/bun-sqlite';
import { Database } from 'bun:sqlite';
import * as schema from './schema';

const DATABASE_URL = process.env.DATABASE_URL || './data/claude-manager.db';

// Crear directorio data si no existe
import { mkdirSync } from 'fs';
import { dirname } from 'path';
mkdirSync(dirname(DATABASE_URL), { recursive: true });

const sqlite = new Database(DATABASE_URL);
sqlite.exec('PRAGMA journal_mode = WAL');

export const db = drizzle(sqlite, { schema });

// Inicializar tablas
export async function initDb() {
  // Drizzle ORM no ejecuta migrations automáticamente en producción
  // Por ahora, usaremos SQL directo para el MVP
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      totp_secret TEXT,
      totp_enabled INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      path TEXT NOT NULL,
      git_url TEXT,
      description TEXT,
      claude_md TEXT,
      settings TEXT,
      created_at INTEGER DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER DEFAULT (strftime('%s', 'now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id),
      name TEXT,
      claude_session_id TEXT,
      status TEXT NOT NULL DEFAULT 'idle',
      permission_mode TEXT NOT NULL DEFAULT 'plan',
      allowed_tools TEXT,
      pid INTEGER,
      created_at INTEGER DEFAULT (strftime('%s', 'now')),
      last_activity INTEGER
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      type TEXT NOT NULL,
      content TEXT NOT NULL,
      cost_usd REAL,
      tokens_used INTEGER,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );

    CREATE TABLE IF NOT EXISTS plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      approved_at INTEGER,
      executed_at INTEGER,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );

    CREATE TABLE IF NOT EXISTS task_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      prompt TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );
  `);

  console.log('✅ Database initialized');
}
