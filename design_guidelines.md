# BioMotion.AI Design Guidelines

## Design Philosophy
BioMotion.AI is a health and recovery tracking tool that requires a clean, professional, and trustworthy aesthetic. The design must communicate reliability while remaining approachable and easy to use for athletes of all technical levels.

## Architecture Decisions

### Authentication
- **No traditional auth required** - Email-based session identification only
- Signup flow is a simple form with name, email, height, weight, sport, and goal selection
- Store userId in session/cookie for subsequent visits
- No password, no SSO needed for MVP

### Navigation
- **Simple header navigation** across all pages:
  - Logo/brand (BioMotion.AI) on the left, links to dashboard
  - Main nav: Dashboard | Add Injury | Add Survey | History
  - Logout/change user option on the right
- **No tab navigation** - standard web page structure with persistent header

### Information Architecture
1. Landing page (/)
2. Signup (/signup)
3. Dashboard (/dashboard) - main hub after signup
4. Injury management:
   - New injury form (/injuries/new)
   - Injury list (/injuries)
   - Injury detail with guidance (/injuries/:id)
5. Survey flow:
   - New survey form (/surveys/new)
6. History view (/history)

## Design System

### Color Palette
- **Primary**: Deep blue (#2563EB) - conveys trust and professionalism
- **Secondary**: Teal (#0D9488) - represents recovery and health
- **Success**: Green (#10B981) - positive progress indicators
- **Warning**: Amber (#F59E0B) - moderate pain/fatigue levels
- **Danger**: Red (#EF4444) - high pain levels, critical alerts
- **Neutral grays**: 
  - Text: #1F2937 (dark gray)
  - Secondary text: #6B7280 (medium gray)
  - Borders: #E5E7EB (light gray)
  - Background: #F9FAFB (off-white)
  - White: #FFFFFF

### Typography
- **Font family**: System font stack (Arial, Helvetica, sans-serif) for fast loading
- **Headings**: 
  - H1: 32px, bold, #1F2937
  - H2: 24px, semibold, #1F2937
  - H3: 20px, semibold, #374151
- **Body**: 16px, regular, #1F2937, line-height 1.6
- **Small text**: 14px, #6B7280
- **Labels**: 14px, semibold, #374151

### Spacing System
- xs: 4px
- sm: 8px
- md: 16px
- lg: 24px
- xl: 32px
- 2xl: 48px

## Screen Specifications

### Landing Page (/)
- **Purpose**: Introduce the app and show disclaimer
- **Layout**:
  - Centered content, max-width 800px
  - Hero section with app name and tagline
  - Clear disclaimer box (warning color background, rounded corners)
  - Prominent "Get Started" CTA button
- **Components**: Hero heading, disclaimer card, primary button
- **Disclaimer styling**: Light amber background (#FEF3C7), amber border, warning icon

### Signup Page
- **Purpose**: Collect basic user profile
- **Layout**:
  - Centered form, max-width 500px
  - Single column form layout
  - Fields with adequate vertical spacing (md)
- **Components**: 
  - Text inputs (name, email, height, weight)
  - Dropdown (sport selection - include: Running, Cycling, Swimming, Weightlifting, Basketball, Football, Other)
  - Radio buttons (goal: Performance | Recovery | Flexibility)
  - Submit button (full width, primary color)
- **Form validation**: Show inline errors in red below invalid fields

### Dashboard
- **Purpose**: Main hub showing overview and quick actions
- **Layout**:
  - Max-width 1200px, centered
  - Grid layout: 2 columns on desktop, 1 column on mobile
  - Sticky disclaimer banner at top (collapsible)
- **Components**:
  - Welcome header with user name
  - Quick action cards (Add Injury, Add Survey) - prominent, equal size
  - Latest injury card (if exists) - shows body part, pain level, stage
  - Latest survey card (if exists) - shows date and key metrics
  - Pain/fatigue trend section - simple line chart or table
- **Cards**: White background, subtle shadow (0 2px 4px rgba(0,0,0,0.1)), rounded corners (8px), padding lg

### Add Injury Form
- **Purpose**: Log a new injury
- **Layout**:
  - Centered form, max-width 600px
  - Single column, clear section breaks
- **Components**:
  - Dropdown (body part: Knee, Ankle, Shoulder, Elbow, Wrist, Back, Hip, Hamstring, Calf, Other)
  - Radio buttons (side: Left | Right | Both)
  - Dropdown (duration: < 1 week | 1-2 weeks | 2-4 weeks | > 1 month)
  - Date picker (start date)
  - Slider or number input (pain level 0-10) with visual indicator
  - Dropdown (stage: Acute | Recovery | Return to Sport)
  - Textarea (notes, optional)
  - Submit button (primary color, full width)
- **Pain level visual**: Color-coded (0-3 green, 4-6 amber, 7-10 red)

### Injury Detail Page
- **Purpose**: View injury details, access guidance, get AI summary
- **Layout**:
  - Max-width 900px
  - Two-column on desktop: injury details (left) and guidance (right)
  - Single column on mobile
- **Components**:
  - Injury overview card (body part, pain, stage, dates)
  - Guidance section:
    - Overview text
    - Do's list (green checkmarks)
    - Don'ts list (red X marks)
    - Curated YouTube links (thumbnails if possible, or text links)
    - Safety notes (warning box)
  - AI Summary button (secondary style, "Generate AI Summary")
  - AI Summary display area (expandable card below button)
- **YouTube links**: Display as clickable cards with external link icon

### Add Survey Form
- **Purpose**: Log periodic recovery metrics
- **Layout**:
  - Centered form, max-width 500px
  - Grouped by metric type
- **Components**:
  - Slider inputs (fatigue 0-10, pain 0-10, sleep quality 0-10)
  - Toggle or checkbox (training done: Yes/No)
  - Textarea (notes, optional)
  - Submit button
- **Sliders**: Color-coded backgrounds based on value range

### History Page
- **Purpose**: View all injuries and surveys
- **Layout**:
  - Max-width 1200px
  - Tabbed interface or separate sections for injuries and surveys
- **Components**:
  - Injuries table: Date, body part, pain level (color-coded), stage, actions (view button)
  - Surveys table: Date, fatigue, pain, sleep, training status
  - Sortable columns
  - Mobile: Convert tables to stacked cards

## Component Patterns

### Buttons
- **Primary**: Blue background, white text, 12px padding vertical, 24px horizontal, rounded 6px, hover state (darker blue)
- **Secondary**: White background, blue border and text, same sizing as primary
- **Danger**: Red background for delete actions
- **Hover states**: Always include subtle background color shift

### Forms
- **Input fields**: 
  - Height: 48px
  - Border: 1px solid #E5E7EB
  - Rounded: 6px
  - Padding: 12px 16px
  - Focus: Blue border (#2563EB), subtle shadow
- **Labels**: Above inputs, 8px margin bottom, semibold
- **Required fields**: Asterisk (*) in red

### Cards
- White background
- Border: 1px solid #E5E7EB OR subtle shadow
- Rounded corners: 8px
- Padding: lg (24px)
- Hover state for clickable cards: slight shadow increase

### Disclaimer Banner
- Appears on every page (can be sticky at top or inline)
- Light yellow/amber background (#FEF3C7)
- Icon: Info or warning symbol
- Text: "This app provides general information and is not medical advice. Always consult a healthcare professional for injuries."
- Dismissible but reappears on page reload (session storage)

### Charts/Trends
- Use simple line charts (Chart.js or similar)
- Pain trend: Red line
- Fatigue trend: Orange line
- Sleep trend: Blue line
- Grid background, clear axis labels
- Fallback: Simple table with color-coded cells if charts unavailable

## Accessibility Requirements
- All form inputs must have associated labels
- Color is never the only indicator (use icons + text)
- Focus states clearly visible on all interactive elements
- ARIA labels for icon-only buttons
- Minimum contrast ratio 4.5:1 for text
- Responsive breakpoints: Mobile (<768px), Tablet (768-1024px), Desktop (>1024px)

## Mobile Responsiveness
- All forms stack to single column on mobile
- Navigation converts to hamburger menu below 768px
- Tables convert to stacked cards on mobile
- Touch targets minimum 44x44px
- Adequate spacing between interactive elements (minimum 8px)

## Visual Feedback
- Loading states for AI summary generation (spinner + text)
- Success messages after form submissions (green banner, auto-dismiss after 3s)
- Error messages (red banner, requires manual dismiss)
- Empty states with helpful CTAs ("No injuries logged yet. Add your first injury.")