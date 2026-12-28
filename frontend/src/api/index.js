import client from './client';
const d = (p) => p.then((r) => r.data);

// ---- Member 1: auth & household ----
export const authApi = {
  register: (body) => d(client.post('/auth/register', body)),
  login: (body) => d(client.post('/auth/login', body)),
  me: () => d(client.get('/auth/me')),
  updateProfile: (body) => d(client.patch('/users/me', body)),
  changePassword: (body) => d(client.patch('/users/me/password', body)),
  sendTestEmail: () => d(client.post('/users/me/test-email', null, { timeout: 30000 })),
};
export const householdApi = {
  me: () => d(client.get('/households/me')),
  rename: (name) => d(client.patch('/households/me', { name })),
  members: () => d(client.get('/households/members')),
  removeMember: (id) => d(client.delete(`/households/members/${id}`)),
  setRole: (id, role) => d(client.patch(`/households/members/${id}/role`, { role })),
  regenerateCode: () => d(client.post('/households/invite-code/regenerate')),
};

// ---- Member 2: inventory & audit ----
export const peopleApi = {
  list: () => d(client.get('/people')),
  create: (body) => d(client.post('/people', body)),
  update: (id, body) => d(client.patch(`/people/${id}`, body)),
  remove: (id) => d(client.delete(`/people/${id}`)),
};

export const medicineApi = {
  list: (params) => d(client.get('/medicines', { params })),
  get: (id) => d(client.get(`/medicines/${id}`)),
  create: (body) => d(client.post('/medicines', body)),
  update: (id, body) => d(client.patch(`/medicines/${id}`, body)),
  remove: (id) => d(client.delete(`/medicines/${id}`)),
  use: (id, body) => d(client.post(`/medicines/${id}/use`, body)),
  safetyCheck: (id, body) => d(client.post(`/medicines/${id}/safety-check`, body)),
  refill: (id, body) => d(client.post(`/medicines/${id}/refill`, body)),
  markOpened: (id, body) => d(client.post(`/medicines/${id}/open`, body)),
  history: (id) => d(client.get(`/medicines/${id}/history`)),
  scan: (body) => d(client.post('/medicines/scan', body, { timeout: 60000 })),
  exportCsv: () => client.get('/medicines/export.csv', { responseType: 'blob' }).then((r) => r.data),
};
export const courseApi = {
  list: () => d(client.get('/courses')),
  get: (id) => d(client.get(`/courses/${id}`)),
  create: (body) => d(client.post('/courses', body)),
  taken: (id, body) => d(client.post(`/courses/${id}/taken`, body)),
  remove: (id) => d(client.delete(`/courses/${id}`)),
};
export const categoryApi = {
  list: () => d(client.get('/categories')),
  create: (name) => d(client.post('/categories', { name })),
  remove: (id) => d(client.delete(`/categories/${id}`)),
};
export const auditApi = { list: (params) => d(client.get('/audit-logs', { params })) };

// ---- Member 3: alerts, dashboard, reminders, analytics ----
export const alertsApi = {
  dashboard: () => d(client.get('/dashboard')),
  list: (type) => d(client.get('/alerts', { params: { type } })),
  shoppingList: () => d(client.get('/alerts/shopping-list')),
  runCheck: () => d(client.post('/alerts/run-check')),
  analytics: () => d(client.get('/analytics')),
};
export const notificationApi = {
  list: (unread) => d(client.get('/notifications', { params: unread ? { unread: true } : {} })),
  unreadCount: () => d(client.get('/notifications/unread-count')),
  markRead: (ids) => d(client.patch('/notifications/read', ids ? { ids } : {})),
};
export const reminderApi = { get: () => d(client.get('/reminders')), update: (body) => d(client.put('/reminders', body)) };
