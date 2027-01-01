// GoArts AI - API Client
import axios from 'axios';

const getApiBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
    const clean = envUrl.trim().replace(/\/+$/, '');
    return clean.endsWith('/api') ? clean : `${clean}/api`;
  }
  return '/api';
};

const api = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token & active workspace context strictly from tab-isolated sessionStorage
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('goarts_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const workspaceId = sessionStorage.getItem('goarts_workspace_id');
  if (workspaceId) config.headers['X-Workspace-Id'] = workspaceId;
  return config;
});

// Handle auth errors
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const signedIn = Boolean(sessionStorage.getItem('goarts_token'));
    const code = err.response?.data?.code || err.response?.data?.error?.code;
    // Opens the sign-in or ID prompt over the page, wherever the request came from
    if ((err.response?.status === 401 && !signedIn && !err.config?.url?.startsWith('/auth/')) || code === 'ID_VERIFICATION_REQUIRED') {
      window.dispatchEvent(new Event('goarts:access'));
    } else if (err.response?.status === 401 && signedIn) {
      sessionStorage.removeItem('goarts_token');
      sessionStorage.removeItem('goarts_user');
      sessionStorage.removeItem('goarts_workspace_id');
      // The session has ended: sign in again and come back to this page
      if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/register')) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      }
    }
    return Promise.reject(err);
  }
);

// ── Auth ───────────────────────────────────────────────────
export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  sendOtp: (data) => api.post('/auth/send-otp', data),
  verifyOtp: (data) => api.post('/auth/verify-otp', data),
  me: () => api.get('/auth/me'),
  updateMe: (data) => api.put('/auth/me', data),
  verifyAadhaar: (data) => api.post('/auth/verify-aadhaar', data),
};

// ── Posts ── anyone can read them, members and admins publish
export const postsAPI = {
  list: (params) => api.get('/posts', { params }),
  get: (id) => api.get(`/posts/${id}`),
  mine: () => api.get('/posts/mine'),
  all: () => api.get('/posts/all'),
  publish: (data) => api.post('/posts', data, { timeout: 180000 }),
  setHidden: (id, hidden) => api.patch(`/posts/${id}`, { hidden }),
  remove: (id) => api.delete(`/posts/${id}`),
  fileUrl: (id, which) => `${getApiBaseUrl()}/posts/${id}/${which}`,
  file: (id, which) => api.get(`/posts/${id}/${which}`, { responseType: 'blob' }),
};

// ── Artists ────────────────────────────────────────────────
export const artistsAPI = {
  list: (params) => api.get('/artists', { params }),
  featured: () => api.get('/artists/featured'),
  categories: () => api.get('/artists/categories'),
  leaderboard: (params) => api.get('/artists/leaderboard', { params }),
  getById: (id) => api.get(`/artists/${id}`),
  getReviews: (id) => api.get(`/artists/${id}/reviews`),
  addReview: (id, data) => api.post(`/artists/${id}/reviews`, data),
  my: () => api.get('/artists/my'),
  getMyProfile: () => api.get('/artists/my'),
  updateMyProfile: (data) => api.put('/artists/my', data),
  updateAudienceAnalytics: (data) => api.put('/artists/my/audience-analytics', data),
  updateAvailability: (data) => api.post('/artists/my/availability', data),
  submitVerification: (data) => api.post('/artists/verify-request', data),
};

// ── Bookings ───────────────────────────────────────────────
export const bookingsAPI = {
  create: (data) => api.post('/bookings', data),
  myBookings: (params) => api.get('/bookings/my', { params }),
  getById: (id) => api.get(`/bookings/${id}`),
  updateStatus: (id, data) => api.put(`/bookings/${id}/status`, data),
  payMilestone: (id, data) => api.post(`/bookings/${id}/pay`, data),
  requestChat: (id) => api.post(`/bookings/${id}/chat/request`),
  getMessages: (id) => api.get(`/bookings/${id}/messages`),
  sendMessage: (id, data) => api.post(`/bookings/${id}/messages`, data),
  markMessagesRead: (id) => api.put(`/bookings/${id}/messages/read`),
  completion: (id, action) => api.post(`/bookings/${id}/completion`, { action }),
  submitReview: (id, data) => api.post(`/bookings/${id}/review`, data),
};

