import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import path from "path";
import fs from "fs";
import OpenAI from "openai";
import bcrypt from "bcryptjs";
import { createProxyMiddleware } from "http-proxy-middleware";
import {
  initDatabase,
  getUser,
  getUserByEmail,
  createUser,
  updateUser,
  getInjuries,
  getInjury,
  createInjury,
  getActiveInjury,
  getDailyPlan,
  createDailyPlan,
  getChecklistItems,
  createChecklistItem,
  updateChecklistItem,
  getDailyDiary,
  getDiaryEntries,
  saveDailyDiary,
  getWeeklyRecap,
  saveWeeklyRecap,
  getCalendarData,
  getStreak,
  seedDemoData,
  getSuggestions,
  getSuggestionById,
  createSuggestions,
  getDailyTasks,
  getDailyTask,
  createDailyTask,
  toggleDailyTask,
  getTaskStatus
} from "./db";
import { createTranslator, localeNames, supportedLocales } from "./i18n";

const app = express();
const PORT = process.env.NODE_ENV === 'production' ? 8081 : 5000;

const guidanceLibraryPath = path.join(process.cwd(), "server", "data", "guidanceLibrary.json");
let guidanceLibrary: Record<string, any> = {};
try {
  guidanceLibrary = JSON.parse(fs.readFileSync(guidanceLibraryPath, "utf-8"));
} catch (err) {
  console.error("Could not load guidance library:", err);
}

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

app.set("view engine", "ejs");
app.set("views", path.join(process.cwd(), "server", "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(process.cwd(), "server", "public")));

// CORS for mobile app and web app on different ports
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, X-Session-Id, Authorization');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(session({
  secret: process.env.SESSION_SECRET || "biomotion-secret-key-change-in-production",
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 30 * 24 * 60 * 60 * 1000 }
}));

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

// Language middleware: sets req.lang based on DB, cookie, or default
// Priority: 1. Logged-in user's DB language, 2. Cookie, 3. Default 'en'
app.use((req, res, next) => {
  let locale = 'en';
  
  // Check if user is logged in and has language preference in DB
  if (req.session.userId) {
    const user = getUser(req.session.userId) as any;
    if (user && user.language && supportedLocales.includes(user.language)) {
      locale = user.language;
    }
  }
  
  // Fallback to cookie if no DB preference
  if (locale === 'en' && req.cookies.locale && supportedLocales.includes(req.cookies.locale)) {
    locale = req.cookies.locale;
  }
  
  res.locals.locale = locale;
  res.locals.lang = locale; // Alias for templates
  res.locals.t = createTranslator(locale);
  res.locals.localeNames = localeNames;
  res.locals.supportedLocales = supportedLocales;
  next();
});

app.get("/language/:locale", (req, res) => {
  const { locale } = req.params;
  if (supportedLocales.includes(locale)) {
    res.cookie("locale", locale, { maxAge: 365 * 24 * 60 * 60 * 1000 });
  }
  res.redirect(req.get("Referer") || "/");
});

// Language settings routes (accessible without full onboarding)
// POST /settings/language - Update language preference
app.post("/settings/language", (req, res) => {
  const { language } = req.body;
  
  if (!language || !supportedLocales.includes(language)) {
    return res.status(400).json({ ok: false, error: "Invalid language" });
  }
  
  // Always set cookie for persistence
  res.cookie("locale", language, { maxAge: 365 * 24 * 60 * 60 * 1000 });
  
  // If user is logged in, save to database
  if (req.session.userId) {
    updateUser(req.session.userId, { language });
  }
  
  res.json({ ok: true });
});

// GET /settings/language - Get current language
app.get("/settings/language", (req, res) => {
  let language = 'en';
  
  if (req.session.userId) {
    const user = getUser(req.session.userId) as any;
    if (user && user.language) {
      language = user.language;
    }
  } else if (req.cookies.locale && supportedLocales.includes(req.cookies.locale)) {
    language = req.cookies.locale;
  }
  
  res.json({ language });
});

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!req.session.userId) {
    return res.redirect("/");
  }
  const user = getUser(req.session.userId);
  if (!user) {
    req.session.destroy(() => {});
    return res.redirect("/");
  }
  res.locals.user = user;
  next();
}

function requireOnboarding(req: express.Request, res: express.Response, next: express.NextFunction) {
  const user = res.locals.user as any;
  if (!user.onboardingCompleted) {
    return res.redirect("/onboarding/step1");
  }
  next();
}

// Helper: Get today's date as string
function getTodayDate(): string {
  return new Date().toISOString().split('T')[0];
}

// Helper: Get start of week
function getWeekStartDate(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day;
  d.setDate(diff);
  return d.toISOString().split('T')[0];
}

