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

4. **AI tools (Google Gemini)**, different for each account
   - **Customers:** find artists, plan an event, write gig posts, guest messages and messages to artists, ask questions.
   - **Artists:** plan a show, write pitches, profile text and replies, own talent score and audience.
   - **Admins:** ask about the business, draft support replies and notices, AI activity, and a check that the key works.
   - **Everyone on Elite (and admins):** poster, reel and social post makers with their own photos, clips, music, colours and words. 35 designs for different occasions, or the person's own template: AI finds where the words go, and it can be saved privately. Event photos become a finished reel or poster in one step.
   - **Publishing:** Elite members with an approved ID can publish posters and reels to the public Highlights page (artists: their profile too). Admin posts also appear on How it works. Admins can hide any post. Demand is on Pro and Elite.
   - Set `GEMINI_API_KEY`. Without it, planners and makers give basic results and say so, and the writing helpers say that AI is off.

5. **Open Gigs Board**
   - Customers post event callouts and budget requirements.
   - Verified artists pitch directly with custom quotes.
   - Admins can pause, re-open, close, or delete gigs.

---

## Tech Stack

- **Frontend:** React 18, Vite, React Router v6, Axios, TanStack Query, Lucide Icons, Recharts
- **Backend:** Node.js, Express.js, JWT Authentication, BCryptjs, Helmet, Express Rate Limit
- **Database:** MongoDB Atlas (native MongoDB driver with in-memory cache sync)
- **AI Integration:** Google Gemini (`@google/genai`)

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

# Admin login. Required in production. 8+ characters with upper, lower, number and symbol.
# Put the values in quotes, because a # would otherwise start a comment.
ADMIN_EMAIL=admin@goarts.ai
ADMIN_PASSWORD=""
# Shared password for the demo customers and artists. Development only.
DEMO_PASSWORD=""

# Payments (Razorpay). Use rzp_test_ keys until you are ready to take real money.
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
# Without keys, set this to true to click through payments locally. No money moves.
# It is ignored when NODE_ENV=production.
PAYMENTS_SIMULATE=false
```

#### Setting up Razorpay
1. In the Razorpay Dashboard, switch to **Test Mode** and create API keys. Put them in `backend/.env`, never in the frontend.
2. Add a webhook pointing to `https://<your-api-host>/api/payments/webhook` with a secret of your choice, and set the same secret as `RAZORPAY_WEBHOOK_SECRET`. Select these events: `payment.authorized`, `payment.captured`, `order.paid`, `refund.processed`, `refund.failed`.
3. Make a test booking payment and a test plan purchase, then repeat the steps in Live Mode with live keys.

How it behaves:
- A booking or plan changes only after the server has verified the payment with Razorpay. If the customer closes the page, the webhook or a check every 10 minutes finishes it.
- Plans are prepaid for 30 days. They can be renewed in the last 7 days, members are reminded 3 days before the end, and access returns to Free when the plan ends.
- Cancelling a paid booking puts the payment in **Admin > Bookings > Refunds to decide**. No refund is sent until an admin issues it.
- Payouts to artists are not automated.
- Run one API instance. Payment locking is held in that process's memory.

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

## Admin and Demo Logins

There are no default passwords. Sign in with the values you set in `backend/.env`. If you leave one empty in development, a random password is printed once in the backend terminal when the data is first created.

| Role | Email | Password setting | Access Capabilities |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `ADMIN_EMAIL` | `ADMIN_PASSWORD` | Executive Analytics, Talent Vetting, Booking Ledger, Security Audit Trail |
| **Customer** | `priya@example.com` | `DEMO_PASSWORD` | Event Inquiries, 50/50 Milestone Payments, Mutual Chat, Reviews |
| **Artist** | `arjun@example.com` | `DEMO_PASSWORD` | 1-Click Request Acceptance, Custom Quotes, Calendar Blocking, Performance Completion |

`npm run seed` creates the admin account from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. In production it creates nothing else, and it stops with an error if `ADMIN_PASSWORD` is missing, weak, or the password this README used to publish.

- **An admin already exists:** the script leaves the account alone. Change its password in the admin dashboard under **Rotate Admin Password**. Changing `ADMIN_PASSWORD` later does not change it.
- **Locked out:** stop the API first, because a running API writes its own copy of the accounts back every few seconds. Then run `npm run seed -- --reset-password` and start the API again.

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

### Browser Tests
Opens the built site, signs in as a customer, an artist and an admin, and takes a booking from request to payment. It needs a MongoDB on your own machine and ports 4173 and 5000 free:
```bash
npm --prefix frontend run build
cd e2e
npm install
npx playwright install chromium
npm test
```

### Tests on GitHub
Every pull request to `main` runs all backend tests, the website build and the browser tests, each on an empty database that is deleted afterwards. The check named **All tests passed** is green only when everything passed. Add new backend tests as `backend/src/tests/*.test.js` and they are included automatically.

---

## License
© 2026 GoArts AI. All rights reserved.