// ── Online Payments ────────────────────────────────────────
export const paymentsAPI = {
  config: () => api.get('/payments/config'),
  transferDetails: () => api.get('/payments/transfer-details'),
  createOrder: (data) => api.post('/payments/orders', data),
  verify: (orderId, data) => api.post(`/payments/orders/${orderId}/verify`, data),
  getOrder: (orderId) => api.get(`/payments/orders/${orderId}`),
  myPayments: () => api.get('/payments/my'),
  receipt: (id) => api.get(`/payments/${id}/receipt`),
  simulate: (orderId) => api.post(`/payments/orders/${orderId}/simulate`),
};

// ── Open Events / Gig Board ────────────────────────────────
export const eventsAPI = {
  list: (params) => api.get('/events', { params }),
  myEvents: () => api.get('/events/my'),
  myPitches: () => api.get('/events/my-pitches'),
  create: (data) => api.post('/events', data),
  getById: (id) => api.get(`/events/${id}`),
  updateStatus: (id, status) => api.put(`/events/${id}/status`, { status }),
  delete: (id, reason) => api.delete(`/events/${id}`, { data: { reason } }),
  submitProposal: (id, data) => api.post(`/events/${id}/proposals`, data),
  declineProposal: (eventId, proposalId) => api.put(`/events/${eventId}/proposals/${proposalId}/decline`),
  withdrawProposal: (eventId) => api.delete(`/events/${eventId}/proposals/mine`),
  acceptProposal: (eventId, proposalId) => api.put(`/events/${eventId}/proposals/${proposalId}/accept`),
};

// ── Admin ──────────────────────────────────────────────────
export const adminAPI = {
  overview: (params) => api.get('/admin/overview', { params }),
  revenue: () => api.get('/admin/revenue'),
  artists: (params) => api.get('/admin/artists', { params }),
  updateArtistStatus: (id, data) => api.put(`/admin/artists/${id}/status`, data),
  updateArtistTier: (id, data) => api.put(`/admin/artists/${id}/tier`, data),
  deleteArtist: (id, reason) => api.delete(`/admin/artists/${id}`, { data: { reason } }),
  verifications: (params) => api.get('/admin/verifications', { params }),
  reviewVerification: (id, data) => api.put(`/admin/verifications/${id}`, data),
  verificationDocument: (id) => api.get(`/admin/verifications/${id}/document`, { responseType: 'blob' }),
  customers: (params) => api.get('/admin/customers', { params }),
  updateCustomerStatus: (id, data) => api.put(`/admin/customers/${id}/status`, data),
  deleteCustomer: (id, reason) => api.delete(`/admin/customers/${id}`, { data: { reason } }),
  bookings: (params) => api.get('/admin/bookings', { params }),
  auditLogs: () => api.get('/admin/audit-logs'),
  reseed: () => api.post('/admin/reseed'),
  memberships: (params) => api.get('/admin/memberships', { params }),
  reviewMembership: (id, data) => api.put(`/admin/memberships/${id}/review`, data),
  demoPayments: () => api.get('/admin/demo-payments'),
  setDemoPayments: (on) => api.put('/admin/demo-payments', { on }),
  transferDetails: () => api.get('/admin/transfer-details'),
  saveTransferDetails: (data) => api.put('/admin/transfer-details', data),
  pendingRefunds: () => api.get('/admin/payments/refunds'),
  refundPayment: (id, data) => api.put(`/admin/payments/${id}/refund`, data),
  aiActivity: (params) => api.get('/admin/ai-activity', { params }),
  revenueStreams: () => api.get('/admin/revenue-streams'),
  reviewAdCampaign: (id, data) => api.put(`/admin/ad-campaigns/${id}/review`, data),
  deleteAdCampaign: (id) => api.delete(`/admin/ad-campaigns/${id}`),
  reviewSponsorship: (id, data) => api.put(`/admin/sponsorships/${id}/review`, data),
  deleteSponsorship: (id) => api.delete(`/admin/sponsorships/${id}`),
};

// ── Unique Revenue Streams (Advertising & Sponsorships) ──────
export const revenueAPI = {
  getStreams: () => api.get('/revenue/streams'),
  requestAdCampaign: (data) => api.post('/revenue/ads/request', data),
  requestSponsorship: (data) => api.post('/revenue/sponsorships/request', data),
};