// Helper: Generate month calendar
function generateCalendarDays(year: number, month: number, calendarData: any[]) {
  const days = [];
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const today = getTodayDate();
  
  // Previous month days
  const startDay = firstDay.getDay();
  const prevMonth = new Date(year, month - 1, 0);
  for (let i = startDay - 1; i >= 0; i--) {
    const day = prevMonth.getDate() - i;
    const date = `${prevMonth.getFullYear()}-${String(prevMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    days.push({ day, date, isCurrentMonth: false, isToday: false, status: 'none' });
  }
  
  // Current month days
  for (let day = 1; day <= lastDay.getDate(); day++) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const planData = calendarData.find(p => p.date === date);
    let status = 'none';
    if (planData) {
      status = planData.completedCount === planData.totalCount && planData.totalCount > 0 ? 'completed' : 'planned';
    }
    days.push({ day, date, isCurrentMonth: true, isToday: date === today, status });
  }
  
  // Next month days
  const remainingDays = 42 - days.length;
  for (let day = 1; day <= remainingDays; day++) {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const date = `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    days.push({ day, date, isCurrentMonth: false, isToday: false, status: 'none' });
  }
  
  return days;
}

// Helper: Generate rule-based daily plan
function generateRuleBasedPlan(injury: any, diary: any) {
  const bodyPart = injury?.bodyPart || 'General';
  const stage = injury?.stage || 'recovery';
  const pain = diary?.pain || injury?.pain || 5;
  
  const plans: any = {
    workout: [],
    recovery: [],
    nutrition: []
  };
  
  if (stage === 'acute' || pain >= 7) {
    plans.workout = [
      { title: 'Rest day', details: 'Focus on rest and gentle movement only' },
      { title: 'Light walking', details: '10-15 minutes if comfortable' }
    ];
    plans.recovery = [
      { title: 'Ice application', details: '15-20 minutes, 3-4 times today' },
      { title: 'Elevation', details: 'Keep affected area elevated when resting' },
      { title: 'Gentle mobility', details: 'Pain-free range of motion exercises' }
    ];
    plans.nutrition = [
      { title: 'Stay hydrated', details: 'Aim for 8+ glasses of water' },
      { title: 'Anti-inflammatory foods', details: 'Consider foods rich in omega-3s' }
    ];
  } else if (stage === 'recovery') {
    plans.workout = [
      { title: 'Low-impact exercise', details: '20-30 minutes of swimming, cycling, or walking' },
      { title: 'Targeted strengthening', details: `Exercises for ${bodyPart} area` },
      { title: 'Core activation', details: 'Gentle core exercises for stability' }
    ];
    plans.recovery = [
      { title: 'Stretching routine', details: '10-15 minutes of targeted stretches' },
      { title: 'Foam rolling', details: 'Focus on tight areas around the injury' },
      { title: 'Heat or ice', details: 'Based on what feels better for you' }
    ];
    plans.nutrition = [
      { title: 'Protein intake', details: 'Support tissue repair with adequate protein' },
      { title: 'Colorful vegetables', details: 'Antioxidants for recovery support' },
      { title: 'Adequate sleep', details: 'Aim for 7-9 hours tonight' }
    ];
  } else {
    plans.workout = [
      { title: 'Sport-specific training', details: 'Gradual return to your sport activities' },
      { title: 'Strength training', details: 'Progressive loading for affected area' },
      { title: 'Cardio session', details: 'Moderate intensity for 30-45 minutes' }
    ];
    plans.recovery = [
      { title: 'Warm-up routine', details: 'Dynamic stretches before activity' },
      { title: 'Cool-down stretches', details: 'Post-workout flexibility work' },
      { title: 'Self-massage', details: 'Address any tight spots' }
    ];
    plans.nutrition = [
      { title: 'Pre-workout fuel', details: 'Carbs and protein before training' },
      { title: 'Recovery meal', details: 'Protein and carbs within 30 min post-workout' },
      { title: 'Hydration check', details: 'Monitor urine color for hydration status' }
    ];
  }
  
  return plans;
}

// Routes

// Auth page - show Login/Sign Up buttons
app.get("/", (req, res) => {
  if (req.session.userId) {
    const user = getUser(req.session.userId) as any;
    if (user && user.onboardingCompleted) {
      return res.redirect("/calendar");
    } else if (user) {
      return res.redirect("/onboarding/step1");
    }
  }
  res.render("auth");
});

// Login page
app.get("/login", (req, res) => {
  if (req.session.userId) {
    return res.redirect("/calendar");
  }
  res.render("login", { error: null });
});

app.post("/login", (req, res) => {
  const { email, password } = req.body;
  const t = res.locals.t;
  
  if (!email || !email.includes('@')) {
    return res.render("login", { error: t('auth.invalidEmail') });
  }
  
  if (!password) {
    return res.render("login", { error: t('auth.passwordRequired') });
  }

  const user = getUserByEmail(email) as any;
  
  if (!user) {
    return res.render("login", { error: t('auth.invalidCredentials') });
  }
  
  // Check password
  if (!user.password || !bcrypt.compareSync(password, user.password)) {
    return res.render("login", { error: t('auth.invalidCredentials') });
  }
  
  req.session.userId = user.id;
  
  if (!user.onboardingCompleted) {
    return res.redirect("/onboarding/step1");
  }
  
  res.redirect("/calendar");
});

// Sign Up page
app.get("/signup", (req, res) => {
  if (req.session.userId) {
    return res.redirect("/calendar");
  }
  res.render("signup", { error: null });
});

