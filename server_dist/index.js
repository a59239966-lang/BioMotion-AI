// server/index.ts
import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import path2 from "path";
import fs from "fs";
import OpenAI from "openai";

// server/db.ts
import Database from "better-sqlite3";
import path from "path";
var dbPath = path.join(process.cwd(), "server", "data", "biomotion.db");
var db = new Database(dbPath);
db.pragma("journal_mode = WAL");
function initDatabase() {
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
  const userColumns = ["age", "injuryStartDate"];
  try {
    const tableInfo = db.prepare("PRAGMA table_info(users)").all();
    for (const col of userColumns) {
      const hasCol = tableInfo.some((c) => c.name === col);
      if (!hasCol) {
        if (col === "age") {
          db.exec("ALTER TABLE users ADD COLUMN age INTEGER");
        } else if (col === "injuryStartDate") {
          db.exec("ALTER TABLE users ADD COLUMN injuryStartDate TEXT");
        }
      }
    }
  } catch (e) {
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
  try {
    const injuryInfo = db.prepare("PRAGMA table_info(injuries)").all();
    const hasIsActive = injuryInfo.some((c) => c.name === "isActive");
    if (!hasIsActive) {
      db.exec("ALTER TABLE injuries ADD COLUMN isActive INTEGER DEFAULT 1");
    }
  } catch (e) {
  }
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
  `);
  console.log("Database initialized successfully");
}
function getUser(id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}
function getUserByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email);
}
function createUser(email) {
  const stmt = db.prepare("INSERT INTO users (email) VALUES (?)");
  const result = stmt.run(email);
  return result.lastInsertRowid;
}
function updateUser(id, data) {
  const fields = [];
  const values = [];
  if (data.name !== void 0) {
    fields.push("name = ?");
    values.push(data.name);
  }
  if (data.age !== void 0) {
    fields.push("age = ?");
    values.push(data.age);
  }
  if (data.height !== void 0) {
    fields.push("height = ?");
    values.push(data.height);
  }
  if (data.weight !== void 0) {
    fields.push("weight = ?");
    values.push(data.weight);
  }
  if (data.sport !== void 0) {
    fields.push("sport = ?");
    values.push(data.sport);
  }
  if (data.goal !== void 0) {
    fields.push("goal = ?");
    values.push(data.goal);
  }
  if (data.injuryStartDate !== void 0) {
    fields.push("injuryStartDate = ?");
    values.push(data.injuryStartDate);
  }
  if (fields.length === 0) return;
  values.push(id);
  const stmt = db.prepare(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`);
  stmt.run(...values);
}
function getActiveInjury(userId) {
  return db.prepare("SELECT * FROM injuries WHERE userId = ? AND isActive = 1 ORDER BY createdAt DESC LIMIT 1").get(userId);
}
function createInjury(data) {
  db.prepare("UPDATE injuries SET isActive = 0 WHERE userId = ?").run(data.userId);
  const stmt = db.prepare(`
    INSERT INTO injuries (userId, bodyPart, side, startDate, duration, stage, pain, notes, isActive)
    VALUES (@userId, @bodyPart, @side, @startDate, @duration, @stage, @pain, @notes, 1)
  `);
  const result = stmt.run(data);
  return result.lastInsertRowid;
}
function getDailyPlan(userId, date) {
  return db.prepare("SELECT * FROM daily_plans WHERE userId = ? AND date = ?").get(userId, date);
}
function createDailyPlan(data) {
  db.prepare("DELETE FROM daily_plans WHERE userId = ? AND date = ?").run(data.userId, data.date);
  const stmt = db.prepare(`
    INSERT INTO daily_plans (userId, injuryId, date, planJson)
    VALUES (@userId, @injuryId, @date, @planJson)
  `);
  const result = stmt.run(data);
  return result.lastInsertRowid;
}
function getChecklistItems(planId) {
  return db.prepare("SELECT * FROM checklist_items WHERE planId = ? ORDER BY id").all(planId);
}
function createChecklistItem(data) {
  const stmt = db.prepare(`
    INSERT INTO checklist_items (planId, category, title, details)
    VALUES (@planId, @category, @title, @details)
  `);
  const result = stmt.run(data);
  return result.lastInsertRowid;
}
function updateChecklistItem(id, data) {
  const fields = [];
  const values = [];
  if (data.completed !== void 0) {
    fields.push("completed = ?");
    values.push(data.completed);
  }
  if (data.difficulty !== void 0) {
    fields.push("difficulty = ?");
    values.push(data.difficulty);
  }
  if (data.painChange !== void 0) {
    fields.push("painChange = ?");
    values.push(data.painChange);
  }
  if (fields.length === 0) return;
  values.push(id);
  const stmt = db.prepare(`UPDATE checklist_items SET ${fields.join(", ")} WHERE id = ?`);
  stmt.run(...values);
}
function getDailyDiary(userId, date) {
  return db.prepare("SELECT * FROM daily_diary WHERE userId = ? AND date = ?").get(userId, date);
}
function getDiaryEntries(userId, days = 7) {
  return db.prepare(`
    SELECT * FROM daily_diary 
    WHERE userId = ? 
    ORDER BY date DESC 
    LIMIT ?
  `).all(userId, days);
}
function saveDailyDiary(data) {
  const existing = getDailyDiary(data.userId, data.date);
  if (existing) {
    const stmt = db.prepare(`
      UPDATE daily_diary 
      SET pain = @pain, fatigue = @fatigue, sleep = @sleep, trained = @trained, memo = @memo
      WHERE userId = @userId AND date = @date
    `);
    stmt.run(data);
  } else {
    const stmt = db.prepare(`
      INSERT INTO daily_diary (userId, injuryId, date, pain, fatigue, sleep, trained, memo)
      VALUES (@userId, @injuryId, @date, @pain, @fatigue, @sleep, @trained, @memo)
    `);
    stmt.run(data);
  }
}
function getWeeklyRecap(userId, weekStartDate) {
  return db.prepare("SELECT * FROM weekly_recaps WHERE userId = ? AND weekStartDate = ?").get(userId, weekStartDate);
}
function saveWeeklyRecap(data) {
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
function getCalendarData(userId, year, month) {
  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDate = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const plans = db.prepare(`
    SELECT date, 
           (SELECT COUNT(*) FROM checklist_items ci WHERE ci.planId = dp.id AND ci.completed = 1) as completedCount,
           (SELECT COUNT(*) FROM checklist_items ci WHERE ci.planId = dp.id) as totalCount
    FROM daily_plans dp
    WHERE userId = ? AND date >= ? AND date < ?
  `).all(userId, startDate, endDate);
  return plans;
}
function getStreak(userId) {
  const diaries = db.prepare(`
    SELECT date FROM daily_diary 
    WHERE userId = ? 
    ORDER BY date DESC
  `).all(userId);
  if (diaries.length === 0) return 0;
  let streak = 0;
  const today = /* @__PURE__ */ new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 0; i < diaries.length; i++) {
    const diaryDate = new Date(diaries[i].date);
    const expectedDate = new Date(today);
    expectedDate.setDate(expectedDate.getDate() - i);
    if (diaryDate.toISOString().split("T")[0] === expectedDate.toISOString().split("T")[0]) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}
function seedDemoData() {
  const existingUser = getUserByEmail("demo@biomotion.ai");
  if (existingUser) return;
  const userId = createUser("demo@biomotion.ai");
  updateUser(userId, {
    name: "Demo User",
    age: 28,
    height: "175",
    weight: "70",
    sport: "Running",
    goal: "Return to marathon training",
    injuryStartDate: "2024-12-01"
  });
  const injuryId = createInjury({
    userId,
    bodyPart: "Knee",
    side: "Left",
    startDate: "2024-12-01",
    duration: "2-4 weeks",
    stage: "recovery",
    pain: 4,
    notes: "Mild discomfort during runs, slight swelling after activity"
  });
  const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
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
  });
  demoPlan.workout.forEach((item) => {
    createChecklistItem({ planId, category: "workout", title: item.title, details: item.details });
  });
  demoPlan.recovery.forEach((item) => {
    createChecklistItem({ planId, category: "recovery", title: item.title, details: item.details });
  });
  demoPlan.nutrition.forEach((item) => {
    createChecklistItem({ planId, category: "nutrition", title: item.title, details: item.details });
  });
  const yesterday = /* @__PURE__ */ new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  saveDailyDiary({
    userId,
    injuryId,
    date: yesterday.toISOString().split("T")[0],
    pain: 4,
    fatigue: 5,
    sleep: 7,
    trained: 1,
    memo: "Good recovery day. Knee felt better after stretching."
  });
  console.log("Demo data seeded successfully");
}