// ── AI ─────────────────────────────────────────────────────
// AI answers can take a while, and the free server needs up to a minute to wake up
const slow = { timeout: 100000 };
export const aiAPI = {
  match: (data) => api.post('/ai/match', data, slow),
  plan: (data) => api.post('/ai/plan', data, slow),
  chat: (data) => api.post('/ai/chat', data, slow),
  gigPrep: (data) => api.post('/ai/gig-prep', data, slow),
  assist: (tool, data) => api.post(`/ai/assist/${tool}`, data, slow),
  predictEvent: (data) => api.post('/ai/predict-event', data),
  talentScore: (artistId) => api.get(`/ai/talent-score/${artistId}`),
  talentRating: (data) => api.post('/ai/talent-rating', data),
  audienceAnalytics: (artistId) => api.get(`/ai/audience-analytics/${artistId}`),
  // Poster, reel and post makers
  studio: () => api.get('/ai/studio', slow),
  generatePoster: (data) => api.post('/ai/generate-poster', data, slow),
  generateVideoReel: (data) => api.post('/ai/video-reel/generate', data, slow),
  socialContent: (data) => api.post('/ai/social-content', data, slow),
  picture: (data) => api.post('/ai/picture', data, slow),
  eventPhotos: (data) => api.post('/ai/event-photos', data, slow),
  // A person's own templates
  readTemplate: (image) => api.post('/ai/template/read', { image }, slow),
  templates: () => api.get('/ai/templates'),
  saveTemplate: (data) => api.post('/ai/templates', data, slow),
  templateImage: (id) => api.get(`/ai/templates/${id}/image`, { responseType: 'blob' }),
  deleteTemplate: (id) => api.delete(`/ai/templates/${id}`),
  check: (what) => api.post('/ai/check', { what }, slow),
  // Plans
  subscriptionPlans: (role) => api.get('/ai/subscription-plans', { params: role ? { role } : {} }),
  requestMembership: (data) => api.post('/ai/memberships/request', data),
  myMembership: () => api.get('/ai/memberships/my'),
};

// ── Elite plan services ────────────────────────────────────
export const planServicesAPI = {
  mine: () => api.get('/plan-services/my'),
  send: (data) => api.post('/plan-services', data),
  all: () => api.get('/plan-services'),
  answer: (id, data) => api.put(`/plan-services/${id}`, data),
};

// ── Support and complaints ─────────────────────────────────
export const supportAPI = {
  mine: () => api.get('/support/my'),
  send: (data) => api.post('/support', data),
  reply: (id, text) => api.post(`/support/${id}/messages`, { text }),
  markRead: (id) => api.put(`/support/${id}/read`),
  close: (id) => api.put(`/support/${id}/close`),
  all: () => api.get('/support'),
  waiting: () => api.get('/support/waiting'),
  decide: (id, data) => api.put(`/support/${id}/decision`, data),
};

// ── Favorites & Notifications ──────────────────────────────
export const miscAPI = {
  getFavorites: () => api.get('/favorites'),
  addFavorite: (artistId) => api.post('/favorites', { artistId }),
  removeFavorite: (artistId) => api.delete(`/favorites/${artistId}`),
  getNotifications: () => api.get('/notifications'),
  markAllRead: () => api.put('/notifications/read-all'),
  markAsRead: (id) => api.put(`/notifications/${id}/read`),
  markRead: (id) => api.put(`/notifications/${id}/read`),
};