app.post("/signup", (req, res) => {
  const { email, password, confirmPassword } = req.body;
  const t = res.locals.t;
  
  // Validation
  if (!email || !email.includes('@')) {
    return res.render("signup", { error: t('auth.invalidEmail') });
  }
  
  if (!password || password.length < 8) {
    return res.render("signup", { error: t('auth.passwordMinLength') });
  }
  
  if (password !== confirmPassword) {
    return res.render("signup", { error: t('auth.passwordsDoNotMatch') });
  }
  
  // Check if email already exists
  const existingUser = getUserByEmail(email) as any;
  if (existingUser) {
    return res.render("signup", { error: t('auth.emailInUse') });
  }
  
  // Hash password and create user
  const hashedPassword = bcrypt.hashSync(password, 10);
  
  try {
    const userId = createUser(email, hashedPassword);
    req.session.userId = Number(userId);
    res.redirect("/signup/profile");
  } catch (err) {
    console.error("Error creating user:", err);
    res.render("signup", { error: "Failed to create account. Please try again." });
  }
});

// Profile collection during signup
app.get("/signup/profile", requireAuth, (req, res) => {
  res.render("signup-profile", { error: null });
});

app.post("/signup/profile", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  const { bodyPart, otherBodyPart, sport, otherSport } = req.body;
  const t = res.locals.t;
  
  // Determine final values
  let finalBodyPart = bodyPart;
  if (bodyPart === 'Other' && otherBodyPart) {
    finalBodyPart = `Other: ${otherBodyPart}`;
  }
  
  let finalSport = sport;
  if (sport === 'Other' && otherSport) {
    finalSport = `Other: ${otherSport}`;
  }
  
  if (!finalBodyPart || !finalSport) {
    return res.render("signup-profile", { error: "Please select both body part and sport." });
  }
  
  // Update user profile
  updateUser(user.id, {
    bodyPart: finalBodyPart,
    sport: finalSport
  });
  
  // Redirect to onboarding step 1 for detailed info
  res.redirect("/onboarding/step1");
});

app.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});

// Onboarding routes
app.get("/onboarding/step1", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  if (user.onboardingCompleted) {
    return res.redirect("/calendar");
  }
  res.render("onboarding-step1", { error: null });
});

app.post("/onboarding/step1", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  const { age, height, weight } = req.body;
  
  if (!age || !height || !weight) {
    return res.render("onboarding-step1", { error: "Please fill in all fields." });
  }
  
  updateUser(user.id, {
    age: parseInt(age),
    height: height,
    weight: weight
  });
  
  res.redirect("/onboarding/step2");
});

app.get("/onboarding/step2", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  if (user.onboardingCompleted) {
    return res.redirect("/calendar");
  }
  res.render("onboarding-step2", { error: null });
});

app.post("/onboarding/step2", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  const { bodyPart, side, startDate, duration, pain, stage, notes } = req.body;
  
  if (!bodyPart || !startDate || !duration || !stage) {
    return res.render("onboarding-step2", { error: "Please fill in all required fields." });
  }
  
  // Create injury
  createInjury({
    userId: user.id,
    bodyPart,
    side: side || null,
    startDate,
    duration,
    stage,
    pain: parseInt(pain) || 5,
    notes: notes || null
  });
  
  // Mark onboarding as completed
  updateUser(user.id, { onboardingCompleted: true });
  
  res.redirect("/calendar");
});

// Home page
app.get("/home", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const activeInjury = getActiveInjury(user.id) as any;
  const todayDiary = getDailyDiary(user.id, getTodayDate()) as any;
  const streak = getStreak(user.id);

  res.render("home", {
    pageTitle: "Home",
    activePage: "home",
    activeInjury,
    todayDiary,
    streak
  });
});

// Profile page
app.get("/profile", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const activeInjury = getActiveInjury(user.id) as any;

  res.render("profile", {
    pageTitle: "Profile",
    activePage: "profile",
    activeInjury
  });
});

app.post("/profile", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const { name, age, height, weight, sport, goal, injuryStartDate } = req.body;

  updateUser(user.id, {
    name: name || null,
    age: age ? parseInt(age) : undefined,
    height: height || null,
    weight: weight || null,
    sport: sport || null,
    goal: goal || null,
    injuryStartDate: injuryStartDate || null
  });

  res.redirect("/profile");
});

// Survey (Add Injury)
app.get("/survey", requireAuth, requireOnboarding, (req, res) => {
  res.render("survey", {
    pageTitle: "Add Injury",
    activePage: null
  });
});

app.post("/survey", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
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
      stage: stage || 'recovery',
      pain: parseInt(pain) || 5,
      notes: notes || null
    });

    res.redirect("/calendar");
  } catch (err) {
    console.error("Error creating injury:", err);
    res.redirect("/survey");
  }
});

