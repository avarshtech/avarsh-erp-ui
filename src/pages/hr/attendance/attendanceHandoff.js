/**
 * What a file read on the Reports screen hands to the entry screen to be reviewed.
 *
 * <p>Reading and reviewing are two screens now: the month comes in where the months live, and the
 * rows are corrected and saved where the grid is. The parse result has to cross between them.</p>
 *
 * <p>A module holder rather than router state, deliberately. React Router puts state through
 * {@code history.state}, which is structure-cloned and size-limited; a month of a real export is
 * 8,463 rows and well over a megabyte. This never leaves memory, and it is taken exactly once so a
 * later visit to the entry screen does not resurrect a month somebody already dealt with.</p>
 */
let pending = null;

/** Hand over a parse result, with the unit and month it was read for. */
export const handOff = (payload) => {
  pending = payload;
};

/** Take it, leaving nothing behind. Null when there is nothing waiting. */
export const takeHandoff = () => {
  const held = pending;
  pending = null;
  return held;
};
