import { useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { errorText } from '../../../../utils/apiError';
import { COSTING_STATUS } from '../../../../utils/costingConstants';

const DELAY_MS = 4000;
const IDLE = { phase: 'idle', at: null, reason: null };

/**
 * Saves an existing Draft by itself a few seconds after the last change. Never a new sheet (that
 * would claim the style for a costing the user may abandon — it is kept in the browser instead)
 * and never a submitted or approved one, where a save would revert it to Draft. After a failure
 * it pauses rather than retrying, keeping the server's reason (`reason`) for the status line; a
 * version conflict raises the usual conflict dialog instead. The pause lasts until the sheet is
 * saved some other way (Save as Draft, Submit): every successful save gives the sheet a new
 * version, and autosave resumes from there.
 */
export default function useDraftAutosave({ meta, dirty, rev, busy, persist, canSave }) {
  const [state, setState] = useState(IDLE);
  // The version the failed autosave was sent against, read when it fails.
  const versionRef = useRef(meta.version);
  useEffect(() => { versionRef.current = meta.version; }, [meta.version]);
  const paused = state.phase === 'paused' && state.version === meta.version;
  const enabled = !!meta.id && meta.status === COSTING_STATUS.DRAFT && dirty && !busy && !paused;

  useEffect(() => {
    if (!enabled) return undefined;
    const timer = setTimeout(async () => {
      if (!canSave()) return;
      setState({ phase: 'saving', at: null, reason: null });
      try {
        await persist(COSTING_STATUS.DRAFT, { autosave: true });
        setState({ phase: 'saved', at: dayjs(), reason: null });
      } catch (e) {
        setState({
          phase: 'paused', at: null, reason: e?.isOptimisticLockConflict ? null : errorText(e, null), version: versionRef.current,
        });
      }
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled, rev, persist, canSave]);

  // A pause lifted by a later save reads as idle, so its warning goes with it.
  return state.phase === 'paused' && !paused ? IDLE : state;
}
