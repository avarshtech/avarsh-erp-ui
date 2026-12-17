import { errorText } from '../../utils/apiError';

/**
 * What to tell the user when a report run fails.
 *
 * The server answers a failed run (5xx) with the database exception's own text,
 * which for a grammar error is the whole generated SQL: nothing the user can act
 * on, and more than they should see. A server-side failure is described here
 * instead, with the trace reference support needs to find it in the log. A
 * refusal (4xx) keeps the server's message, which is written for the user.
 */
export const reportFailureText = (err, fallback = 'The report could not be run') => {
  const status = err?.response?.status;
  if (status >= 500) {
    const traceId = err.response.headers?.['x-trace-id'];
    return traceId ? `${fallback} (reference ${traceId}).` : `${fallback}.`;
  }
  return errorText(err, fallback);
};
