/**
 * Calls to an endpoint the deployed API may not have yet. The web app can reach an environment before the API
 * release that adds the endpoint, so such a call falls back to the way the screen worked before (UI audit, UB06).
 */
import { emitMessage } from '../../components/GlobalMessageEmitter';

/**
 * True when the API answered that it has no such endpoint: 404 for a path it does not map, 405 for a method it does
 * not take there, and 400 INVALID_PARAMETER when the path's last word landed in a numeric `/{id}` route
 * (`GET /grns/allowance-exceptions` reads as `GET /grns/{id}` on an API without it).
 */
export const isMissingEndpoint = (error, segment) => {
  const status = error?.response?.status;
  if (status === 404 || status === 405) return true;
  const data = error?.response?.data;
  return status === 400 && data?.error === 'INVALID_PARAMETER' && segment != null
    && String(data?.message ?? '').includes(`'${segment}'`);
};

/**
 * `probe(config)`'s answer, or `fallback()`'s when the API has no such endpoint. The probe is sent with
 * `{ silent: true }`, so a missing endpoint raises no toast; any other failure is toasted here as the interceptor
 * would have, then thrown. `segment` is the probe path's last word (see isMissingEndpoint).
 */
export const withEndpointFallback = async (probe, fallback, segment) => {
  try {
    return await probe({ silent: true });
  } catch (error) {
    if (isMissingEndpoint(error, segment)) return fallback();
    if (error?.response?.status !== 401 && error?.errorMessage) emitMessage('error', error.errorMessage);
    throw error;
  }
};

/** One page of rows held in full, in the `{ content, totalElements }` shape useServerList takes (page 1-based). */
export const pageOfRows = (rows, page, size) => {
  const list = Array.isArray(rows) ? rows : [];
  const from = (Math.max(1, Number(page) || 1) - 1) * size;
  return { content: list.slice(from, from + size), totalElements: list.length };
};
