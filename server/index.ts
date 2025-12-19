import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import path from "path";
import fs from "fs";
import OpenAI from "openai";
import { initDatabase, getUser, getUserByEmail, createUser, getInjuries, getInjury, createInjury, getSurveys, getLatestSurveys, createSurvey, updateUserLanguage } from "./db";
import { createTranslator, supportedLocales, localeNames } from "./i18n";

const app = express();
const PORT = 5000;

initDatabase();

const guidanceLibraryPath = path.join(__dirname, "..", "server", "data", "guidanceLibrary.json");
let guidanceLibrary: Record<string, any> = {};
try {
  guidanceLibrary = JSON.parse(fs.readFileSync(guidanceLibraryPath, "utf-8"));
} catch (err) {
  console.log("Note: Guidance library not found at build path, trying alternative...");
  try {
    const altPath = path.join(process.cwd(), "server", "data", "guidanceLibrary.json");
    guidanceLibrary = JSON.parse(fs.readFileSync(altPath, "utf-8"));
  } catch (err2) {
    console.error("Could not load guidance library:", err2);
  }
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

app.use(session({
  secret: process.env.SESSION_SECRET || "biomotion-secret-key-change-in-production",
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 30 * 24 * 60 * 60 * 1000 }
}));

declare module "express-session" {
  interface SessionData {
    userId?: number;
    locale?: string;
  }
}

// Language middleware - set translation function for all views
app.use((req, res, next) => {
  // Priority: 1. Logged-in user preference, 2. Cookie, 3. Session, 4. Default 'en'
  let locale = 'en';
  
  // First check cookie (persists across sessions for anonymous users)
  if (req.cookies.locale && supportedLocales.includes(req.cookies.locale)) {
    locale = req.cookies.locale;
  }
  
  // If user is logged in, their database preference takes priority
  if (req.session.userId) {
    const user = getUser(req.session.userId) as any;
    if (user && user.language && supportedLocales.includes(user.language)) {
      locale = user.language;
    }
  }
  
  // Store in session for this request (but don't rely on it for persistence)
  req.session.locale = locale;
  
  res.locals.locale = locale;
  res.locals.t = createTranslator(locale);
  res.locals.locales = localeNames;
  next();
});

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!req.session.userId) {
    return res.redirect("/signup");
  }
  const user = getUser(req.session.userId);
  if (!user) {
    req.session.destroy(() => {});
    return res.redirect("/signup");
  }
  res.locals.user = user;
  next();
}

app.get("/status", (req, res) => {
  res.json({ status: "ok" });
});

// Language switch route
app.get("/language/:locale", (req, res) => {
  const locale = req.params.locale;
  if (supportedLocales.includes(locale)) {
    req.session.locale = locale;
    // Set cookie with explicit path to cover entire site
    res.cookie('locale', locale, { 
      maxAge: 365 * 24 * 60 * 60 * 1000,
      path: '/',
      httpOnly: false
    });
    
    // If user is logged in, save preference to database
    if (req.session.userId) {
      updateUserLanguage(req.session.userId, locale);
    }
  }
  
  // Redirect back to the referring page or home
  const referer = req.get('Referer') || '/';
  res.redirect(referer);
});

app.get("/", (req, res) => {
  if (req.session.userId) {
    return res.redirect("/dashboard");
  }
  res.render("index", { user: null });
});

app.get("/signup", (req, res) => {
  if (req.session.userId) {
    return res.redirect("/dashboard");
  }
  res.render("signup", { user: null, error: null });
});

app.post("/signup", (req, res) => {
  const { name, email, height, weight, sport, sportCustom, goal } = req.body;

  if (!name || !email) {
    return res.render("signup", { user: null, error: res.locals.t('signup.required') });
  }

  // Handle custom sport - if "Other" is selected and custom is provided, use custom
  let finalSport = sport;
  if (sport === 'Other' && sportCustom && sportCustom.trim()) {
    finalSport = sportCustom.trim();
  }

  let user = getUserByEmail(email) as any;
  
  if (user) {
    req.session.userId = user.id;
    return res.redirect("/dashboard");
  }

  try {
    const language = req.session.locale || 'en';
    const userId = createUser({ email, name, height, weight, sport: finalSport, goal, language });
    req.session.userId = Number(userId);
    res.redirect("/dashboard");
  } catch (err) {
    console.error("Error creating user:", err);
    res.render("signup", { user: null, error: "Failed to create profile. Please try again." });
  }
});

app.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});

app.get("/dashboard", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  const injuries = getInjuries(user.id) as any[];
  const surveys = getSurveys(user.id) as any[];
  
  const latestInjury = injuries[0] || null;
  const latestSurvey = surveys[0] || null;
  const recentSurveys = surveys.slice(0, 10);

  res.render("dashboard", {
    user,
    page: "dashboard",
    latestInjury,
    latestSurvey,
    recentSurveys
  });
});

app.get("/injuries/new", requireAuth, (req, res) => {
  res.render("injuries-new", {
    user: res.locals.user,
    page: "add-injury"
  });
});

