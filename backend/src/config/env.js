// GoArts AI - Centralized Environment & Feature Configuration
import 'dotenv/config';

const parseOrigins = (raw) =>
  String(raw || '')
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
  'http://localhost:4173',
];

const NODE_ENV = process.env.NODE_ENV || 'development';
const FRONTEND_URL = process.env.FRONTEND_URL || '';
const configuredOrigins = parseOrigins(FRONTEND_URL);

export const env = {
  nodeEnv: NODE_ENV,
  isProd: NODE_ENV === 'production',
  isTest: NODE_ENV === 'test',
  isDev: NODE_ENV === 'development',
  port: Number(process.env.PORT) || 5000,
  frontendUrl: FRONTEND_URL,
  allowedOrigins:
    NODE_ENV === 'production'
      ? configuredOrigins
      : [...new Set([...DEV_ORIGINS, ...configuredOrigins])],
  jwt: {
    secret:
      process.env.JWT_SECRET ||
      (NODE_ENV !== 'production' ? 'local_development_only_secret' : ''),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    refreshSecret:
      process.env.JWT_REFRESH_SECRET ||
      process.env.JWT_SECRET ||
      (NODE_ENV !== 'production' ? 'local_development_refresh_secret' : ''),
    refreshExpiresDays: Number(process.env.JWT_REFRESH_DAYS) || 30,
  },
  mongo: {
    uri:
      NODE_ENV === 'test'
        ? process.env.MONGODB_URI_TEST
        : process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/goarts',
    dbName:
      NODE_ENV === 'test'
        ? process.env.DB_NAME_TEST || 'goarts_test'
        : process.env.DB_NAME || 'goarts',
  },
  storage: {
    provider: process.env.STORAGE_PROVIDER || 'local',
    uploadDir: process.env.UPLOAD_DIR || 'uploads',
    maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_BYTES) || 15 * 1024 * 1024, // 15MB
  },
  email: (() => {
    const smtpUser = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
    const rawPass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
    // Google App Passwords are often copied with spaces every 4 characters
    const isGmailUser = smtpUser.toLowerCase().endsWith('@gmail.com');
    const smtpHost = (process.env.SMTP_HOST || (isGmailUser ? 'smtp.gmail.com' : '')).trim();
    const smtpPass = rawPass.replace(/\s+/g, '');
    const smtpPort = Number(process.env.SMTP_PORT) || (smtpHost === 'smtp.gmail.com' ? 465 : 587);
    const fromAddress = (process.env.SMTP_FROM || smtpUser || 'noreply@goarts.ai').trim();
    return { smtpHost, smtpPort, smtpUser, smtpPass, fromAddress, isGmail: smtpHost === 'smtp.gmail.com' || isGmailUser };
  })(),
  payments: (() => {
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    const configured = Boolean(keyId && keySecret);
    // Simulated payments move no money, so they can never be switched on in production.
    const simulate =
      NODE_ENV === 'test' || (NODE_ENV !== 'production' && process.env.PAYMENTS_SIMULATE === 'true');
    return {
      keyId,
      keySecret,
      webhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
      // The API address can only be changed by the automated tests.
      apiBase:
        (NODE_ENV === 'test' && process.env.RAZORPAY_API_BASE) || 'https://api.razorpay.com/v1',
      mode: configured ? 'razorpay' : simulate ? 'simulated' : 'unavailable',
      testKeys: keyId.startsWith('rzp_test_'),
    };
  })(),
  admin: {
    email: (process.env.ADMIN_EMAIL || 'admin@goarts.ai').trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD || '',
  },
  demoPassword: process.env.DEMO_PASSWORD || '',
  ai: {
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    azureOpenAIConfigured: Boolean(
      (process.env.AZURE_OPENAI_ENDPOINT || process.env.AZURE_OPENAI_BASE_PATH) &&
        (process.env.AZURE_OPENAI_KEY || process.env.AZURE_OPENAI_API_KEY)
    ),
  },
};

export function validateConfig() {
  if (env.isProd) {
    if (!env.jwt.secret) {
      throw new Error('JWT_SECRET must be set in production.');
    }
    if (!env.mongo.uri) {
      throw new Error('MONGODB_URI must be set in production.');
    }
  }
  return env;
}

export default env;
