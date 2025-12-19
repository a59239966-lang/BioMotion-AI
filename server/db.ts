import Database from "better-sqlite3";
import path from "path";

const dbPath = path.join(process.cwd(), "server", "data", "biomotion.db");
export const db = new Database(dbPath);

db.pragma("journal_mode = WAL");

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      height TEXT,
      weight TEXT,
      sport TEXT,
      goal TEXT,
      language TEXT DEFAULT 'en',
      createdAt TEXT DEFAULT (datetime('now'))
    );`);
  
  // Add language column if it doesn't exist (for existing databases)
  try {
    const tableInfo = db.prepare("PRAGMA table_info(users)").all() as any[];
    const hasLanguage = tableInfo.some((col: any) => col.name === 'language');
    if (!hasLanguage) {
      db.exec("ALTER TABLE users ADD COLUMN language TEXT DEFAULT 'en'");
    }
  } catch (e) {
    // Column might already exist
  }

  db.exec(`

    CREATE TABLE IF NOT EXISTS injuries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      bodyPart TEXT NOT NULL,
      side TEXT,
      duration TEXT,
      startDate TEXT,
      stage TEXT,
      pain INTEGER DEFAULT 0,
      notes TEXT,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS surveys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      fatigue INTEGER DEFAULT 0,
      pain INTEGER DEFAULT 0,
      sleep INTEGER DEFAULT 0,
      trainingDone INTEGER DEFAULT 0,
      note TEXT,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (userId) REFERENCES users(id)
    );
  `);

  console.log("Database initialized successfully");
}

export function getUser(id: number) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

export function getUserByEmail(email: string) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email);
}

export function createUser(data: { email: string; name: string; height?: string; weight?: string; sport?: string; goal?: string; language?: string }) {
  const stmt = db.prepare(`
    INSERT INTO users (email, name, height, weight, sport, goal, language)
    VALUES (@email, @name, @height, @weight, @sport, @goal, @language)
  `);
  const result = stmt.run({ ...data, language: data.language || 'en' });
  return result.lastInsertRowid;
}

export function updateUserLanguage(userId: number, language: string) {
  const stmt = db.prepare("UPDATE users SET language = ? WHERE id = ?");
  stmt.run(language, userId);
}

export function getInjuries(userId: number) {
  return db.prepare("SELECT * FROM injuries WHERE userId = ? ORDER BY createdAt DESC").all(userId);
}

export function getInjury(id: number, userId: number) {
  return db.prepare("SELECT * FROM injuries WHERE id = ? AND userId = ?").get(id, userId);
}

export function createInjury(data: { userId: number; bodyPart: string; side?: string; duration?: string; startDate?: string; stage?: string; pain?: number; notes?: string }) {
  const stmt = db.prepare(`
    INSERT INTO injuries (userId, bodyPart, side, duration, startDate, stage, pain, notes)
    VALUES (@userId, @bodyPart, @side, @duration, @startDate, @stage, @pain, @notes)
  `);
  const result = stmt.run(data);
  return result.lastInsertRowid;
}

export function getSurveys(userId: number) {
  return db.prepare("SELECT * FROM surveys WHERE userId = ? ORDER BY createdAt DESC").all(userId);
}

export function getLatestSurveys(userId: number, limit: number = 3) {
  return db.prepare("SELECT * FROM surveys WHERE userId = ? ORDER BY createdAt DESC LIMIT ?").all(userId, limit);
}

export function createSurvey(data: { userId: number; fatigue: number; pain: number; sleep: number; trainingDone: number; note?: string }) {
  const stmt = db.prepare(`
    INSERT INTO surveys (userId, fatigue, pain, sleep, trainingDone, note)
    VALUES (@userId, @fatigue, @pain, @sleep, @trainingDone, @note)
  `);
  const result = stmt.run(data);
  return result.lastInsertRowid;
}
