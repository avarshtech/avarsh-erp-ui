import axios from 'axios';
// Import directly from sessionStore (not authService) to avoid circular dependencies
import { getAccessToken, setAccessToken, clearAll, executeTokenRefresh } from '../auth/sessionStore';
import { emitMessage } from '../../components/GlobalMessageEmitter';
import { emitConflict } from '../../components/ConflictDialog';

/**
 * Axios instance configuration for API requests
 * Includes interceptors for auth token and error handling
 */
const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Track whether a token refresh is already in progress
let isRefreshing = false;
let refreshSubscribers = [];

// Request interceptor: block mutations when offline
axiosInstance.interceptors.request.use(
  (config) => {
    if (!navigator.onLine && ['post', 'put', 'delete', 'patch'].includes(config.method)) {
      const error = new Error('You are offline. This action requires an internet connection.');
      error.isOfflineError = true;
      emitMessage('warning', 'You are offline. This action requires an internet connection.');
      return Promise.reject(error);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Request interceptor to add auth token from in-memory store
axiosInstance.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // The working branch chosen in the header switcher (persisted by BranchContext).
    // Sent only while one is selected; absent means "all branches".
    try {
      const branchId = localStorage.getItem('activeBranchId');
      if (branchId && branchId !== 'all') config.headers['X-Branch-Id'] = branchId;
    } catch {
      // storage unavailable — no branch header
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Helper to queue failed requests while refresh is in progress
const subscribeTokenRefresh = (callback) => {
  refreshSubscribers.push(callback);
};

const onTokenRefreshed = (newToken) => {
  refreshSubscribers.forEach((cb) => cb(newToken));
  refreshSubscribers = [];
};

const onTokenRefreshFailed = () => {
  refreshSubscribers.forEach((cb) => cb(null));
  refreshSubscribers = [];
};

/** A JSON error body that arrived as a Blob, because the request asked for responseType 'blob'. */
const isJsonBlob = (data) => typeof Blob !== 'undefined' && data instanceof Blob && /json/i.test(data.type);

/** The parsed body, or the Blob itself when it does not parse. */
const parseJsonBlob = async (blob) => {
  try {
    return JSON.parse(await blob.text());
  } catch {
    return blob;
  }
};

// Response interceptor for error handling
// Return full response object so service callers can access status, headers, and data
axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    let errorMessage = 'An unexpected error occurred';
    const originalRequest = error.config;

    if (error.response) {
      // A file download's error body is a Blob, so data.message would be undefined and the
      // toast generic ("Resource not found.", "An unexpected error occurred"). Read the server's
      // JSON out of it first; callers then see it as error.response.data like any other error.
      if (isJsonBlob(error.response.data)) {
        error.response.data = await parseJsonBlob(error.response.data);
      }
      const { status, data } = error.response;

      // Optimistic locking conflict — show global dialog, skip default toast
      if (status === 409 && data?.error === 'OPTIMISTIC_LOCK_CONFLICT') {
        emitConflict();
        error.isOptimisticLockConflict = true;
        error.errorMessage = data.message || 'This record was modified by another user.';
        return Promise.reject(error);
      }

      // The working branch sent in X-Branch-Id is not one this user may work in (taken off their
      // list, or left by another account in this browser): the server names it in `workingBranch`.
      // Forget it, so the screens refetch with the user's own branches; the server's message still
      // shows below. A refused record leaves the working branch alone. No retry, so no loop.
      if (status === 403 && data?.error === 'BRANCH_ACCESS_DENIED' && data?.workingBranch != null) {
        try {
          localStorage.setItem('activeBranchId', 'all');
        } catch {
          // storage unavailable — nothing was stored to forget
        }
        window.dispatchEvent(new Event('erp:branch-reset'));
      }

      // Sample dispatch blocked on its commercial invoice — the screen shows a
      // modal naming the uncovered SRs, so skip the default toast
      if (status === 409 && data?.error === 'INVOICE_REQUIRED') {
        error.errorMessage = data.message;
        error.code = 'INVOICE_REQUIRED';
        return Promise.reject(error);
      }

      // Attempt token refresh on 401 (except for login/refresh/logout endpoints)
      if (
        status === 401 &&
        !originalRequest._retry &&
        !originalRequest.url?.includes('/auth/login') &&
        !originalRequest.url?.includes('/auth/refresh') &&
        !originalRequest.url?.includes('/auth/logout') &&
        !window.location.pathname.includes('/login')
      ) {
        if (isRefreshing) {
          // Another refresh is in progress — queue this request
          return new Promise((resolve, reject) => {
            subscribeTokenRefresh((newToken) => {
              if (newToken) {
                originalRequest.headers.Authorization = `Bearer ${newToken}`;
                resolve(axiosInstance(originalRequest));
              } else {
                error.errorMessage = 'Session expired. Please login again.';
                reject(error);
              }
            });
          });
        }

        originalRequest._retry = true;
        isRefreshing = true;

        // executeTokenRefresh resolves to null when the refresh fails — it does not throw — so the
        // outcome is decided by the token, and the flag is released on every path. Before, a failed
        // refresh left isRefreshing set and the queued requests unsettled, so after an in-app
        // re-login every later 401 queued behind a refresh that would never come.
        let newToken = null;
        try {
          // Use the shared lock to prevent concurrent refresh calls
          // (e.g., if SessionContext proactive refresh is already in-flight).
          // Uses raw `axios` (NOT axiosInstance) so we don't add the
          // Authorization header — the JWT filter would reject an expired token.
          newToken = await executeTokenRefresh(() =>
            axios.post(
              `${axiosInstance.defaults.baseURL}/auth/refresh`,
              null,
              { withCredentials: true }
            ).then((r) => r.data?.token || null)
          );
        } catch {
          newToken = null;
        } finally {
          isRefreshing = false;
        }

        if (newToken) {
          setAccessToken(newToken);
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          onTokenRefreshed(newToken);
          return axiosInstance(originalRequest);
        }

        // Refresh failed — settle the queued requests, then clear all session state
        onTokenRefreshFailed();
        clearAll();
        // Don't hard-redirect — let SessionExpiryGuard handle the expired state
        error.errorMessage = 'Session expired. Please login again.';
        return Promise.reject(error);
      }

      // Extract message from response data
      if (data) {
        if (typeof data === 'string') {
          errorMessage = data;
        } else if (data.message) {
          errorMessage = data.message;
        } else if (data.error) {
          errorMessage = data.error;
        } else if (data.errors && Array.isArray(data.errors)) {
          errorMessage = data.errors.join(', ');
        }
      }

      // Set default messages if no message extracted
      if (!data?.message && !data?.error) {
        switch (status) {
          case 401:
            errorMessage = 'Session expired. Please login again.';
            break;
          case 403:
            errorMessage = 'Access denied. You do not have permission.';
            break;
          case 404:
            errorMessage = 'Resource not found.';
            break;
          case 409:
            errorMessage = 'A conflict occurred. The resource may already exist.';
            break;
          case 422:
            errorMessage = 'Validation failed. Please check your input.';
            break;
          case 500:
            errorMessage = 'Server error occurred. Please try again later.';
            break;
          default:
            break;
        }
      }
    } else if (error.request) {
      errorMessage = 'Network error - please check your connection';
    }

    // A path this server does not serve means its build is older than this screen's, which the
    // server's own wording ("No endpoint GET /api/v1/...") states as if the user had asked for
    // something that does not exist. They cannot act on that, and on a deployed stack it is the
    // one failure that happens purely because the web app shipped ahead of the API.
    if (error.response?.status === 404 && /^No endpoint\s/i.test(String(errorMessage))) {
      error.isEndpointMissing = true;
      errorMessage = 'This screen needs a newer server build than the one running. '
        + 'Some of it will not work until the API is deployed.';
    }

    // Attach extracted message to error object
    error.errorMessage = errorMessage;

    // Show error toast for non-401 errors. A caller that expects the failure and explains it
    // itself (e.g. "no exchange rate stored yet") passes `silent: true` in the request config.
    if ((!error.response || error.response.status !== 401) && !originalRequest?.silent) {
      emitMessage('error', errorMessage);
    }

    return Promise.reject(error);
  }
);

/**
 * File upload wrapper (multipart/form-data)
 */
export const upload = async (url, formData, onProgress = null, extra = {}) => {
  // `extra` carries request options such as `silent`, for a caller that reports the failure itself
  const config = {
    ...extra,
    headers: { 'Content-Type': 'multipart/form-data' },
  };

  if (onProgress) {
    config.onUploadProgress = (progressEvent) => {
      const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
      onProgress(percentCompleted);
    };
  }

  const response = await axiosInstance.post(url, formData, config);
  return response.data;
};

export default axiosInstance;
