import { useCallback, useEffect, useMemo, useState } from 'react';
import { SECTION_KEYS } from '../model/sectionConfig';
import { hydrateRows } from '../model/rowFactory';
import { isDirty } from '../model/sheetReducer';
import { getCurrentUser } from '../../../../utils/permissions';

// One key per user: a shared key offered one user's unsaved figures to the next person signing in
// on the same browser. The draft is the user's own, so logout keeps it (as the Preview data is).
const LEGACY_SHARED_KEY = 'costing-sheet:unsaved-new';
const keyFor = (userId) => (userId == null ? null : `${LEGACY_SHARED_KEY}:u${userId}`);
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const read = (key) => {
  if (!key) return null;
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) || 'null');
    return saved && Date.now() - saved.at < MAX_AGE_MS ? saved : null;
  } catch {
    return null;
  }
};
const write = (key, value) => {
  if (!key) return;
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
};
const remove = (key) => {
  if (!key) return;
  try { window.localStorage.removeItem(key); } catch { /* blocked */ }
};
// The old shared draft cannot be told apart by user, so nobody is offered it.
const dropLegacySharedDraft = () => { try { window.localStorage.removeItem(LEGACY_SHARED_KEY); } catch { /* blocked */ } };

/**
 * A new, never-saved sheet is kept in this browser as you type, and offered back if the page is
 * closed before the first save. It is not saved to the server until you save it — an abandoned
 * draft there would claim the style (one costing per style).
 */
export default function useLocalDraft({ isNew, form, sheet, dispatch }) {
  const key = useMemo(() => keyFor(getCurrentUser()?.id ?? getCurrentUser()?.username ?? null), []);
  const [offer, setOffer] = useState(() => (isNew ? read(key) : null));
  useEffect(() => { dropLegacySharedDraft(); }, []);

  useEffect(() => {
    if (!isNew || !isDirty(sheet)) return undefined;
    const timer = setTimeout(() => write(key, {
      at: Date.now(),
      values: form.getFieldsValue(true),
      sheet: { sections: sheet.sections, notes: sheet.notes, commercial: sheet.commercial },
    }), 1500);
    return () => clearTimeout(timer);
  }, [isNew, sheet, form, key]);

  const restore = useCallback(() => {
    if (!offer) return;
    const headerBefore = form.getFieldsValue(Object.keys(offer.values || {}));
    form.setFieldsValue(offer.values);
    const sections = Object.fromEntries(SECTION_KEYS.map((k) => [k, hydrateRows(k, offer.sheet.sections?.[k])]));
    dispatch({ type: 'APPLY_SHEET', sheet: { ...offer.sheet, sections }, header: headerBefore });
    setOffer(null);
  }, [offer, form, dispatch]);

  const discard = useCallback(() => { remove(key); setOffer(null); }, [key]);
  // After a save: the stored draft is gone, and so is the offer of it (Restore would overwrite the
  // saved costing with the old figures).
  const clear = useCallback(() => { remove(key); setOffer(null); }, [key]);

  return { offer, restore, discard, clear };
}
