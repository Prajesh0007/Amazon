import axios from 'axios';

/**
 * The access token lives only in this variable. Nothing is written to localStorage, so a script
 * injected into the page could not find a saved token, and closing the tab forgets it. The browser
 * holds the refresh cookie, which page scripts cannot read.
 */
let accessToken = null;
let refreshing = null;
let onSessionLost = () => {};

const api = axios.create({ baseURL: '/api', timeout: 25_000, headers: { 'X-App': 'web' } });

export const setAccessToken = (token) => {
  accessToken = token;
};
export const whenSessionLost = (callback) => {
  onSessionLost = callback;
};

/** Several requests can fail at once; they all wait for the same refresh. */
export const refreshSession = () => {
  refreshing ??= api
    .post('/auth/refresh', null, { skipRefresh: true })
    .then(({ data }) => {
      accessToken = data.accessToken;
      return data;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  const { config, response } = error;
  const canRetry = response?.status === 401 && accessToken && config && !config.skipRefresh && !config.retried;
  if (!canRetry) throw error;
  let session;
  try {
    session = await refreshSession();
  } catch (failure) {
    throw failure.response ? error : failure; // The connection dropped. That does not mean the session is over.
  }
  if (!session.user) {
    accessToken = null;
    onSessionLost();
    throw error;
  }
  return api({ ...config, retried: true });
});

export const messageFrom = (error) => {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === 'ECONNABORTED') return 'That took too long. Check your connection and try again.';
  if (error?.response) return 'Something went wrong. Try again in a moment.';
  return 'We could not reach the server. Check your connection and try again.';
};

/** Turns the server's list of field errors into { email: 'Enter a valid email' }. */
export const fieldsFrom = (error) => Object.fromEntries((error?.response?.data?.fields || []).map(({ field, message }) => [field, message]));

export default api;
