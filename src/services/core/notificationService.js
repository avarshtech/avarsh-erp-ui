import axiosInstance from './axiosInstance';

const BASE = '/notifications';

// ─── Push Subscription ───

export const getVapidPublicKey = () =>
  axiosInstance.get(`${BASE}/vapid-public-key`).then((res) => res.data);

// `config` carries request options such as { silent: true } for the calls made at login and logout
export const subscribePush = (subscription, config = {}) =>
  axiosInstance.post(`${BASE}/subscribe`, subscription, config);

export const unsubscribePush = (endpoint, config = {}) =>
  axiosInstance.delete(`${BASE}/subscribe`, { data: { endpoint }, ...config });

// ─── Notifications ───

// `filters` narrows the list on the server: { category } (NotificationCategory, e.g. EXPORT_DOCS), { unreadOnly }
export const getNotifications = (page = 0, size = 20, filters = {}) =>
  axiosInstance.get(BASE, { params: { page, size, ...filters } }).then((res) => res.data);

// The bell re-reads this in the background, so it passes { silent: true }: a failed read
// keeps the last count rather than toasting every few minutes while offline
export const getUnreadCount = (config = {}) =>
  axiosInstance.get(`${BASE}/unread-count`, config).then((res) => res.data);

// `config` carries request options such as { silent: true } (a read made for the user, not by them)
export const markAsRead = (id, config = {}) =>
  axiosInstance.patch(`${BASE}/${id}/read`, null, config);

export const markAsUnread = (id) =>
  axiosInstance.patch(`${BASE}/${id}/unread`);

export const markAllAsRead = () =>
  axiosInstance.patch(`${BASE}/read-all`);

export const deleteNotification = (id) =>
  axiosInstance.delete(`${BASE}/${id}`);

export const deleteAllRead = () =>
  axiosInstance.delete(`${BASE}/read`);

// ─── Preferences ───

export const getPreferences = () =>
  axiosInstance.get(`${BASE}/preferences`).then((res) => res.data);

export const updatePreferences = (preferences) =>
  axiosInstance.put(`${BASE}/preferences`, preferences);
