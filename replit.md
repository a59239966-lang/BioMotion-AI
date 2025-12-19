# BioMotion.AI

A web application MVP that helps athletes track injuries and recovery with structured logs, curated exercise links, and AI-assisted summaries.

## Project Overview

BioMotion.AI is a Node.js/Express web application with server-side rendering using EJS templates. It provides athletes with tools to:
- Log and track injuries with detailed information
- Access curated recovery guidance and exercise videos
- Track fatigue, pain, and sleep with regular surveys
- Get AI-assisted summaries for awareness and guidance

**Important**: This is NOT a medical or diagnostic tool. It provides general training and recovery guidance only.

## Tech Stack

- **Backend**: Node.js with Express
- **Database**: SQLite with better-sqlite3
- **Templates**: EJS (server-side rendering)
- **Styling**: CSS (custom styles following design guidelines)
- **AI**: OpenAI integration via Replit AI Integrations (gpt-4o)
- **Session**: express-session with cookie-based storage

## Project Structure

```
/server
  /data
    guidanceLibrary.json  # Body part recovery guidance data
    biomotion.db          # SQLite database
  /public
    /css
      styles.css          # Main stylesheet
  /views
    layout.ejs            # Base template with header/footer
    index.ejs             # Landing page
    signup.ejs            # User signup form
    dashboard.ejs         # Main dashboard with quick actions
    injuries-new.ejs      # Add new injury form
    injury-detail.ejs     # Injury detail with guidance & AI summary
    surveys-new.ejs       # Recovery survey form
    history.ejs           # View all injuries and surveys
  db.ts                   # SQLite database setup and queries
  index.ts                # Main Express server
/design_guidelines.md     # Design specifications
/server/i18n
  index.ts              # i18n loader and translator function
  en.json               # English translations
  ko.json               # Korean translations
```

## Database Schema

### Users Table
- id (INTEGER PRIMARY KEY)
- email (TEXT UNIQUE)
- name (TEXT)
- height (TEXT)
- weight (TEXT)
- sport (TEXT) - includes custom sports when user selects "Other"
- goal (TEXT)
- language (TEXT DEFAULT 'en') - user's preferred language (en/ko)
- createdAt (TEXT)

### Injuries Table
- id (INTEGER PRIMARY KEY)
- userId (INTEGER FOREIGN KEY)
- bodyPart (TEXT)
- side (TEXT)
- duration (TEXT)
- startDate (TEXT)
- stage (TEXT)
- pain (INTEGER)
- notes (TEXT)
- createdAt (TEXT)

### Surveys Table
- id (INTEGER PRIMARY KEY)
- userId (INTEGER FOREIGN KEY)
- fatigue (INTEGER)
- pain (INTEGER)
- sleep (INTEGER)
- trainingDone (INTEGER)
- note (TEXT)
- createdAt (TEXT)

## Routes

- `GET /` - Landing page
- `GET /signup`, `POST /signup` - User registration (supports custom sport input)
- `GET /logout` - Logout user
- `GET /language/:locale` - Switch language (en/ko), persists via cookie
- `GET /dashboard` - Main dashboard (requires auth)
- `GET /injuries/new`, `POST /injuries/new` - Log new injury
- `GET /injuries/:id` - View injury detail with guidance
- `GET /surveys/new`, `POST /surveys/new` - Submit recovery survey
- `GET /history` - View all injuries and surveys
- `POST /api/generate-summary` - Generate AI summary for injury

## Internationalization (i18n)

The app supports English and Korean languages:
- **Translation files**: `server/i18n/en.json` and `server/i18n/ko.json`
- **Loader utility**: `server/i18n/index.ts` - createTranslator() function
- **Language persistence**: Cookie-based for anonymous users, database-stored for registered users
- **Language toggle**: Available on all pages (full version on landing/signup, compact in nav bar)

## Running the App

The app runs on port 5000. Start with:
```bash
npm run server:dev
```

Or use the workflow "Start dev servers" which runs both Expo (for legacy) and the Express server.

## AI Integration

Uses Replit AI Integrations for OpenAI access:
- No API key required (billed to Replit credits)
- Model: gpt-4o
- Features: Generates personalized recovery summaries based on user profile, injury details, and recent surveys

## Design Notes

- Clean, professional aesthetic suitable for health/fitness app
- Color-coded pain/fatigue levels (green 0-3, amber 4-6, red 7-10)
- Prominent disclaimer on every page
- Responsive design for mobile and desktop
