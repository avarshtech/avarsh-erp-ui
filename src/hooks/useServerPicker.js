import { useCallback, useEffect, useMemo, useState } from 'react';

const uniqueById = (rows) => [...new Map(rows.map((r) => [r.id, r])).values()];

/**
 * Rows for a picker over a register the server pages: the newest ones once the picker opens, plus the server's
 * matches for what is typed (300 ms after the last key), so an old record is still found by its number. The select
 * goes on filtering these rows by label as the user types.
 *
 * `fetchRows(search)` resolves to an array (`search` is undefined for the newest rows) and must be stable. Nothing is
 * asked until the picker opens or text is typed; with `eager` the newest rows load at once. An answer that arrives
 * after a newer request was sent is dropped. `refresh()` asks again.
 *
 * Spread `onSearch` and `onOpenChange` onto the select.
 */
const useServerPicker = (fetchRows, { eager = false } = {}) => {
  const [typed, setTyped] = useState('');
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(typed.trim()), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const [opened, setOpened] = useState(eager);
  const [round, setRound] = useState(0);
  const [recent, setRecent] = useState({ key: null, rows: [] });
  const [matches, setMatches] = useState({ key: null, rows: [] });

  const recentKey = opened ? String(round) : null;
  useEffect(() => {
    if (!recentKey) return undefined;
    let cancelled = false;
    fetchRows(undefined)
      .then((rows) => { if (!cancelled) setRecent({ key: recentKey, rows: rows || [] }); })
      // The interceptor has already toasted; the picker simply offers nothing.
      .catch(() => { if (!cancelled) setRecent({ key: recentKey, rows: [] }); });
    return () => { cancelled = true; };
  }, [recentKey, fetchRows]);

  const matchKey = settled ? `${round}|${settled}` : null;
  useEffect(() => {
    if (!matchKey) return undefined;
    let cancelled = false;
    fetchRows(settled)
      .then((rows) => { if (!cancelled) setMatches({ key: matchKey, rows: rows || [] }); })
      .catch(() => { if (!cancelled) setMatches({ key: matchKey, rows: [] }); });
    return () => { cancelled = true; };
  }, [matchKey, settled, fetchRows]);

  const recentIn = recentKey != null && recent.key === recentKey;
  const matchesIn = matchKey != null && matches.key === matchKey;
  const loading = (recentKey != null && !recentIn) || (matchKey != null && !matchesIn);
  const rows = useMemo(
    () => uniqueById([...(recentIn ? recent.rows : []), ...(matchesIn ? matches.rows : [])]),
    [recentIn, recent, matchesIn, matches],
  );

  const onSearch = useCallback((text) => setTyped(text), []);
  const onOpenChange = useCallback((open) => { if (open) setOpened(true); }, []);
  const refresh = useCallback(() => setRound((r) => r + 1), []);

  return { rows, loading, onSearch, onOpenChange, refresh };
};

export default useServerPicker;
