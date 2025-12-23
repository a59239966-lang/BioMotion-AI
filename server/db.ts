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
      name TEXT DEFAULT NULL,
      age INTEGER,
      height TEXT,
      weight TEXT,
      sport TEXT,
      goal TEXT,
      injuryStartDate TEXT,
      createdAt TEXT DEFAULT (datetime('now'))
    );
  `);

  // Add columns if they don't exist (for existing databases)
  const userColumns = ['age', 'injuryStartDate', 'onboardingCompleted', 'language', 'password', 'bodyPart'];
  try {
    const tableInfo = db.prepare("PRAGMA table_info(users)").all() as any[];
    for (const col of userColumns) {
      const hasCol = tableInfo.some((c: any) => c.name === col);
      if (!hasCol) {
        if (col === 'age') {
          db.exec("ALTER TABLE users ADD COLUMN age INTEGER");
        } else if (col === 'injuryStartDate') {
          db.exec("ALTER TABLE users ADD COLUMN injuryStartDate TEXT");
        } else if (col === 'onboardingCompleted') {
          db.exec("ALTER TABLE users ADD COLUMN onboardingCompleted INTEGER DEFAULT 0");
        } else if (col === 'language') {
          db.exec("ALTER TABLE users ADD COLUMN language TEXT DEFAULT 'en'");
        } else if (col === 'password') {
          db.exec("ALTER TABLE users ADD COLUMN password TEXT");
        } else if (col === 'bodyPart') {
          db.exec("ALTER TABLE users ADD COLUMN bodyPart TEXT");
        }
      }
    }
  } catch (e) {
    // Columns might already exist
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS injuries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      bodyPart TEXT NOT NULL,
      side TEXT,
      startDate TEXT,
      duration TEXT,
      stage TEXT,
      pain INTEGER DEFAULT 0,
      notes TEXT,
      isActive INTEGER DEFAULT 1,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (userId) REFERENCES users(id)
    );
  `);

  // Add isActive column if it doesn't exist
  try {
    const injuryInfo = db.prepare("PRAGMA table_info(injuries)").all() as any[];
    const hasIsActive = injuryInfo.some((c: any) => c.name === 'isActive');
    if (!hasIsActive) {
      db.exec("ALTER TABLE injuries ADD COLUMN isActive INTEGER DEFAULT 1");
    }
  } catch (e) {}

  db.exec(`
    CREATE TABLE IF NOT EXISTS daily_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      injuryId INTEGER,
      date TEXT NOT NULL,
      planJson TEXT,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (userId) REFERENCES users(id),
      FOREIGN KEY (injuryId) REFERENCES injuries(id)
    );

    CREATE TABLE IF NOT EXISTS checklist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      planId INTEGER NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      details TEXT,
      completed INTEGER DEFAULT 0,
      difficulty TEXT,
      painChange TEXT,
      FOREIGN KEY (planId) REFERENCES daily_plans(id)
    );

    CREATE TABLE IF NOT EXISTS daily_diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      injuryId INTEGER,
      date TEXT NOT NULL,
      pain INTEGER DEFAULT 0,
      fatigue INTEGER DEFAULT 0,
      sleep INTEGER DEFAULT 0,
      trained INTEGER DEFAULT 0,
      memo TEXT,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (userId) REFERENCES users(id),
      FOREIGN KEY (injuryId) REFERENCES injuries(id)
    );

    CREATE TABLE IF NOT EXISTS weekly_recaps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      injuryId INTEGER,
      weekStartDate TEXT NOT NULL,
      recapText TEXT,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (userId) REFERENCES users(id),
      FOREIGN KEY (injuryId) REFERENCES injuries(id)
    );

    CREATE TABLE IF NOT EXISTS daily_plan_suggestions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      injuryId INTEGER,
      date TEXT NOT NULL,
      provider TEXT DEFAULT 'rule',
      suggestionsJson TEXT,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (userId) REFERENCES users(id),
      FOREIGN KEY (injuryId) REFERENCES injuries(id)
    );

    CREATE TABLE IF NOT EXISTS daily_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      injuryId INTEGER,
      date TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      details TEXT,
      isCompleted INTEGER DEFAULT 0,
      source TEXT DEFAULT 'custom',
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (userId) REFERENCES users(id),
      FOREIGN KEY (injuryId) REFERENCES injuries(id)
    );
  `);

  console.log("Database initialized successfully");
}