// ── Enterprise v1 Platform APIs ────────────────────────────
export const enterpriseAPI = {
  // System & Governance
  health: () => api.get('/v1/system/health'),
  metrics: () => api.get('/v1/system/metrics'),
  logs: (params) => api.get('/v1/system/logs', { params }),
  getSettings: () => api.get('/v1/system/settings'),
  updateSettings: (data) => api.put('/v1/system/settings', data),

  // Workspaces, Teams & RBAC Sessions
  listOrgs: () => api.get('/v1/orgs'),
  createOrg: (data) => api.post('/v1/orgs', data),
  updateOrg: (id, data) => api.put(`/v1/orgs/${id}`, data),
  getOrgMembers: (id) => api.get(`/v1/orgs/${id}/members`),
  inviteOrgMember: (id, data) => api.post(`/v1/orgs/${id}/members`, data),
  updateOrgMember: (id, memberId, data) => api.put(`/v1/orgs/${id}/members/${memberId}`, data),
  getOrgUsage: (id) => api.get(`/v1/orgs/${id}/usage`),
  rbacMe: () => api.get('/v1/rbac/me'),
  listSessions: () => api.get('/v1/sessions'),
  revokeSession: (id) => api.delete(`/v1/sessions/${id}`),
  revokeAllSessions: () => api.post('/v1/sessions/revoke-all'),

  // Workflow & Task Approval Engine
  listWorkflows: (params) => api.get('/v1/workflows', { params }),
  createWorkflow: (data) => api.post('/v1/workflows', data),
  addTask: (workflowId, data) => api.post(`/v1/workflows/${workflowId}/tasks`, data),
  updateTask: (workflowId, taskId, data) => api.put(`/v1/workflows/${workflowId}/tasks/${taskId}`, data),
  transitionWorkflow: (workflowId, data) => api.put(`/v1/workflows/${workflowId}/transition`, data),

  // Enterprise Document Vault (DMS)
  listDocuments: (params) => api.get('/v1/documents', { params }),
  uploadDocument: (formData) =>
    api.post('/v1/documents/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  uploadTextDocument: (data) => api.post('/v1/documents/upload', data),
  getDocument: (id) => api.get(`/v1/documents/${id}`),
  deleteDocument: (id) => api.delete(`/v1/documents/${id}`),
  downloadDocumentBlob: (id, params) => api.get(`/v1/documents/${id}/download`, { params, responseType: 'blob' }),

  // Share & Collaboration
  createShare: (data) => api.post('/v1/shares', data),
  sharedByMe: () => api.get('/v1/shares/by-me'),
  sharedWithMe: () => api.get('/v1/shares/with-me'),
  resolveShareLink: (token) => api.get(`/v1/shares/link/${token}`),
  revokeShare: (id) => api.put(`/v1/shares/${id}/revoke`),
  getComments: (resourceType, resourceId) => api.get(`/v1/shares/comments/${resourceType}/${resourceId}`),
  addComment: (resourceType, resourceId, data) => api.post(`/v1/shares/comments/${resourceType}/${resourceId}`, data),

  // AI Agent Orchestrator & HITL Approvals
  aiCatalog: () => api.get('/v1/ai-agents/catalog'),
  executeAgent: (data) => api.post('/v1/ai-agents/execute', data),
  aiExecutions: (params) => api.get('/v1/ai-agents/executions', { params }),
  aiApprovals: (params) => api.get('/v1/ai-agents/approvals', { params }),
  decideAiApproval: (id, data) => api.put(`/v1/ai-agents/approvals/${id}/decide`, data),

  // Enterprise Notifications & Preferences
  notificationHistory: (params) => api.get('/v1/notifications', { params }),
  getNotificationPrefs: () => api.get('/v1/notifications/preferences'),
  updateNotificationPrefs: (data) => api.put('/v1/notifications/preferences', data),
  triggerReminders: () => api.post('/v1/notifications/reminders/check'),

  // Integrations, Webhooks & API Keys
  integrationsCatalog: () => api.get('/v1/integrations/catalog'),
  listWebhooks: () => api.get('/v1/integrations/webhooks'),
  createWebhook: (data) => api.post('/v1/integrations/webhooks', data),
  testWebhook: (id) => api.post(`/v1/integrations/webhooks/${id}/test`),
  deleteWebhook: (id) => api.delete(`/v1/integrations/webhooks/${id}`),
  listApiKeys: () => api.get('/v1/integrations/api-keys'),
  createApiKey: (data) => api.post('/v1/integrations/api-keys', data),
  revokeApiKey: (id) => api.delete(`/v1/integrations/api-keys/${id}`),
  openApiSpec: () => api.get('/v1/integrations/openapi.json'),

  // Global Search & Export
  globalSearch: (q) => api.get('/v1/search', { params: { q } }),
  exportEntity: (entity, format = 'csv') =>
    api.get(`/v1/search/export/${entity}`, { params: { format }, responseType: 'blob' }),
};

export default api;