// Calendar overview
app.get("/calendar", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const now = new Date();
  const year = parseInt(req.query.year as string) || now.getFullYear();
  const month = parseInt(req.query.month as string) || now.getMonth() + 1;
  
  const calendarData = getCalendarData(user.id, year, month);
  const calendarDays = generateCalendarDays(year, month, calendarData);
  const streak = getStreak(user.id);
  
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  
  const weekStartDate = getWeekStartDate(now);
  const weeklyRecap = getWeeklyRecap(user.id, weekStartDate) as any;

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

// Calendar day page
app.get("/calendar/day/:date", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id) as any;
  const error = req.query.error as string | undefined;
  
  // Get suggestions for preview
  const suggestionsRecord = getSuggestions(user.id, date) as any;
  let suggestions: any[] = [];
  if (suggestionsRecord) {
    try {
      suggestions = JSON.parse(suggestionsRecord.suggestionsJson);
    } catch (e) {
      console.error('Failed to parse suggestions:', e);
    }
  }
  
  // Get daily tasks (To-Do Mate style checklist)
  const tasks = getDailyTasks(user.id, date) as any[];
  
  // Legacy: plan and checklistItems (for backward compatibility)
  const planRecord = getDailyPlan(user.id, date) as any;
  let plan = null;
  let checklistItems: any[] = [];
  
  if (planRecord) {
    try {
      plan = JSON.parse(planRecord.planJson);
      checklistItems = getChecklistItems(planRecord.id) as any[];
    } catch (e) {}
  }
  
  const diary = getDailyDiary(user.id, date) as any;
  const weekStartDate = getWeekStartDate(new Date(date));
  const weeklyRecap = getWeeklyRecap(user.id, weekStartDate) as any;
  
  // Check for high pain warning
  const recentDiaries = getDiaryEntries(user.id, 7) as any[];
  const avgPain = recentDiaries.length > 0 
    ? recentDiaries.reduce((sum, d) => sum + d.pain, 0) / recentDiaries.length 
    : 0;
  const highPainWarning = avgPain >= 7;

  const dateObj = new Date(date + 'T12:00:00');
  const formattedDate = dateObj.toLocaleDateString('en-US', { 
    weekday: 'long', 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });

  res.render("calendar-day", {
    pageTitle: formattedDate,
    activePage: "calendar",
    date,
    formattedDate,
    plan,
    checklistItems,
    suggestions,
    suggestionsId: suggestionsRecord?.id,
    tasks,
    diary,
    weeklyRecap,
    highPainWarning,
    activeInjury,
    error
  });
});

// Generate plan
app.post("/calendar/day/:date/generate", requireAuth, requireOnboarding, async (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  
  console.log(`[Web Generate Plan] User ${user.id}, date: ${date}`);
  
  try {
    const activeInjury = getActiveInjury(user.id) as any;
    const diary = getDailyDiary(user.id, date) as any;
    
    console.log(`[Web Generate Plan] Active injury: ${activeInjury?.id || 'none'}, Diary: ${diary ? 'exists' : 'none'}`);
    
    const plan = generateRuleBasedPlan(activeInjury, diary);
    
    console.log(`[Web Generate Plan] Generated plan with ${plan.workout.length} workout, ${plan.recovery.length} recovery, ${plan.nutrition.length} nutrition items`);
    
    // Store plan - use null for undefined injuryId to satisfy foreign key constraint
    const planId = createDailyPlan({
      userId: user.id,
      injuryId: activeInjury?.id ?? null,
      date,
      planJson: JSON.stringify(plan)
    });
    
    console.log(`[Web Generate Plan] Created plan ID: ${planId}`);
    
    // Create checklist items
    ['workout', 'recovery', 'nutrition'].forEach(category => {
      plan[category].forEach((item: any) => {
        createChecklistItem({
          planId: Number(planId),
          category,
          title: item.title,
          details: item.details
        });
      });
    });
    
    console.log(`[Web Generate Plan] Created checklist items successfully`);
    
    res.redirect(`/calendar/day/${date}`);
  } catch (err: any) {
    console.error(`[Web Generate Plan] Error:`, err);
    res.redirect(`/calendar/day/${date}?error=Failed to generate plan`);
  }
});

// Regenerate plan
app.post("/calendar/day/:date/regenerate", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  
  console.log(`[Web Regenerate Plan] User ${user.id}, date: ${date}`);
  
  try {
    const activeInjury = getActiveInjury(user.id) as any;
    const diary = getDailyDiary(user.id, date) as any;
    
    const plan = generateRuleBasedPlan(activeInjury, diary);
    
    // Store plan - use null for undefined injuryId
    const planId = createDailyPlan({
      userId: user.id,
      injuryId: activeInjury?.id ?? null,
      date,
      planJson: JSON.stringify(plan)
    });
    
    console.log(`[Web Regenerate Plan] Created plan ID: ${planId}`);
    
    ['workout', 'recovery', 'nutrition'].forEach(category => {
      plan[category].forEach((item: any) => {
        createChecklistItem({
          planId: Number(planId),
          category,
          title: item.title,
          details: item.details
        });
      });
    });
    
    res.redirect(`/calendar/day/${date}`);
  } catch (err: any) {
    console.error(`[Web Regenerate Plan] Error:`, err);
    res.redirect(`/calendar/day/${date}?error=Failed to regenerate plan`);
  }
});