// server/i18n/en.json
var en_default = {
  common: {
    appName: "BioMotion.AI",
    disclaimer: "General training and recovery support only. Not medical advice.",
    logout: "Logout",
    yes: "Yes",
    no: "No",
    save: "Save",
    cancel: "Cancel",
    language: "Language"
  },
  nav: {
    home: "Home",
    search: "Search",
    add: "Add",
    calendar: "Calendar",
    profile: "Profile"
  },
  login: {
    title: "Email",
    placeholder: "you@example.com",
    hint: "Enter your email to login or create an account",
    submit: "Continue"
  },
  home: {
    welcome: "Welcome back",
    streak: "Day Streak",
    activeInjury: "Active Injury",
    noInjury: "No active injuries",
    todaysPlan: "Today's Plan",
    viewPlan: "View Plan",
    noPlan: "No plan for today",
    createPlan: "Create Plan",
    recentSurvey: "Recent Check-in",
    noSurvey: "No recent check-ins",
    logSurvey: "Log Check-in",
    pain: "Pain",
    fatigue: "Fatigue",
    sleep: "Sleep"
  },
  calendar: {
    title: "Calendar",
    today: "Today",
    weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
  },
  calendarDay: {
    dailyPlan: "Daily Plan",
    checklist: "Checklist",
    diary: "Diary",
    recap: "Recap",
    workout: "Workout",
    recovery: "Recovery",
    nutrition: "Nutrition",
    noPlan: "No plan for this day",
    generatePlan: "Generate Plan",
    allComplete: "All tasks complete!",
    complete: "complete",
    painLevel: "Pain Level",
    fatigueLevel: "Fatigue Level",
    sleepQuality: "Sleep Quality",
    didYouTrain: "Did you train today?",
    notes: "Notes",
    notesPlaceholder: "How are you feeling today?",
    saveDiary: "Save Diary",
    weeklyRecap: "Weekly Recap",
    noRecap: "Complete 7 days to unlock your weekly recap",
    hours: "hours"
  },
  search: {
    title: "Exercise Library",
    placeholder: "Search exercises, body parts, or keywords...",
    aiSearch: "AI Search",
    aiPlaceholder: "Ask anything about recovery...",
    askAI: "Ask AI",
    categories: "Categories",
    exercises: "Exercises",
    videos: "Videos",
    nutrition: "Nutrition Keywords"
  },
  profile: {
    title: "Profile",
    name: "Name",
    namePlaceholder: "Your name",
    email: "Email",
    age: "Age",
    height: "Height (cm)",
    weight: "Weight (kg)",
    sport: "Sport",
    selectSport: "Select sport",
    goal: "Recovery Goal",
    goalPlaceholder: "e.g., Return to marathon training",
    injuryDate: "Injury Start Date",
    save: "Save Changes",
    saved: "Changes saved!"
  },
  survey: {
    title: "Add Injury",
    subtitle: "Track a new injury to get personalized recovery plans.",
    bodyPart: "Body Part",
    selectBodyPart: "Select body part",
    side: "Side (optional)",
    left: "Left",
    right: "Right",
    both: "Both",
    startDate: "Injury Start Date",
    duration: "Duration",
    selectDuration: "Select duration",
    justStarted: "Just started",
    lessThan1Week: "Less than 1 week",
    "1to2Weeks": "1-2 weeks",
    "2to4Weeks": "2-4 weeks",
    "1to3Months": "1-3 months",
    moreThan3Months: "More than 3 months",
    stage: "Recovery Stage",
    selectStage: "Select stage",
    acute: "Acute (initial injury)",
    subacute: "Subacute (early healing)",
    recovery: "Recovery (rebuilding)",
    returnToSport: "Return to Sport",
    painLevel: "Current Pain Level",
    noPain: "No pain",
    severePain: "Severe",
    notes: "Notes (optional)",
    notesPlaceholder: "Describe how the injury occurred, symptoms, etc.",
    submit: "Add Injury"
  },
  bodyParts: {
    Knee: "Knee",
    Shoulder: "Shoulder",
    Ankle: "Ankle",
    Back: "Back",
    Hamstring: "Hamstring",
    Hip: "Hip",
    Calf: "Calf",
    Elbow: "Elbow",
    Wrist: "Wrist",
    Other: "Other"
  },
  sports: {
    Running: "Running",
    Soccer: "Soccer",
    Basketball: "Basketball",
    Tennis: "Tennis",
    Swimming: "Swimming",
    Cycling: "Cycling",
    Weightlifting: "Weightlifting",
    CrossFit: "CrossFit",
    Volleyball: "Volleyball",
    Baseball: "Baseball",
    Other: "Other"
  }
};