app.post("/injuries/new", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  const { bodyPart, side, duration, startDate, pain, stage, notes } = req.body;

  if (!bodyPart) {
    return res.render("injuries-new", {
      user,
      page: "add-injury",
      error: "Body part is required."
    });
  }

  try {
    const injuryId = createInjury({
      userId: user.id,
      bodyPart,
      side: side || null,
      duration: duration || null,
      startDate: startDate || null,
      stage: stage || null,
      pain: parseInt(pain) || 0,
      notes: notes || null
    });

    res.redirect(`/injuries/${injuryId}`);
  } catch (err) {
    console.error("Error creating injury:", err);
    res.render("injuries-new", {
      user,
      page: "add-injury",
      error: "Failed to log injury. Please try again."
    });
  }
});

app.get("/injuries/:id", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  const injuryId = parseInt(req.params.id);
  const injury = getInjury(injuryId, user.id) as any;

  if (!injury) {
    return res.redirect("/dashboard");
  }

  const guidance = guidanceLibrary[injury.bodyPart] || guidanceLibrary["Other"];

  res.render("injury-detail", {
    user,
    page: null,
    injury,
    guidance
  });
});

app.get("/surveys/new", requireAuth, (req, res) => {
  res.render("surveys-new", {
    user: res.locals.user,
    page: "add-survey"
  });
});

app.post("/surveys/new", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  const { fatigue, pain, sleep, trainingDone, note } = req.body;

  try {
    createSurvey({
      userId: user.id,
      fatigue: parseInt(fatigue) || 0,
      pain: parseInt(pain) || 0,
      sleep: parseInt(sleep) || 0,
      trainingDone: trainingDone === "1" ? 1 : 0,
      note: note || null
    });

    res.redirect("/dashboard");
  } catch (err) {
    console.error("Error creating survey:", err);
    res.render("surveys-new", {
      user,
      page: "add-survey",
      error: "Failed to submit survey. Please try again."
    });
  }
});

app.get("/history", requireAuth, (req, res) => {
  const user = res.locals.user as any;
  const injuries = getInjuries(user.id);
  const surveys = getSurveys(user.id);

  res.render("history", {
    user,
    page: "history",
    injuries,
    surveys
  });
});

app.post("/api/generate-summary", requireAuth, async (req, res) => {
  const user = res.locals.user as any;
  const { injuryId } = req.body;

  if (!process.env.AI_INTEGRATIONS_OPENAI_API_KEY) {
    return res.json({
      error: "AI summary is not available. Please configure an OpenAI API key to enable this feature."
    });
  }

  try {
    const injury = getInjury(injuryId, user.id) as any;
    if (!injury) {
      return res.json({ error: "Injury not found." });
    }

    const recentSurveys = getLatestSurveys(user.id, 3) as any[];

    const surveyInfo = recentSurveys.length > 0
      ? recentSurveys.map((s, i) => 
          `Survey ${i + 1} (${new Date(s.createdAt).toLocaleDateString()}): Fatigue ${s.fatigue}/10, Pain ${s.pain}/10, Sleep ${s.sleep}/10, Training: ${s.trainingDone ? 'Yes' : 'No'}${s.note ? `, Notes: ${s.note}` : ''}`
        ).join("\n")
      : "No recent surveys available.";

    const painTrend = recentSurveys.length >= 2
      ? recentSurveys[0].pain > recentSurveys[recentSurveys.length - 1].pain
        ? "increasing"
        : recentSurveys[0].pain < recentSurveys[recentSurveys.length - 1].pain
          ? "decreasing"
          : "stable"
      : "unknown";

    const prompt = `You are a helpful sports recovery assistant providing general awareness and guidance. You are NOT a medical professional and cannot diagnose, prescribe, or provide medical advice.

User Profile:
- Name: ${user.name}
- Sport: ${user.sport || 'Not specified'}
- Goal: ${user.goal || 'Not specified'}
- Height: ${user.height || 'Not specified'}
- Weight: ${user.weight || 'Not specified'}

Current Injury:
- Body Part: ${injury.bodyPart}${injury.side ? ` (${injury.side})` : ''}
- Pain Level: ${injury.pain}/10
- Stage: ${injury.stage || 'Not specified'}
- Duration: ${injury.duration || 'Not specified'}
- Start Date: ${injury.startDate || 'Not specified'}
- Notes: ${injury.notes || 'None'}

Recent Survey Data:
${surveyInfo}

Pain Trend: ${painTrend}

Please provide a brief, supportive summary (2-3 paragraphs) that:
1. Acknowledges their current situation with their ${injury.bodyPart} injury
2. Provides general awareness about recovery considerations for someone in the ${injury.stage || 'recovery'} stage
3. If pain is 7 or higher, or the trend is increasing, strongly recommend consulting a healthcare professional
4. Offer encouragement while emphasizing this is general guidance, not medical advice

Keep the tone supportive but clear that this is for awareness only. Never use definitive medical language or make specific treatment recommendations.`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 500,
      temperature: 0.7
    });

    const summary = response.choices[0]?.message?.content || "Unable to generate summary.";

    res.json({ summary });
  } catch (err) {
    console.error("Error generating AI summary:", err);
    res.json({ error: "Failed to generate summary. Please try again later." });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`BioMotion.AI server running on port ${PORT}`);
});