// Update checklist (legacy)
app.post("/calendar/day/:date/checklist", requireAuth, requireOnboarding, (req, res) => {
  const date = req.params.date;
  
  Object.keys(req.body).forEach(key => {
    if (key.startsWith('completed_')) {
      const id = parseInt(key.replace('completed_', ''));
      updateChecklistItem(id, { completed: 1 });
    }
    if (key.startsWith('difficulty_') && req.body[key]) {
      const id = parseInt(key.replace('difficulty_', ''));
      updateChecklistItem(id, { difficulty: req.body[key] });
    }
    if (key.startsWith('pain_') && req.body[key]) {
      const id = parseInt(key.replace('pain_', ''));
      updateChecklistItem(id, { painChange: req.body[key] });
    }
  });
  
  res.redirect(`/calendar/day/${date}`);
});

// ==================== TO-DO MATE STYLE ROUTES ====================

// Generate suggestions (preview only, not applied yet)
app.post("/calendar/suggestions/generate/:date", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  
  console.log(`[Generate Suggestions] Route hit for user ${user.id}, date: ${date}`);
  
  try {
    const activeInjury = getActiveInjury(user.id) as any;
    const diary = getDailyDiary(user.id, date) as any;
    
    // Generate rule-based suggestions
    const plan = generateRuleBasedPlan(activeInjury, diary);
    
    // Flatten suggestions with category info
    const suggestions: any[] = [];
    ['workout', 'recovery', 'nutrition'].forEach(category => {
      plan[category].forEach((item: any) => {
        suggestions.push({
          category,
          title: item.title,
          details: item.details
        });
      });
    });
    
    // Store suggestions
    const suggestionsId = createSuggestions({
      userId: user.id,
      injuryId: activeInjury?.id ?? null,
      date,
      provider: 'rule',
      suggestionsJson: JSON.stringify(suggestions)
    });
    
    console.log(`[Generate Suggestions] Created ${suggestions.length} suggestions, ID: ${suggestionsId}`);
    
    res.redirect(`/calendar/day/${date}`);
  } catch (err: any) {
    console.error(`[Generate Suggestions] Error:`, err);
    res.redirect(`/calendar/day/${date}?error=Failed to generate suggestions`);
  }
});

// Apply single task from suggestions
app.post("/calendar/tasks/apply/:suggestionId/:index", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const suggestionId = parseInt(req.params.suggestionId);
  const index = parseInt(req.params.index);
  
  console.log(`[Apply Task] Route hit for suggestionId: ${suggestionId}, index: ${index}`);
  
  // Validate params
  if (isNaN(suggestionId) || isNaN(index)) {
    console.error(`[Apply Task] Invalid params: suggestionId=${req.params.suggestionId}, index=${req.params.index}`);
    return res.redirect('/calendar?error=Invalid request');
  }
  
  try {
    const suggestionsRecord = getSuggestionById(suggestionId) as any;
    if (!suggestionsRecord) {
      console.error(`[Apply Task] Suggestion not found: ${suggestionId}`);
      return res.redirect('/calendar?error=Suggestions not found');
    }
    
    // Ownership check
    if (suggestionsRecord.userId !== user.id) {
      console.error(`[Apply Task] Ownership check failed: user ${user.id} != record user ${suggestionsRecord.userId}`);
      return res.redirect('/calendar?error=Access denied');
    }
    
    let suggestions: any[];
    try {
      suggestions = JSON.parse(suggestionsRecord.suggestionsJson);
    } catch (parseErr) {
      console.error(`[Apply Task] JSON parse error:`, parseErr);
      return res.redirect(`/calendar/day/${suggestionsRecord.date}?error=Invalid suggestions data`);
    }
    
    if (!Array.isArray(suggestions) || index < 0 || index >= suggestions.length) {
      console.error(`[Apply Task] Invalid index: ${index}, suggestions length: ${suggestions?.length || 0}`);
      return res.redirect(`/calendar/day/${suggestionsRecord.date}?error=Invalid task index`);
    }
    
    const suggestion = suggestions[index];
    if (!suggestion || !suggestion.title) {
      console.error(`[Apply Task] Invalid suggestion at index ${index}`);
      return res.redirect(`/calendar/day/${suggestionsRecord.date}?error=Invalid suggestion`);
    }
    
    const activeInjury = getActiveInjury(user.id) as any;
    
    createDailyTask({
      userId: user.id,
      injuryId: activeInjury?.id ?? null,
      date: suggestionsRecord.date,
      category: suggestion.category || 'custom',
      title: suggestion.title,
      details: suggestion.details || null,
      source: 'ai'
    });
    
    console.log(`[Apply Task] Applied task: ${suggestion.title}`);
    
    res.redirect(`/calendar/day/${suggestionsRecord.date}`);
  } catch (err: any) {
    console.error(`[Apply Task] Error:`, err);
    res.redirect('/calendar?error=Failed to apply task');
  }
});

