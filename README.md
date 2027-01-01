# GoArts AI

**Live Performing Arts & Talent Booking Platform**  
*Where Talent Meets Opportunity.*

GoArts AI connects event hosts (customers and organizers) with verified singers, live bands, dancers, DJs, comedians, magicians, instrumentalists, and cultural troupes across India.

---

## Core Features

1. **Role-Separated Portals (Customer, Artist, Admin)**
   - **Customer Dashboard:** Browse verified artists, use AI Event Planner & Artist Matcher, post Open Event Gigs, review artist pitches, manage bookings, pay 50/50 milestones, and submit verified post-show reviews.
   - **Artist Dashboard:** Set category-bounded starting pricing, publish real Audience Analytics, manage availability dates, pitch on Open Gigs, accept/quote bookings, and unlock Artist AI tools (Gig Manager, Reel Generator, Poster Creator, Social Manager).
   - **Admin Command Center:** Real-time financial ledger & 4-stream ecosystem revenue tracking (Booking Commissions, Subscriptions MRR, Brand Advertising, Corporate Sponsorships), Artist Verification Queue, Customer KYC Queue, Open Gigs governance, and full audit logs.

2. **50/50 Protected Escrow Payments**
   - Customers submit inquiries with ₹0 upfront.
   - Artists review and send an authoritative quote.
   - Customers pay 50% advance into escrow to confirm the booking, and pay the remaining 50% balance after performance completion.

3. **Identity Verification & Anti-Impersonation Guard**
   - Both customers and artists submit Aadhaar / Government ID verification reviewed and approved by Admin before booking, pitching, or accepting payments.
   - Duplicate Aadhaar numbers within the same role are blocked, while a single person may hold one Customer account and one Artist account if needed.

4. **AI Ecosystem (Powered by Google Gemini with Deterministic Fallback)**
   - **Customers:** AI Event Planner, AI Artist Matching Engine, AI Talent Rating System, AI Audience Analytics viewer, AI Chat Assistant.
   - **Artists:** AI Gig Manager (show prep & stage riders), AI Event Prediction, AI Poster Creator, AI Video Reel Generator, AI Social Media Manager.

5. **Open Gigs Board**
   - Customers post event callouts and budget requirements.
   - Verified artists pitch directly with custom quotes.
   - Admins can pause, re-open, close, or delete gigs.

---

## Tech Stack

- **Frontend:** React 18, Vite, React Router v6, Axios, TanStack Query, Lucide Icons, Recharts
- **Backend:** Node.js, Express.js, JWT Authentication, BCryptjs, Helmet, Express Rate Limit
- **Database:** MongoDB Atlas (native MongoDB driver with in-memory cache sync)
- **AI Integration:** Google Gemini (`@google/genai`) with deterministic rule-based fallback

---

## Project Structure

```text
GoArts/
├── backend/
│   ├── src/
│   │   ├── config/        # Environment, pricing & permissions config
│   │   ├── core/          # Metrics, revenue & subscription access engine
│   │   ├── db/            # MongoDB connection & collection sync
│   │   ├── middleware/    # Auth, role guards, error handling
│   │   ├── routes/        # Auth, artists, bookings, events, ai, admin, revenue
│   │   ├── seed/          # Catalog & admin seed utility
│   │   ├── services/      # Gemini AI & email services
│   │   ├── tests/         # End-to-end & integration test suites
│   │   └── server.js      # Express entry point
│   └── package.json
└── frontend/
    ├── src/
    │   ├── components/    # Navbar, Logo, CityPicker, Booking modals
    │   ├── context/       # AuthContext, ThemeContext
    │   ├── lib/           # Axios API client & helpers
    │   ├── pages/         # Home, Explore, Artist Profile, Dashboards, AI Studio, Events
    │   ├── App.jsx        # Router configuration
    │   └── index.css      # Cohesive theme variables & responsive layout styles
    └── package.json
```

---

## Local Setup

### 1. Prerequisites
- Node.js v18+
- npm v9+
- MongoDB Atlas connection string (or local MongoDB instance)

### 2. Install Dependencies
```bash
cd backend
npm install

cd ../frontend
npm install
```

### 3. Configure Environment (`backend/.env`)
```env
NODE_ENV=development
PORT=5000
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:5173
MONGODB_URI=your_mongodb_connection_string
DB_NAME=goarts
GEMINI_API_KEY=your_gemini_api_key
```

### 4. Run Locally
```bash
# Terminal 1 - Backend API (http://localhost:5000)
cd backend
npm start

# Terminal 2 - Frontend Dev Server (http://localhost:5173)
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Build & Testing

### Frontend Production Build
```bash
cd frontend
npm run build
```

### Backend Automated Tests
Configure `backend/.env.test` with a dedicated test database (`MONGODB_URI_TEST` / `DB_NAME_TEST=goarts_test`), then run:
```bash
cd backend
npm run test:all
```

---

## License
© 2026 GoArts AI. All rights reserved.
