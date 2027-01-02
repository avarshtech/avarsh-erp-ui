import {
  useState, useEffect, useMemo, useCallback,
} from 'react';
import { searchHsCodes } from '../../services/master/hsCodeService';
import { codeToAdd, hsCodeOptions } from './hsCodeOptions';

/**
 * The codes an HS code picker offers, from GET /hs-codes: the active ones, searched on the server as the user types
 * (the start of a code, or a word of its description), the first page when the picker first opens. Nothing is asked
 * until then, so a grid of pickers costs no request until one is used.
 *
 * - `value` is the code the field holds: it stays among the options (hsCodeOptions).
 * - The option that adds a code is offered only once the answer for the typed text is in, so it never flickers in
 *   for a code the master turns out to have.
 * - `refresh()` asks again (after a code is added).
 */
const useHsCodeOptions = ({ value, canAdd }) => {
  const [typed, setTyped] = useState('');
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(typed), 300);
    return () => clearTimeout(timer);
  }, [typed]);
  const search = settled.trim();

  const [opened, setOpened] = useState(false);
  const [round, setRound] = useState(0);
  const requestKey = opened || search ? `${round}|${search}` : null;

  const [answer, setAnswer] = useState({ requestKey: null, rows: [], failed: false });

  useEffect(() => {
    if (!requestKey) return undefined;
    let cancelled = false;
    searchHsCodes({ search })
      .then((rows) => { if (!cancelled) setAnswer({ requestKey, rows, failed: false }); })
      // The interceptor has already toasted; the list says so in place.
      .catch(() => { if (!cancelled) setAnswer({ requestKey, rows: [], failed: true }); });
    return () => { cancelled = true; };
  }, [requestKey, search]);

  const answered = Boolean(requestKey) && answer.requestKey === requestKey;
  const loading = Boolean(requestKey) && !answered;
  const failed = answered && answer.failed;
  const addable = answered && !failed && settled === typed ? codeToAdd(typed) : '';

  const options = useMemo(
    () => hsCodeOptions(answered ? answer.rows : [], { value, addable, canAdd }),
    [answered, answer, value, addable, canAdd],
  );

  const onSearch = useCallback((text) => setTyped(text), []);
  // Opening starts from the first page: antd clears the box on a pick or a blur without calling onSearch, so the
  // last search would otherwise still list its results under an empty box.
  const onOpenChange = useCallback((open) => {
    if (!open) return;
    setOpened(true);
    setTyped('');
    setSettled('');
  }, []);
  const refresh = useCallback(() => setRound((r) => r + 1), []);

  return {
    options, loading, failed, onSearch, onOpenChange, refresh,
  };
};

export default useHsCodeOptions;