// Apply all tasks from suggestions
app.post("/calendar/tasks/apply_all/:suggestionId", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const suggestionId = parseInt(req.params.suggestionId);
  
  console.log(`[Apply All Tasks] Route hit for suggestionId: ${suggestionId}`);
  
  // Validate params
  if (isNaN(suggestionId)) {
    console.error(`[Apply All Tasks] Invalid suggestionId: ${req.params.suggestionId}`);
    return res.redirect('/calendar?error=Invalid request');
  }
  
  try {
    const suggestionsRecord = getSuggestionById(suggestionId) as any;
    if (!suggestionsRecord) {
      console.error(`[Apply All Tasks] Suggestion not found: ${suggestionId}`);
      return res.redirect('/calendar?error=Suggestions not found');
    }
    
    // Ownership check
    if (suggestionsRecord.userId !== user.id) {
      console.error(`[Apply All Tasks] Ownership check failed: user ${user.id} != record user ${suggestionsRecord.userId}`);
      return res.redirect('/calendar?error=Access denied');
    }
    
    let suggestions: any[];
    try {
      suggestions = JSON.parse(suggestionsRecord.suggestionsJson);
    } catch (parseErr) {
      console.error(`[Apply All Tasks] JSON parse error:`, parseErr);
      return res.redirect(`/calendar/day/${suggestionsRecord.date}?error=Invalid suggestions data`);
    }
    
    if (!Array.isArray(suggestions) || suggestions.length === 0) {
      console.error(`[Apply All Tasks] No valid suggestions to apply`);
      return res.redirect(`/calendar/day/${suggestionsRecord.date}?error=No suggestions to apply`);
    }
    
    const activeInjury = getActiveInjury(user.id) as any;
    let appliedCount = 0;
    
    suggestions.forEach((suggestion: any) => {
      if (suggestion && suggestion.title) {
        createDailyTask({
          userId: user.id,
          injuryId: activeInjury?.id ?? null,
          date: suggestionsRecord.date,
          category: suggestion.category || 'custom',
          title: suggestion.title,
          details: suggestion.details || null,
          source: 'ai'
        });
        appliedCount++;
      }
    });
    
    console.log(`[Apply All Tasks] Applied ${appliedCount} tasks`);
    
    res.redirect(`/calendar/day/${suggestionsRecord.date}`);
  } catch (err: any) {
    console.error(`[Apply All Tasks] Error:`, err);
    res.redirect('/calendar?error=Failed to apply tasks');
  }
});

// Add custom task
app.post("/calendar/tasks/add/:date", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  const { category, title, details } = req.body;
  
  console.log(`[Add Custom Task] Route hit for date: ${date}, title: ${title}`);
  
  if (!title) {
    return res.redirect(`/calendar/day/${date}?error=Task title is required`);
  }
  
  try {
    const activeInjury = getActiveInjury(user.id) as any;
    
    createDailyTask({
      userId: user.id,
      injuryId: activeInjury?.id ?? null,
      date,
      category: category || 'custom',
      title,
      details: details || null,
      source: 'custom'
    });
    
    console.log(`[Add Custom Task] Added custom task: ${title}`);
    
    res.redirect(`/calendar/day/${date}`);
  } catch (err: any) {
    console.error(`[Add Custom Task] Error:`, err);
    res.redirect(`/calendar/day/${date}?error=Failed to add task`);
  }
});

// Toggle task completion
app.post("/calendar/tasks/toggle/:taskId", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const taskId = parseInt(req.params.taskId);
  
  console.log(`[Toggle Task] Route hit for taskId: ${taskId}`);
  
  // Validate params
  if (isNaN(taskId)) {
    console.error(`[Toggle Task] Invalid taskId: ${req.params.taskId}`);
    return res.redirect('/calendar?error=Invalid request');
  }
  
  try {
    const task = getDailyTask(taskId) as any;
    if (!task) {
      console.error(`[Toggle Task] Task not found: ${taskId}`);
      return res.redirect('/calendar?error=Task not found');
    }
    
    // Ownership check - prevent cross-user access
    if (task.userId !== user.id) {
      console.error(`[Toggle Task] Ownership check failed: user ${user.id} != task user ${task.userId}`);
      return res.redirect('/calendar?error=Access denied');
    }
    
    toggleDailyTask(taskId);
    
    console.log(`[Toggle Task] Toggled task ${taskId} (${task.title})`);
    
    res.redirect(`/calendar/day/${task.date}`);
  } catch (err: any) {
    console.error(`[Toggle Task] Error:`, err);
    res.redirect('/calendar?error=Failed to toggle task');
  }
});

