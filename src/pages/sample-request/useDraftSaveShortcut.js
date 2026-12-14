import { useEffect, useRef } from 'react';

/** The open dialog or drawer in front, found the same way as by the app-wide shortcut. */
const topOpenDialog = () => [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
  .filter((dialog) => dialog.getClientRects().length > 0)
  .pop();

/**
 * Ctrl/Cmd + S saves a draft here instead of pressing the primary button.
 *
 * The app-wide shortcut presses the primary button of whatever is in front. On the sample
 * request form that is Submit, and in the Customer Comments dialog it is Save Comments, which
 * records the buyer's decision and closes the request for good. This listener runs first (in the
 * capture phase) and calls `saveDraft` instead, but only while its own surface is in front:
 * the page with no dialog open when `within` is omitted, or the dialog that contains
 * `within.current`. With anything else in front the app-wide shortcut acts as before.
 *
 * `saveDraft` decides for itself whether a save may start (for example, not while one runs).
 */
export default function useDraftSaveShortcut(saveDraft, { enabled = true, within } = {}) {
  const saveRef = useRef(saveDraft);
  useEffect(() => { saveRef.current = saveDraft; });

  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== 's') return;
      const front = topOpenDialog();
      const inFront = within
        ? Boolean(front && within.current && front.contains(within.current))
        : !front;
      if (!inFront) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      saveRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [enabled, within]);
}
