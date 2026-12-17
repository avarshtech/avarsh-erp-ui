import { SR_STATUS } from '../../../utils/sampleRequestConstants';

/** The statuses a recorded decision leaves a request in: Save Comments closes it at one of them. */
const DECIDED_STATUSES = [SR_STATUS.APPROVED, SR_STATUS.REJECTED, SR_STATUS.REVISION_REQUIRED];

/**
 * Where a request's customer comments stand: 'NONE', 'DRAFT' or 'RECORDED'.
 *
 * Read from the request's `feedbackState` (list rows carry no feedback record), else from its feedback. A draft
 * can hold a chosen decision while the request is still open, and the server calls that RECORDED too, so a
 * decision counts as recorded only once it has closed the request; until then it is a draft.
 */
export const feedbackStateOf = (sr) => {
  const state = sr?.feedbackState
    ?? (sr?.feedback ? (sr.feedback.decision ? 'RECORDED' : 'DRAFT') : 'NONE');
  return state === 'RECORDED' && !DECIDED_STATUSES.includes(sr?.status) ? 'DRAFT' : state;
};