// Save diary
app.post("/calendar/day/:date/diary", requireAuth, requireOnboarding, (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id) as any;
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

// Generate weekly recap
app.post("/calendar/day/:date/recap", requireAuth, requireOnboarding, async (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id) as any;
  const weekStartDate = getWeekStartDate(new Date(date));
  const recentDiaries = getDiaryEntries(user.id, 7) as any[];
  
  let recapText = "";
  
  if (recentDiaries.length === 0) {
    recapText = "Not enough data for a weekly recap. Complete a few diary entries first.";
  } else {
    const avgPain = recentDiaries.reduce((sum, d) => sum + d.pain, 0) / recentDiaries.length;
    const avgFatigue = recentDiaries.reduce((sum, d) => sum + d.fatigue, 0) / recentDiaries.length;
    const avgSleep = recentDiaries.reduce((sum, d) => sum + d.sleep, 0) / recentDiaries.length;
    const trainingDays = recentDiaries.filter(d => d.trained).length;
    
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

// Search page
app.get("/search", requireAuth, requireOnboarding, (req, res) => {
  const selectedBodyPart = req.query.bodyPart as string;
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

// AI search
app.post("/search/ai", requireAuth, requireOnboarding, async (req, res) => {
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

// ========== REST API ENDPOINTS ==========

// Session store for mobile app (simple in-memory for now)
const mobileSessions: Record<string, number> = {};

function apiAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const sessionId = req.headers['x-session-id'] as string;
  if (sessionId && mobileSessions[sessionId]) {
    const userId = mobileSessions[sessionId];
    const user = getUser(userId);
    if (user) {
      res.locals.user = user;
      return next();
    }
  }
  
  if (req.session.userId) {
    const user = getUser(req.session.userId);
    if (user) {
      res.locals.user = user;
      return next();
    }
  }
  
  res.status(401).json({ error: "Unauthorized" });
}

// Auth API
app.post("/api/auth/login", (req, res) => {
  const { email } = req.body;
  
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: "Invalid email" });
  }

  let user = getUserByEmail(email) as any;
  
  if (!user) {
    const userId = createUser(email);
    user = getUser(Number(userId));
  }

  const sessionId = Math.random().toString(36).substring(2) + Date.now().toString(36);
  mobileSessions[sessionId] = user.id;
  req.session.userId = user.id;

  res.json({ user, sessionId });
});

app.post("/api/auth/logout", apiAuth, (req, res) => {
  const sessionId = req.headers['x-session-id'] as string;
  if (sessionId) {
    delete mobileSessions[sessionId];
  }
  req.session.destroy(() => {});
  res.json({ success: true });
});

app.get("/api/auth/me", apiAuth, (req, res) => {
  res.json({ user: res.locals.user });
});

// User API
app.put("/api/user", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const { name, age, height, weight, sport, goal, injuryStartDate } = req.body;

  updateUser(user.id, {
    name: name || undefined,
    age: age ? parseInt(age) : undefined,
    height: height || undefined,
    weight: weight || undefined,
    sport: sport || undefined,
    goal: goal || undefined,
    injuryStartDate: injuryStartDate || undefined
  });

  const updatedUser = getUser(user.id);
  res.json({ user: updatedUser });
});

// Home API
app.get("/api/home", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const activeInjury = getActiveInjury(user.id);
  const todayDiary = getDailyDiary(user.id, getTodayDate());
  const streak = getStreak(user.id);

  res.json({ activeInjury, todayDiary, streak });
});

// Injuries API
app.get("/api/injuries", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const injuries = getInjuries(user.id);
  res.json({ injuries });
});

app.get("/api/injuries/active", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const injury = getActiveInjury(user.id);
  res.json({ injury });
});

app.post("/api/injuries", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const { bodyPart, side, startDate, duration, stage, pain, notes } = req.body;

  if (!bodyPart) {
    return res.status(400).json({ error: "Body part required" });
  }

  const injuryId = createInjury({
    userId: user.id,
    bodyPart,
    side: side || null,
    startDate: startDate || getTodayDate(),
    duration: duration || null,
    stage: stage || 'recovery',
    pain: parseInt(pain) || 5,
    notes: notes || null
  });

  res.json({ id: injuryId });
});

// Calendar API - Note: More specific routes must come first
app.get("/api/calendar/day/:date", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id) as any;
  
  console.log(`[GET Day] User ${user.id}, date: ${date}`);
  
  const planRecord = getDailyPlan(user.id, date) as any;
  let plan = null;
  let checklist: any[] = [];
  
  console.log(`[GET Day] Plan record: ${planRecord ? `ID ${planRecord.id}` : 'null'}`);
  
  if (planRecord) {
    try {
      plan = JSON.parse(planRecord.planJson);
      checklist = getChecklistItems(planRecord.id) as any[];
      console.log(`[GET Day] Plan parsed successfully, checklist items: ${checklist.length}`);
    } catch (e) {
      console.log(`[GET Day] Error parsing plan: ${e}`);
    }
  }
  
  const diary = getDailyDiary(user.id, date);
  const weekStartDate = getWeekStartDate(new Date(date));
  const recap = getWeeklyRecap(user.id, weekStartDate);

  res.json({ plan, checklist, diary, recap, activeInjury });
});