// server/i18n/ko.json
var ko_default = {
  common: {
    appName: "BioMotion.AI",
    disclaimer: "\uC77C\uBC18\uC801\uC778 \uD6C8\uB828 \uBC0F \uD68C\uBCF5 \uC9C0\uC6D0\uB9CC \uC81C\uACF5\uD569\uB2C8\uB2E4. \uC758\uB8CC \uC870\uC5B8\uC774 \uC544\uB2D9\uB2C8\uB2E4.",
    logout: "\uB85C\uADF8\uC544\uC6C3",
    yes: "\uC608",
    no: "\uC544\uB2C8\uC624",
    save: "\uC800\uC7A5",
    cancel: "\uCDE8\uC18C",
    language: "\uC5B8\uC5B4"
  },
  nav: {
    home: "\uD648",
    search: "\uAC80\uC0C9",
    add: "\uCD94\uAC00",
    calendar: "\uCE98\uB9B0\uB354",
    profile: "\uD504\uB85C\uD544"
  },
  login: {
    title: "\uC774\uBA54\uC77C",
    placeholder: "you@example.com",
    hint: "\uB85C\uADF8\uC778\uD558\uAC70\uB098 \uACC4\uC815\uC744 \uB9CC\uB4E4\uB824\uBA74 \uC774\uBA54\uC77C\uC744 \uC785\uB825\uD558\uC138\uC694",
    submit: "\uACC4\uC18D"
  },
  home: {
    welcome: "\uB2E4\uC2DC \uC624\uC2E0 \uAC83\uC744 \uD658\uC601\uD569\uB2C8\uB2E4",
    streak: "\uC77C \uC5F0\uC18D",
    activeInjury: "\uD65C\uC131 \uBD80\uC0C1",
    noInjury: "\uD65C\uC131 \uBD80\uC0C1 \uC5C6\uC74C",
    todaysPlan: "\uC624\uB298\uC758 \uACC4\uD68D",
    viewPlan: "\uACC4\uD68D \uBCF4\uAE30",
    noPlan: "\uC624\uB298 \uACC4\uD68D \uC5C6\uC74C",
    createPlan: "\uACC4\uD68D \uB9CC\uB4E4\uAE30",
    recentSurvey: "\uCD5C\uADFC \uCCB4\uD06C\uC778",
    noSurvey: "\uCD5C\uADFC \uCCB4\uD06C\uC778 \uC5C6\uC74C",
    logSurvey: "\uCCB4\uD06C\uC778 \uAE30\uB85D",
    pain: "\uD1B5\uC99D",
    fatigue: "\uD53C\uB85C\uB3C4",
    sleep: "\uC218\uBA74"
  },
  calendar: {
    title: "\uCE98\uB9B0\uB354",
    today: "\uC624\uB298",
    weekdays: ["\uC77C", "\uC6D4", "\uD654", "\uC218", "\uBAA9", "\uAE08", "\uD1A0"],
    months: ["1\uC6D4", "2\uC6D4", "3\uC6D4", "4\uC6D4", "5\uC6D4", "6\uC6D4", "7\uC6D4", "8\uC6D4", "9\uC6D4", "10\uC6D4", "11\uC6D4", "12\uC6D4"]
  },
  calendarDay: {
    dailyPlan: "\uC77C\uC77C \uACC4\uD68D",
    checklist: "\uCCB4\uD06C\uB9AC\uC2A4\uD2B8",
    diary: "\uC77C\uAE30",
    recap: "\uC694\uC57D",
    workout: "\uC6B4\uB3D9",
    recovery: "\uD68C\uBCF5",
    nutrition: "\uC601\uC591",
    noPlan: "\uC774 \uB0A0 \uACC4\uD68D \uC5C6\uC74C",
    generatePlan: "\uACC4\uD68D \uC0DD\uC131",
    allComplete: "\uBAA8\uB4E0 \uC791\uC5C5 \uC644\uB8CC!",
    complete: "\uC644\uB8CC",
    painLevel: "\uD1B5\uC99D \uC218\uC900",
    fatigueLevel: "\uD53C\uB85C \uC218\uC900",
    sleepQuality: "\uC218\uBA74 \uD488\uC9C8",
    didYouTrain: "\uC624\uB298 \uD6C8\uB828\uD588\uB098\uC694?",
    notes: "\uBA54\uBAA8",
    notesPlaceholder: "\uC624\uB298 \uAE30\uBD84\uC774 \uC5B4\uB5A0\uC138\uC694?",
    saveDiary: "\uC77C\uAE30 \uC800\uC7A5",
    weeklyRecap: "\uC8FC\uAC04 \uC694\uC57D",
    noRecap: "\uC8FC\uAC04 \uC694\uC57D\uC744 \uC7A0\uAE08 \uD574\uC81C\uD558\uB824\uBA74 7\uC77C\uC744 \uC644\uB8CC\uD558\uC138\uC694",
    hours: "\uC2DC\uAC04"
  },
  search: {
    title: "\uC6B4\uB3D9 \uB77C\uC774\uBE0C\uB7EC\uB9AC",
    placeholder: "\uC6B4\uB3D9, \uC2E0\uCCB4 \uBD80\uC704 \uB610\uB294 \uD0A4\uC6CC\uB4DC \uAC80\uC0C9...",
    aiSearch: "AI \uAC80\uC0C9",
    aiPlaceholder: "\uD68C\uBCF5\uC5D0 \uB300\uD574 \uBB34\uC5C7\uC774\uB4E0 \uBB3C\uC5B4\uBCF4\uC138\uC694...",
    askAI: "AI\uC5D0\uAC8C \uBB3C\uC5B4\uBCF4\uAE30",
    categories: "\uCE74\uD14C\uACE0\uB9AC",
    exercises: "\uC6B4\uB3D9",
    videos: "\uC601\uC0C1",
    nutrition: "\uC601\uC591 \uD0A4\uC6CC\uB4DC"
  },
  profile: {
    title: "\uD504\uB85C\uD544",
    name: "\uC774\uB984",
    namePlaceholder: "\uC774\uB984\uC744 \uC785\uB825\uD558\uC138\uC694",
    email: "\uC774\uBA54\uC77C",
    age: "\uB098\uC774",
    height: "\uD0A4 (cm)",
    weight: "\uCCB4\uC911 (kg)",
    sport: "\uC2A4\uD3EC\uCE20",
    selectSport: "\uC2A4\uD3EC\uCE20 \uC120\uD0DD",
    goal: "\uD68C\uBCF5 \uBAA9\uD45C",
    goalPlaceholder: "\uC608: \uB9C8\uB77C\uD1A4 \uD6C8\uB828 \uBCF5\uADC0",
    injuryDate: "\uBD80\uC0C1 \uC2DC\uC791\uC77C",
    save: "\uBCC0\uACBD \uC800\uC7A5",
    saved: "\uBCC0\uACBD \uC800\uC7A5\uB428!"
  },
  survey: {
    title: "\uBD80\uC0C1 \uCD94\uAC00",
    subtitle: "\uB9DE\uCDA4\uD615 \uD68C\uBCF5 \uACC4\uD68D\uC744 \uC5BB\uC73C\uB824\uBA74 \uC0C8 \uBD80\uC0C1\uC744 \uCD94\uC801\uD558\uC138\uC694.",
    bodyPart: "\uC2E0\uCCB4 \uBD80\uC704",
    selectBodyPart: "\uC2E0\uCCB4 \uBD80\uC704 \uC120\uD0DD",
    side: "\uC88C\uC6B0 (\uC120\uD0DD)",
    left: "\uC67C\uCABD",
    right: "\uC624\uB978\uCABD",
    both: "\uC591\uCABD",
    startDate: "\uBD80\uC0C1 \uC2DC\uC791\uC77C",
    duration: "\uAE30\uAC04",
    selectDuration: "\uAE30\uAC04 \uC120\uD0DD",
    justStarted: "\uBC29\uAE08 \uC2DC\uC791\uB428",
    lessThan1Week: "1\uC8FC \uBBF8\uB9CC",
    "1to2Weeks": "1-2\uC8FC",
    "2to4Weeks": "2-4\uC8FC",
    "1to3Months": "1-3\uAC1C\uC6D4",
    moreThan3Months: "3\uAC1C\uC6D4 \uC774\uC0C1",
    stage: "\uD68C\uBCF5 \uB2E8\uACC4",
    selectStage: "\uB2E8\uACC4 \uC120\uD0DD",
    acute: "\uAE09\uC131\uAE30 (\uCD08\uAE30 \uBD80\uC0C1)",
    subacute: "\uC544\uAE09\uC131\uAE30 (\uCD08\uAE30 \uCE58\uC720)",
    recovery: "\uD68C\uBCF5\uAE30 (\uC7AC\uAC74)",
    returnToSport: "\uC2A4\uD3EC\uCE20 \uBCF5\uADC0",
    painLevel: "\uD604\uC7AC \uD1B5\uC99D \uC218\uC900",
    noPain: "\uD1B5\uC99D \uC5C6\uC74C",
    severePain: "\uC2EC\uAC01",
    notes: "\uBA54\uBAA8 (\uC120\uD0DD)",
    notesPlaceholder: "\uBD80\uC0C1 \uBC1C\uC0DD \uACBD\uC704, \uC99D\uC0C1 \uB4F1\uC744 \uC124\uBA85\uD558\uC138\uC694.",
    submit: "\uBD80\uC0C1 \uCD94\uAC00"
  },
  bodyParts: {
    Knee: "\uBB34\uB98E",
    Shoulder: "\uC5B4\uAE68",
    Ankle: "\uBC1C\uBAA9",
    Back: "\uD5C8\uB9AC",
    Hamstring: "\uD584\uC2A4\uD2B8\uB9C1",
    Hip: "\uC5C9\uB369\uC774",
    Calf: "\uC885\uC544\uB9AC",
    Elbow: "\uD314\uAFC8\uCE58",
    Wrist: "\uC190\uBAA9",
    Other: "\uAE30\uD0C0"
  },
  sports: {
    Running: "\uB2EC\uB9AC\uAE30",
    Soccer: "\uCD95\uAD6C",
    Basketball: "\uB18D\uAD6C",
    Tennis: "\uD14C\uB2C8\uC2A4",
    Swimming: "\uC218\uC601",
    Cycling: "\uC0AC\uC774\uD074\uB9C1",
    Weightlifting: "\uC5ED\uB3C4",
    CrossFit: "\uD06C\uB85C\uC2A4\uD54F",
    Volleyball: "\uBC30\uAD6C",
    Baseball: "\uC57C\uAD6C",
    Other: "\uAE30\uD0C0"
  }
};

