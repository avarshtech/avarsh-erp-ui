import { useState } from 'react';

/**
 * The allowance an input shows once the document's allowance moves from `seed` to `documentPct`: the new one,
 * unless the user has typed their own since it was seeded.
 */
export const followedAllowance = (value, seed, documentPct) => (value === seed ? documentPct : value);

/**
 * [value, setValue] for an allowance input that starts at the requirement's allowance (Add to Grid's Allowance %,
 * the toolbar's "Apply allowance to all") and follows it when it changes, as when a draft save re-takes the order's
 * allowance (U069). A value the user typed is kept.
 */
const useDocumentAllowance = (documentPct) => {
  const [value, setValue] = useState(documentPct);
  const [seed, setSeed] = useState(documentPct);
  if (seed !== documentPct) {
    // Adjusted while rendering, not in an effect, so the input never shows the old allowance (react.dev, "You
    // Might Not Need an Effect": adjusting state when a prop changes).
    setSeed(documentPct);
    setValue(followedAllowance(value, seed, documentPct));
  }
  return [value, setValue];
};

export default useDocumentAllowance;