app.post("/api/calendar/day/:date/generate", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  
  console.log(`[Generate Plan] User ${user.id}, date: ${date}`);
  
  try {
    const activeInjury = getActiveInjury(user.id) as any;
    const diary = getDailyDiary(user.id, date) as any;
    
    console.log(`[Generate Plan] Active injury: ${activeInjury?.id || 'none'}, Diary: ${diary ? 'exists' : 'none'}`);
    
    const plan = generateRuleBasedPlan(activeInjury, diary);
    
    console.log(`[Generate Plan] Generated plan with workout: ${plan.workout.length}, recovery: ${plan.recovery.length}, nutrition: ${plan.nutrition.length}`);
    
    // Explicitly use null instead of undefined for foreign key
    const planId = createDailyPlan({
      userId: user.id,
      injuryId: activeInjury?.id ?? null,
      date,
      planJson: JSON.stringify(plan)
    });
    
    console.log(`[Generate Plan] Created plan ID: ${planId}`);
    
    ['workout', 'recovery', 'nutrition'].forEach(category => {
      plan[category].forEach((item: any) => {
        createChecklistItem({
          planId: Number(planId),
          category,
          title: item.title,
          details: item.details
        });
      });
    });
    
    console.log(`[Generate Plan] Created checklist items successfully`);
    
    res.json({ success: true, planId });
  } catch (err: any) {
    console.error("Generate plan error:", err);
    res.status(500).json({ error: err.message || "Failed to generate plan" });
  }
});

app.post("/api/calendar/day/:date/checklist", apiAuth, (req, res) => {
  const updates = req.body;
  
  if (updates.items) {
    updates.items.forEach((item: any) => {
      updateChecklistItem(item.id, {
        completed: item.completed ? 1 : 0,
        difficulty: item.difficulty,
        painChange: item.painChange
      });
    });
  }
  
  res.json({ success: true });
});

app.post("/api/calendar/day/:date/diary", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id) as any;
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
  
  res.json({ success: true });
});

app.post("/api/calendar/day/:date/recap", apiAuth, async (req, res) => {
  const user = res.locals.user as any;
  const date = req.params.date;
  const activeInjury = getActiveInjury(user.id) as any;
  const weekStartDate = getWeekStartDate(new Date(date));
  const recentDiaries = getDiaryEntries(user.id, 7) as any[];
  
  let recapText = "";
  
  if (recentDiaries.length === 0) {
    recapText = "Not enough data for a weekly recap.";
  } else {
    const avgPain = recentDiaries.reduce((sum, d) => sum + d.pain, 0) / recentDiaries.length;
    const avgFatigue = recentDiaries.reduce((sum, d) => sum + d.fatigue, 0) / recentDiaries.length;
    const avgSleep = recentDiaries.reduce((sum, d) => sum + d.sleep, 0) / recentDiaries.length;
    const trainingDays = recentDiaries.filter(d => d.trained).length;
    
    recapText = `Over the past ${recentDiaries.length} days, your average pain level was ${avgPain.toFixed(1)}/10, `;
    recapText += `fatigue averaged ${avgFatigue.toFixed(1)}/10, and sleep quality was ${avgSleep.toFixed(1)}/10. `;
    recapText += `You trained on ${trainingDays} day(s).`;
  }
  
  saveWeeklyRecap({
    userId: user.id,
    injuryId: activeInjury?.id,
    weekStartDate,
    recapText
  });
  
  res.json({ recapText });
});

// Monthly calendar - must come after more specific /day routes
app.get("/api/calendar/:year/:month", apiAuth, (req, res) => {
  const user = res.locals.user as any;
  const year = parseInt(req.params.year);
  const month = parseInt(req.params.month);
  
  const calendarData = getCalendarData(user.id, year, month);
  const days = generateCalendarDays(year, month, calendarData);
  const streak = getStreak(user.id);

  res.json({ days, streak });
});

// Search API
app.get("/api/search/library", apiAuth, (req, res) => {
  res.json({ bodyParts: guidanceLibrary });
});

app.post("/api/search/ai", apiAuth, async (req, res) => {
  const { query } = req.body;
  
  if (!query) {
    return res.status(400).json({ error: "Query required" });
  }

  if (!process.env.AI_INTEGRATIONS_OPENAI_API_KEY) {
    return res.status(503).json({ error: "AI not configured" });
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

    const result = response.choices[0]?.message?.content || "Unable to generate response.";
    res.json({ result });
  } catch (err) {
    console.error("AI search error:", err);
    res.status(500).json({ error: "AI search failed" });
  }
});

// In development, proxy all non-API requests to Expo Metro bundler
if (process.env.NODE_ENV === 'development') {
  const metroProxy = createProxyMiddleware({
    target: 'http://localhost:8081',
    changeOrigin: true,
    ws: true, // Enable WebSocket proxying for hot reload
    logger: console,
  });
  
  // Proxy everything that's not an API route to Metro
  app.use((req, res, next) => {
    // Skip API routes - they're already handled above
    if (req.path.startsWith('/api/')) {
      return next();
    }
    // Skip EJS web routes
    if (req.path === '/' || req.path.startsWith('/signup') || req.path.startsWith('/dashboard') || 
        req.path.startsWith('/injuries') || req.path.startsWith('/surveys') || 
        req.path.startsWith('/history') || req.path.startsWith('/calendar') ||
        req.path.startsWith('/logout') || req.path.startsWith('/language')) {
      return next();
    }
    // Proxy to Metro for Expo assets and bundles
    return metroProxy(req, res, next);
  });
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`BioMotion.AI server running on port ${PORT}`);
  
  // Initialize database after server starts listening for faster startup
  initDatabase();
  seedDemoData();
});