// server/i18n/index.ts
var translations = { en: en_default, ko: ko_default };
function translate(key, locale = "en") {
  const lang = translations[locale] || translations["en"];
  const keys = key.split(".");
  let result = lang;
  for (const k of keys) {
    if (result && typeof result === "object" && k in result) {
      result = result[k];
    } else {
      const fallback = translations["en"];
      let fallbackResult = fallback;
      for (const fk of keys) {
        if (fallbackResult && typeof fallbackResult === "object" && fk in fallbackResult) {
          fallbackResult = fallbackResult[fk];
        } else {
          return key;
        }
      }
      return typeof fallbackResult === "string" ? fallbackResult : key;
    }
  }
  return typeof result === "string" ? result : key;
}
function createTranslator(locale = "en") {
  return (key) => translate(key, locale);
}
var supportedLocales = ["en", "ko"];
var localeNames = {
  "en": "English",
  "ko": "\uD55C\uAD6D\uC5B4"
};

// server/index.ts
var app = express();
var PORT = process.env.NODE_ENV === "production" ? 8081 : 5e3;
var guidanceLibraryPath = path2.join(process.cwd(), "server", "data", "guidanceLibrary.json");
var guidanceLibrary = {};
try {
  guidanceLibrary = JSON.parse(fs.readFileSync(guidanceLibraryPath, "utf-8"));
} catch (err) {
  console.error("Could not load guidance library:", err);
}
var openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
});
app.set("view engine", "ejs");
app.set("views", path2.join(process.cwd(), "server", "views"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path2.join(process.cwd(), "server", "public")));
app.use(session({
  secret: process.env.SESSION_SECRET || "biomotion-secret-key-change-in-production",
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 30 * 24 * 60 * 60 * 1e3 }
}));
app.use((req, res, next) => {
  const locale = req.cookies.locale && supportedLocales.includes(req.cookies.locale) ? req.cookies.locale : "en";
  res.locals.locale = locale;
  res.locals.t = createTranslator(locale);
  res.locals.localeNames = localeNames;
  res.locals.supportedLocales = supportedLocales;
  next();
});
app.get("/language/:locale", (req, res) => {
  const { locale } = req.params;
  if (supportedLocales.includes(locale)) {
    res.cookie("locale", locale, { maxAge: 365 * 24 * 60 * 60 * 1e3 });
  }
  res.redirect(req.get("Referer") || "/");
});
function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.redirect("/");
  }
  const user = getUser(req.session.userId);
  if (!user) {
    req.session.destroy(() => {
    });
    return res.redirect("/");
  }
  res.locals.user = user;
  next();
}
function getTodayDate() {
  return (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
}
function getWeekStartDate(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day;
  d.setDate(diff);
  return d.toISOString().split("T")[0];
}
function generateCalendarDays(year, month, calendarData) {
  const days = [];
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const today = getTodayDate();
  const startDay = firstDay.getDay();
  const prevMonth = new Date(year, month - 1, 0);
  for (let i = startDay - 1; i >= 0; i--) {
    const day = prevMonth.getDate() - i;
    const date = `${prevMonth.getFullYear()}-${String(prevMonth.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    days.push({ day, date, isCurrentMonth: false, isToday: false, status: "none" });
  }
  for (let day = 1; day <= lastDay.getDate(); day++) {
    const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const planData = calendarData.find((p) => p.date === date);
    let status = "none";
    if (planData) {
      status = planData.completedCount === planData.totalCount && planData.totalCount > 0 ? "completed" : "planned";
    }
    days.push({ day, date, isCurrentMonth: true, isToday: date === today, status });
  }
  const remainingDays = 42 - days.length;
  for (let day = 1; day <= remainingDays; day++) {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const date = `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    days.push({ day, date, isCurrentMonth: false, isToday: false, status: "none" });
  }
  return days;
}
function generateRuleBasedPlan(injury, diary) {
  const bodyPart = injury?.bodyPart || "General";
  const stage = injury?.stage || "recovery";
  const pain = diary?.pain || injury?.pain || 5;
  const plans = {
    workout: [],
    recovery: [],
    nutrition: []
  };
  if (stage === "acute" || pain >= 7) {
    plans.workout = [
      { title: "Rest day", details: "Focus on rest and gentle movement only" },
      { title: "Light walking", details: "10-15 minutes if comfortable" }
    ];
    plans.recovery = [
      { title: "Ice application", details: "15-20 minutes, 3-4 times today" },
      { title: "Elevation", details: "Keep affected area elevated when resting" },
      { title: "Gentle mobility", details: "Pain-free range of motion exercises" }
    ];
    plans.nutrition = [
      { title: "Stay hydrated", details: "Aim for 8+ glasses of water" },
      { title: "Anti-inflammatory foods", details: "Consider foods rich in omega-3s" }
    ];
  } else if (stage === "recovery") {
    plans.workout = [
      { title: "Low-impact exercise", details: "20-30 minutes of swimming, cycling, or walking" },
      { title: "Targeted strengthening", details: `Exercises for ${bodyPart} area` },
      { title: "Core activation", details: "Gentle core exercises for stability" }
    ];
    plans.recovery = [
      { title: "Stretching routine", details: "10-15 minutes of targeted stretches" },
      { title: "Foam rolling", details: "Focus on tight areas around the injury" },
      { title: "Heat or ice", details: "Based on what feels better for you" }
    ];
    plans.nutrition = [
      { title: "Protein intake", details: "Support tissue repair with adequate protein" },
      { title: "Colorful vegetables", details: "Antioxidants for recovery support" },
      { title: "Adequate sleep", details: "Aim for 7-9 hours tonight" }
    ];
  } else {
    plans.workout = [
      { title: "Sport-specific training", details: "Gradual return to your sport activities" },
      { title: "Strength training", details: "Progressive loading for affected area" },
      { title: "Cardio session", details: "Moderate intensity for 30-45 minutes" }
    ];
    plans.recovery = [
      { title: "Warm-up routine", details: "Dynamic stretches before activity" },
      { title: "Cool-down stretches", details: "Post-workout flexibility work" },
      { title: "Self-massage", details: "Address any tight spots" }
    ];
    plans.nutrition = [
      { title: "Pre-workout fuel", details: "Carbs and protein before training" },
      { title: "Recovery meal", details: "Protein and carbs within 30 min post-workout" },
      { title: "Hydration check", details: "Monitor urine color for hydration status" }
    ];
  }
  return plans;
}
app.get("/", (req, res) => {
  if (req.session.userId) {
    return res.redirect("/home");
  }
  res.render("index", { user: null, error: null });
});
app.post("/", (req, res) => {
  const { email } = req.body;
  if (!email || !email.includes("@")) {
    return res.render("index", { user: null, error: "Please enter a valid email address." });
  }
  let user = getUserByEmail(email);
  if (user) {
    req.session.userId = user.id;
    return res.redirect("/calendar");
  }
  try {
    const userId = createUser(email);
    req.session.userId = Number(userId);
    res.redirect("/survey");
  } catch (err) {
    console.error("Error creating user:", err);
    res.render("index", { user: null, error: "Failed to create account. Please try again." });
  }
});
app.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});
app.get("/home", requireAuth, (req, res) => {
  const user = res.locals.user;
  const activeInjury = getActiveInjury(user.id);
  const todayDiary = getDailyDiary(user.id, getTodayDate());
  const streak = getStreak(user.id);
  res.render("home", {
    pageTitle: "Home",
    activePage: "home",
    activeInjury,
    todayDiary,
    streak
  });
});
app.get("/profile", requireAuth, (req, res) => {
  const user = res.locals.user;
  const activeInjury = getActiveInjury(user.id);
  res.render("profile", {
    pageTitle: "Profile",
    activePage: "profile",
    activeInjury
  });
});
app.post("/profile", requireAuth, (req, res) => {
  const user = res.locals.user;
  const { name, age, height, weight, sport, goal, injuryStartDate } = req.body;
  updateUser(user.id, {
    name: name || null,
    age: age ? parseInt(age) : void 0,
    height: height || null,
    weight: weight || null,
    sport: sport || null,
    goal: goal || null,
    injuryStartDate: injuryStartDate || null
  });
  res.redirect("/profile");
});
app.get("/survey", requireAuth, (req, res) => {
  res.render("survey", {
    pageTitle: "Add Injury",
    activePage: null
  });
});
app.post("/survey", requireAuth, (req, res) => {
  const user = res.locals.user;
  const { bodyPart, side, startDate, duration, pain, stage, notes } = req.body;
  if (!bodyPart) {
    return res.redirect("/survey");
  }
  try {
    createInjury({
      userId: user.id,
      bodyPart,
      side: side || null,
      startDate: startDate || getTodayDate(),
      duration: duration || null,
      stage: stage || "recovery",
      pain: parseInt(pain) || 5,
      notes: notes || null
    });
    res.redirect("/calendar");
  } catch (err) {
    console.error("Error creating injury:", err);
    res.redirect("/survey");
  }
});
app.get("/calendar", requireAuth, (req, res) => {
  const user = res.locals.user;
  const now = /* @__PURE__ */ new Date();
  const year = parseInt(req.query.year) || now.getFullYear();
  const month = parseInt(req.query.month) || now.getMonth() + 1;
  const calendarData = getCalendarData(user.id, year, month);
  const calendarDays = generateCalendarDays(year, month, calendarData);
  const streak = getStreak(user.id);
  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
  ];
  const weekStartDate = getWeekStartDate(now);
  const weeklyRecap = getWeeklyRecap(user.id, weekStartDate);
  res.render("calendar", {
    pageTitle: "Calendar",
    activePage: "calendar",
    year,
    month,
    monthName: monthNames[month - 1],
    prevYear: month === 1 ? year - 1 : year,
    prevMonth: month === 1 ? 12 : month - 1,
    nextYear: month === 12 ? year + 1 : year,
    nextMonth: month === 12 ? 1 : month + 1,
    calendarDays,
    streak,
    weeklyRecap
  });
});
app.get("/calendar/day/:date", requireAuth, (req, res) => {
  const user = res.locals.user;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id);
  const planRecord = getDailyPlan(user.id, date);
  let plan = null;
  let checklistItems = [];
  if (planRecord) {
    try {
      plan = JSON.parse(planRecord.planJson);
      checklistItems = getChecklistItems(planRecord.id);
    } catch (e) {
    }
  }
  const diary = getDailyDiary(user.id, date);
  const weekStartDate = getWeekStartDate(new Date(date));
  const weeklyRecap = getWeeklyRecap(user.id, weekStartDate);
  const recentDiaries = getDiaryEntries(user.id, 7);
  const avgPain = recentDiaries.length > 0 ? recentDiaries.reduce((sum, d) => sum + d.pain, 0) / recentDiaries.length : 0;
  const highPainWarning = avgPain >= 7;
  const dateObj = /* @__PURE__ */ new Date(date + "T12:00:00");
  const formattedDate = dateObj.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
  res.render("calendar-day", {
    pageTitle: formattedDate,
    activePage: "calendar",
    date,
    formattedDate,
    plan,
    checklistItems,
    diary,
    weeklyRecap,
    highPainWarning,
    activeInjury
  });
});
app.post("/calendar/day/:date/generate", requireAuth, async (req, res) => {
  const user = res.locals.user;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id);
  const diary = getDailyDiary(user.id, date);
  const plan = generateRuleBasedPlan(activeInjury, diary);
  const planId = createDailyPlan({
    userId: user.id,
    injuryId: activeInjury?.id,
    date,
    planJson: JSON.stringify(plan)
  });
  ["workout", "recovery", "nutrition"].forEach((category) => {
    plan[category].forEach((item) => {
      createChecklistItem({
        planId: Number(planId),
        category,
        title: item.title,
        details: item.details
      });
    });
  });
  res.redirect(`/calendar/day/${date}`);
});
app.post("/calendar/day/:date/regenerate", requireAuth, (req, res) => {
  const user = res.locals.user;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id);
  const diary = getDailyDiary(user.id, date);
  const plan = generateRuleBasedPlan(activeInjury, diary);
  const planId = createDailyPlan({
    userId: user.id,
    injuryId: activeInjury?.id,
    date,
    planJson: JSON.stringify(plan)
  });
  ["workout", "recovery", "nutrition"].forEach((category) => {
    plan[category].forEach((item) => {
      createChecklistItem({
        planId: Number(planId),
        category,
        title: item.title,
        details: item.details
      });
    });
  });
  res.redirect(`/calendar/day/${date}`);
});
app.post("/calendar/day/:date/checklist", requireAuth, (req, res) => {
  const date = req.params.date;
  Object.keys(req.body).forEach((key) => {
    if (key.startsWith("completed_")) {
      const id = parseInt(key.replace("completed_", ""));
      updateChecklistItem(id, { completed: 1 });
    }
    if (key.startsWith("difficulty_") && req.body[key]) {
      const id = parseInt(key.replace("difficulty_", ""));
      updateChecklistItem(id, { difficulty: req.body[key] });
    }
    if (key.startsWith("pain_") && req.body[key]) {
      const id = parseInt(key.replace("pain_", ""));
      updateChecklistItem(id, { painChange: req.body[key] });
    }
  });
  res.redirect(`/calendar/day/${date}`);
});
app.post("/calendar/day/:date/diary", requireAuth, (req, res) => {
  const user = res.locals.user;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id);
  const { pain, fatigue, sleep, trained, memo } = req.body;
  saveDailyDiary({
    userId: user.id,
    injuryId: activeInjury?.id,
    date,
    pain: parseInt(pain) || 5,
    fatigue: parseInt(fatigue) || 5,
    sleep: parseInt(sleep) || 5,
    trained: parseInt(trained) || 0,
    memo: memo || null
  });
  res.redirect(`/calendar/day/${date}`);
});
app.post("/calendar/day/:date/recap", requireAuth, async (req, res) => {
  const user = res.locals.user;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id);
  const weekStartDate = getWeekStartDate(new Date(date));
  const recentDiaries = getDiaryEntries(user.id, 7);
  let recapText = "";
  if (recentDiaries.length === 0) {
    recapText = "Not enough data for a weekly recap. Complete a few diary entries first.";
  } else {
    const avgPain = recentDiaries.reduce((sum, d) => sum + d.pain, 0) / recentDiaries.length;
    const avgFatigue = recentDiaries.reduce((sum, d) => sum + d.fatigue, 0) / recentDiaries.length;
    const avgSleep = recentDiaries.reduce((sum, d) => sum + d.sleep, 0) / recentDiaries.length;
    const trainingDays = recentDiaries.filter((d) => d.trained).length;
    recapText = `Over the past ${recentDiaries.length} days, your average pain level was ${avgPain.toFixed(1)}/10, `;
    recapText += `fatigue averaged ${avgFatigue.toFixed(1)}/10, and sleep quality was ${avgSleep.toFixed(1)}/10. `;
    recapText += `You trained on ${trainingDays} day(s). `;
    if (avgPain >= 7) {
      recapText += "Your pain levels have been consistently high. Consider consulting a qualified professional for personalized guidance. ";
    } else if (avgPain <= 3) {
      recapText += "Great progress! Your pain levels are low, indicating good recovery. ";
    }
    if (avgSleep < 6) {
      recapText += "Consider focusing on improving sleep quality, as it's crucial for recovery. ";
    }
    recapText += "Remember, this is general guidance only and not medical advice.";
  }
  saveWeeklyRecap({
    userId: user.id,
    injuryId: activeInjury?.id,
    weekStartDate,
    recapText
  });
  res.redirect(`/calendar/day/${date}`);
});
app.get("/search", requireAuth, (req, res) => {
  const selectedBodyPart = req.query.bodyPart;
  const guidance = selectedBodyPart ? guidanceLibrary[selectedBodyPart] : null;
  res.render("search", {
    pageTitle: "Search",
    activePage: "search",
    bodyParts: guidanceLibrary,
    selectedBodyPart,
    guidance,
    searchQuery: null,
    aiResult: null,
    aiError: null
  });
});
app.post("/search/ai", requireAuth, async (req, res) => {
  const { query } = req.body;
  if (!query) {
    return res.render("search", {
      pageTitle: "Search",
      activePage: "search",
      bodyParts: guidanceLibrary,
      selectedBodyPart: null,
      guidance: null,
      searchQuery: query,
      aiResult: null,
      aiError: "Please enter a search query."
    });
  }
  if (!process.env.AI_INTEGRATIONS_OPENAI_API_KEY) {
    return res.render("search", {
      pageTitle: "Search",
      activePage: "search",
      bodyParts: guidanceLibrary,
      selectedBodyPart: null,
      guidance: null,
      searchQuery: query,
      aiResult: null,
      aiError: "AI search is not configured. Browse the curated library below instead."
    });
  }
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{
        role: "user",
        content: `You are a helpful sports recovery assistant. Provide general information about: "${query}"

IMPORTANT RULES:
- Provide general educational information only
- Never give specific medical advice, diagnoses, or treatment recommendations
- Do not suggest specific dosages of supplements or medications
- Always remind the user to consult a healthcare professional for personalized guidance
- Keep the response concise (2-3 paragraphs max)
- Focus on general wellness and recovery awareness`
      }],
      max_tokens: 400,
      temperature: 0.7
    });
    const aiResult = response.choices[0]?.message?.content || "Unable to generate response.";
    res.render("search", {
      pageTitle: "Search",
      activePage: "search",
      bodyParts: guidanceLibrary,
      selectedBodyPart: null,
      guidance: null,
      searchQuery: query,
      aiResult,
      aiError: null
    });
  } catch (err) {
    console.error("AI search error:", err);
    res.render("search", {
      pageTitle: "Search",
      activePage: "search",
      bodyParts: guidanceLibrary,
      selectedBodyPart: null,
      guidance: null,
      searchQuery: query,
      aiResult: null,
      aiError: "Failed to search. Please try again or browse the library below."
    });
  }
});
app.get("/status", (req, res) => {
  res.json({ status: "ok" });
});
app.listen(PORT, "0.0.0.0", () => {
  console.log(`BioMotion.AI server running on port ${PORT}`);
  initDatabase();
  seedDemoData();
});
