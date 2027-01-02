// GoArts AI - Opens the real site in a browser, on a throwaway database
import { defineConfig, devices } from '@playwright/test';

const mongo = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017';
// These tests create demo accounts and bookings, so they only ever run on this machine's own database
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(mongo)) {
  throw new Error('Browser tests only run against a MongoDB on this machine.');
}

// Empty values also stop the API from picking up real keys out of backend/.env
const off = Object.fromEntries([
  'GEMINI_API_KEY', 'AZURE_OPENAI_ENDPOINT', 'AZURE_OPENAI_BASE_PATH', 'AZURE_OPENAI_KEY', 'AZURE_OPENAI_API_KEY',
  'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET',
  'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'GMAIL_USER', 'GMAIL_APP_PASSWORD',
].map((name) => [name, '']));

export default defineConfig({
  testDir: './tests',
  timeout: 90000,
  expect: { timeout: 15000 },
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:4173',
    screenshot: 'only-on-failure',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: [
    {
      command: 'node src/server.js',
      cwd: '../backend',
      url: 'http://localhost:5000/api/health',
      timeout: 60000,
      env: {
        ...off,
        NODE_ENV: 'development',
        PORT: '5000',
        MONGODB_URI: mongo,
        DB_NAME: `goarts_browser_${Date.now()}`,
        JWT_SECRET: 'browser_test_secret',
        PAYMENTS_SIMULATE: 'true',
        ADMIN_EMAIL: 'admin@goarts.ai',
        ADMIN_PASSWORD: 'Browser_Test#2027$',
        DEMO_PASSWORD: 'Browser_Test#2027$',
      },
    },
    {
      // Serves the built site and passes /api on to the API above
      command: 'npx vite preview --port 4173 --strictPort',
      cwd: '../frontend',
      url: 'http://localhost:4173',
      timeout: 30000,
    },
  ],
});
