import axios from 'axios';

const TOKEN_KEY = 'medexpiry_token';
export const tokenStore = {
  get() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* storage unavailable */ } },
  clear() { try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } },
};

const client = axios.create({
  baseURL: 'https://app-6b328e8976afea1a60d66df5.deploy.meerasolution.com/api',
});

client.interceptors.request.use((config) => {
  const t = tokenStore.get();
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };
client.interceptors.response.use((r) => r, (err) => {
  // An expired/invalid session anywhere in the app sends the user back to login.
  if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) onUnauthorized();
  return Promise.reject(err);
});

export default client;
