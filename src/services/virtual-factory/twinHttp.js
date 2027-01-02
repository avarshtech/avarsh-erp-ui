import axiosInstance from '../core/axiosInstance';

/** A read that has not answered in this long fails, so one slow endpoint marks its own zone instead of holding the floor. */
export const TWIN_TIMEOUT_MS = 20000;

/**
 * Read-only GET for the Virtual Factory. `silent` keeps the global error toast quiet: the screen
 * reads a dozen sources at once and shows a locked or failed source on its own zone instead.
 */
export const twinGet = (url, params) => axiosInstance.get(url, { params, silent: true, timeout: TWIN_TIMEOUT_MS }).then((res) => res.data);

/** The newest rows first, a page large enough for the floor but small enough to stay quick. */
export const newest = (size, extra = {}) => ({ page: 0, size, sort: 'id', direction: 'desc', ...extra });