// User functions
export function getUser(id: number) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

export function getUserByEmail(email: string) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email);
}

export function createUser(email: string, password?: string) {
  if (password) {
    const stmt = db.prepare("INSERT INTO users (email, password) VALUES (?, ?)");
    const result = stmt.run(email, password);
    return result.lastInsertRowid;
  } else {
    const stmt = db.prepare("INSERT INTO users (email) VALUES (?)");
    const result = stmt.run(email);
    return result.lastInsertRowid;
  }
}

export function updateUser(id: number, data: {
  name?: string;
  age?: number;
  height?: string;
  weight?: string;
  sport?: string;
  goal?: string;
  injuryStartDate?: string;
  onboardingCompleted?: boolean;
  language?: string;
  bodyPart?: string;
}) {
  const fields: string[] = [];
  const values: any[] = [];
  
  if (data.name !== undefined) { fields.push("name = ?"); values.push(data.name); }
  if (data.age !== undefined) { fields.push("age = ?"); values.push(data.age); }
  if (data.height !== undefined) { fields.push("height = ?"); values.push(data.height); }
  if (data.weight !== undefined) { fields.push("weight = ?"); values.push(data.weight); }
  if (data.sport !== undefined) { fields.push("sport = ?"); values.push(data.sport); }
  if (data.goal !== undefined) { fields.push("goal = ?"); values.push(data.goal); }
  if (data.injuryStartDate !== undefined) { fields.push("injuryStartDate = ?"); values.push(data.injuryStartDate); }
  if (data.onboardingCompleted !== undefined) { fields.push("onboardingCompleted = ?"); values.push(data.onboardingCompleted ? 1 : 0); }
  if (data.language !== undefined) { fields.push("language = ?"); values.push(data.language); }
  if (data.bodyPart !== undefined) { fields.push("bodyPart = ?"); values.push(data.bodyPart); }
  
  if (fields.length === 0) return;
  
  values.push(id);
  const stmt = db.prepare(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`);
  stmt.run(...values);
}

// Injury functions
export function getInjuries(userId: number) {
  return db.prepare("SELECT * FROM injuries WHERE userId = ? ORDER BY createdAt DESC").all(userId);
}

export function getActiveInjury(userId: number) {
  return db.prepare("SELECT * FROM injuries WHERE userId = ? AND isActive = 1 ORDER BY createdAt DESC LIMIT 1").get(userId);
}

export function getInjury(id: number, userId: number) {
  return db.prepare("SELECT * FROM injuries WHERE id = ? AND userId = ?").get(id, userId);
}

export function createInjury(data: {
  userId: number;
  bodyPart: string;
  side?: string;
  startDate?: string;
  duration?: string;
  stage?: string;
  pain?: number;
  notes?: string;
}) {
  // Deactivate other injuries
  db.prepare("UPDATE injuries SET isActive = 0 WHERE userId = ?").run(data.userId);
  
  const stmt = db.prepare(`
    INSERT INTO injuries (userId, bodyPart, side, startDate, duration, stage, pain, notes, isActive)
    VALUES (@userId, @bodyPart, @side, @startDate, @duration, @stage, @pain, @notes, 1)
  `);
  const result = stmt.run(data);
  return result.lastInsertRowid;
}

// Daily Plan functions
export function getDailyPlan(userId: number, date: string) {
  return db.prepare("SELECT * FROM daily_plans WHERE userId = ? AND date = ?").get(userId, date);
}

export function createDailyPlan(data: {
  userId: number;
  injuryId?: number | null;
  date: string;
  planJson: string;
}) {
  // Delete existing plan and its checklist items for the date
  const existingPlan = db.prepare("SELECT id FROM daily_plans WHERE userId = ? AND date = ?").get(data.userId, data.date) as any;
  if (existingPlan) {
    db.prepare("DELETE FROM checklist_items WHERE planId = ?").run(existingPlan.id);
    db.prepare("DELETE FROM daily_plans WHERE id = ?").run(existingPlan.id);
  }
  
  const stmt = db.prepare(`
    INSERT INTO daily_plans (userId, injuryId, date, planJson)
    VALUES (@userId, @injuryId, @date, @planJson)
  `);
  // Explicitly convert undefined to null for SQLite foreign key
  const result = stmt.run({
    userId: data.userId,
    injuryId: data.injuryId ?? null,
    date: data.date,
    planJson: data.planJson
  });
  return result.lastInsertRowid;
}

// Checklist functions
export function getChecklistItems(planId: number) {
  return db.prepare("SELECT * FROM checklist_items WHERE planId = ? ORDER BY id").all(planId);
}

export function createChecklistItem(data: {
  planId: number;
  category: string;
  title: string;
  details?: string;
}) {
  const stmt = db.prepare(`
    INSERT INTO checklist_items (planId, category, title, details)
    VALUES (@planId, @category, @title, @details)
  `);
  const result = stmt.run(data);
  return result.lastInsertRowid;
}

export function updateChecklistItem(id: number, data: {
  completed?: number;
  difficulty?: string;
  painChange?: string;
}) {
  const fields: string[] = [];
  const values: any[] = [];
  
  if (data.completed !== undefined) { fields.push("completed = ?"); values.push(data.completed); }
  if (data.difficulty !== undefined) { fields.push("difficulty = ?"); values.push(data.difficulty); }
  if (data.painChange !== undefined) { fields.push("painChange = ?"); values.push(data.painChange); }
  
  if (fields.length === 0) return;
  
  values.push(id);
  const stmt = db.prepare(`UPDATE checklist_items SET ${fields.join(", ")} WHERE id = ?`);
  stmt.run(...values);
}

// Daily Diary functions
export function getDailyDiary(userId: number, date: string) {
  return db.prepare("SELECT * FROM daily_diary WHERE userId = ? AND date = ?").get(userId, date);
}

export function getDiaryEntries(userId: number, days: number = 7) {
  return db.prepare(`
    SELECT * FROM daily_diary 
    WHERE userId = ? 
    ORDER BY date DESC 
    LIMIT ?
  `).all(userId, days);
}

export function saveDailyDiary(data: {
  userId: number;
  injuryId?: number | null;
  date: string;
  pain: number;
  fatigue: number;
  sleep: number;
  trained: number;
  memo?: string;
}) {
  const existing = getDailyDiary(data.userId, data.date);
  // Normalize data with null instead of undefined
  const normalizedData = {
    ...data,
    injuryId: data.injuryId ?? null,
    memo: data.memo ?? null
  };
  
  if (existing) {
    const stmt = db.prepare(`
      UPDATE daily_diary 
      SET pain = @pain, fatigue = @fatigue, sleep = @sleep, trained = @trained, memo = @memo
      WHERE userId = @userId AND date = @date
    `);
    stmt.run(normalizedData);
  } else {
    const stmt = db.prepare(`
      INSERT INTO daily_diary (userId, injuryId, date, pain, fatigue, sleep, trained, memo)
      VALUES (@userId, @injuryId, @date, @pain, @fatigue, @sleep, @trained, @memo)
    `);
    stmt.run(normalizedData);
  }
}

// Weekly Recap functions
export function getWeeklyRecap(userId: number, weekStartDate: string) {
  return db.prepare("SELECT * FROM weekly_recaps WHERE userId = ? AND weekStartDate = ?").get(userId, weekStartDate);
}

export function saveWeeklyRecap(data: {
  userId: number;
  injuryId?: number;
  weekStartDate: string;
  recapText: string;
}) {
  const existing = getWeeklyRecap(data.userId, data.weekStartDate);
  
  if (existing) {
    const stmt = db.prepare(`
      UPDATE weekly_recaps SET recapText = @recapText WHERE userId = @userId AND weekStartDate = @weekStartDate
    `);
    stmt.run(data);
  } else {
    const stmt = db.prepare(`
      INSERT INTO weekly_recaps (userId, injuryId, weekStartDate, recapText)
      VALUES (@userId, @injuryId, @weekStartDate, @recapText)
    `);
    stmt.run(data);
  }
}

// Daily Plan Suggestions functions
export function getSuggestions(userId: number, date: string) {
  return db.prepare("SELECT * FROM daily_plan_suggestions WHERE userId = ? AND date = ? ORDER BY createdAt DESC LIMIT 1").get(userId, date);
}

export function getSuggestionById(id: number) {
  return db.prepare("SELECT * FROM daily_plan_suggestions WHERE id = ?").get(id);
}

export function createSuggestions(data: {
  userId: number;
  injuryId?: number | null;
  date: string;
  provider: string;
  suggestionsJson: string;
}) {
  const stmt = db.prepare(`
    INSERT INTO daily_plan_suggestions (userId, injuryId, date, provider, suggestionsJson)
    VALUES (@userId, @injuryId, @date, @provider, @suggestionsJson)
  `);
  const result = stmt.run({
    ...data,
    injuryId: data.injuryId ?? null
  });
  return result.lastInsertRowid;
}

// Daily Tasks functions
export function getDailyTasks(userId: number, date: string) {
  return db.prepare("SELECT * FROM daily_tasks WHERE userId = ? AND date = ? ORDER BY id").all(userId, date);
}

export function getDailyTask(id: number) {
  return db.prepare("SELECT * FROM daily_tasks WHERE id = ?").get(id);
}

export function createDailyTask(data: {
  userId: number;
  injuryId?: number | null;
  date: string;
  category: string;
  title: string;
  details?: string;
  source: string;
}) {
  const stmt = db.prepare(`
    INSERT INTO daily_tasks (userId, injuryId, date, category, title, details, source)
    VALUES (@userId, @injuryId, @date, @category, @title, @details, @source)
  `);
  const result = stmt.run({
    ...data,
    injuryId: data.injuryId ?? null,
    details: data.details ?? null
  });
  return result.lastInsertRowid;
}

export function toggleDailyTask(id: number) {
  const task = getDailyTask(id) as any;
  if (!task) return false;
  
  const newValue = task.isCompleted ? 0 : 1;
  db.prepare("UPDATE daily_tasks SET isCompleted = ? WHERE id = ?").run(newValue, id);
  return true;
}

export function deleteDailyTask(id: number) {
  db.prepare("DELETE FROM daily_tasks WHERE id = ?").run(id);
}

// Get task status for calendar (for monthly view)
export function getTaskStatus(userId: number, date: string) {
  const tasks = getDailyTasks(userId, date) as any[];
  if (tasks.length === 0) return 'none';
  
  const allCompleted = tasks.every(t => t.isCompleted === 1);
  return allCompleted ? 'completed' : 'in_progress';
}

// Calendar helper - combines legacy daily_plans and new daily_tasks
export function getCalendarData(userId: number, year: number, month: number) {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const endDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  
  // Get legacy daily_plans data
  const legacyPlans = db.prepare(`
    SELECT date, 
           (SELECT COUNT(*) FROM checklist_items ci WHERE ci.planId = dp.id AND ci.completed = 1) as completedCount,
           (SELECT COUNT(*) FROM checklist_items ci WHERE ci.planId = dp.id) as totalCount
    FROM daily_plans dp
    WHERE userId = ? AND date >= ? AND date < ?
  `).all(userId, startDate, endDate) as any[];
  
  // Get new daily_tasks data (To-Do Mate style)
  const taskData = db.prepare(`
    SELECT date,
           SUM(CASE WHEN isCompleted = 1 THEN 1 ELSE 0 END) as completedCount,
           COUNT(*) as totalCount
    FROM daily_tasks
    WHERE userId = ? AND date >= ? AND date < ?
    GROUP BY date
  `).all(userId, startDate, endDate) as any[];
  
  // Merge data: combine counts from both systems
  const dateMap = new Map<string, any>();
  
  legacyPlans.forEach(plan => {
    dateMap.set(plan.date, plan);
  });
  
  // Task data is added to existing or creates new entry
  taskData.forEach(task => {
    const existing = dateMap.get(task.date);
    if (existing) {
      dateMap.set(task.date, {
        date: task.date,
        completedCount: (existing.completedCount || 0) + (task.completedCount || 0),
        totalCount: (existing.totalCount || 0) + (task.totalCount || 0)
      });
    } else {
      dateMap.set(task.date, task);
    }
  });
  
  return Array.from(dateMap.values());
}

// Streak counter
export function getStreak(userId: number) {
  const diaries = db.prepare(`
    SELECT date FROM daily_diary 
    WHERE userId = ? 
    ORDER BY date DESC
  `).all(userId) as any[];
  
  if (diaries.length === 0) return 0;
  
  let streak = 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  for (let i = 0; i < diaries.length; i++) {
    const diaryDate = new Date(diaries[i].date);
    const expectedDate = new Date(today);
    expectedDate.setDate(expectedDate.getDate() - i);
    
    if (diaryDate.toISOString().split('T')[0] === expectedDate.toISOString().split('T')[0]) {
      streak++;
    } else {
      break;
    }
  }
  
  return streak;
}

// Seed demo data
export function seedDemoData() {
  const existingUser = getUserByEmail("demo@biomotion.ai");
  if (existingUser) return;
  
  // Create demo user
  const userId = createUser("demo@biomotion.ai") as number;
  updateUser(userId, {
    name: "Demo User",
    age: 28,
    height: "175",
    weight: "70",
    sport: "Running",
    goal: "Return to marathon training",
    injuryStartDate: "2024-12-01"
  });
  
  // Create demo injury
  const injuryId = createInjury({
    userId,
    bodyPart: "Knee",
    side: "Left",
    startDate: "2024-12-01",
    duration: "2-4 weeks",
    stage: "recovery",
    pain: 4,
    notes: "Mild discomfort during runs, slight swelling after activity"
  }) as number;
  
  // Create demo daily plan for today
  const today = new Date().toISOString().split('T')[0];
  const demoPlan = {
    workout: [
      { title: "Warm-up", details: "5-10 min light walking or stationary bike" },
      { title: "Quad Strengthening", details: "3 sets of 15 straight leg raises" },
      { title: "Balance Work", details: "Single leg stance 30 seconds each side" }
    ],
    recovery: [
      { title: "Ice Application", details: "15-20 minutes on knee after activity" },
      { title: "Gentle Stretching", details: "Quad and hamstring stretches, hold 30 sec" },
      { title: "Elevation", details: "Elevate knee above heart level for 15 min" }
    ],
    nutrition: [
      { title: "Protein Intake", details: "Include lean protein at each meal for tissue repair" },
      { title: "Anti-inflammatory Foods", details: "Add turmeric, omega-3 rich foods" },
      { title: "Hydration", details: "Drink at least 2L of water today" }
    ]
  };
  
  const planId = createDailyPlan({
    userId,
    injuryId,
    date: today,
    planJson: JSON.stringify(demoPlan)
  }) as number;
  
  // Create checklist items from the plan
  demoPlan.workout.forEach(item => {
    createChecklistItem({ planId, category: "workout", title: item.title, details: item.details });
  });
  demoPlan.recovery.forEach(item => {
    createChecklistItem({ planId, category: "recovery", title: item.title, details: item.details });
  });
  demoPlan.nutrition.forEach(item => {
    createChecklistItem({ planId, category: "nutrition", title: item.title, details: item.details });
  });
  
  // Create a sample diary entry for yesterday to show streak functionality
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  saveDailyDiary({
    userId,
    injuryId,
    date: yesterday.toISOString().split('T')[0],
    pain: 4,
    fatigue: 5,
    sleep: 7,
    trained: 1,
    memo: "Good recovery day. Knee felt better after stretching."
  });
  
  console.log("Demo data seeded successfully");
}
