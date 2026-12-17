import { createContext, useContext, useState, useSyncExternalStore } from 'react';

/*
 * The CPR grid's lines as they are now (U054). The table's rows change only when the grid's
 * structure does (lines added, removed or re-sequenced), so a keystroke no longer re-renders the
 * table: each cell subscribes to its own line here, and only the edited line's cells and the
 * totals row render again. Measured on 200 lines x 8 sizes: about 0.5 s of rendering a keystroke before.
 */

const indexed = (lines) => ({ lines, byKey: new Map(lines.map((l) => [l.key, l])) });

/** A store of the grid's lines. The grid publishes each new set of lines; a cell reads and follows one line. */
export const createLineStore = (lines = []) => {
  let state = indexed(lines);
  const listeners = new Set();
  return {
    publish(next) {
      if (next === state.lines) return;
      state = indexed(next);
      listeners.forEach((notify) => notify());
    },
    subscribe(notify) {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    line: (key) => state.byKey.get(key),
    lines: () => state.lines,
  };
};

const EMPTY_STORE = createLineStore();
export const LineStoreContext = createContext(EMPTY_STORE);

/** The line as it is now; the row's own copy until the grid publishes it. */
export const useLiveLine = (row) => {
  const store = useContext(LineStoreContext);
  return useSyncExternalStore(store.subscribe, () => store.line(row.key)) || row;
};

/** Every line as it is now. */
export const useLiveLines = () => {
  const store = useContext(LineStoreContext);
  return useSyncExternalStore(store.subscribe, store.lines);
};

/** Wraps a memoised cell so it is handed the live line: cells of the lines that did not change do not render. */
export const liveCell = (Cell) => {
  const Live = (props) => <Cell {...props} row={useLiveLine(props.row)} />;
  Live.displayName = `Live(${Cell.displayName || Cell.name || 'Cell'})`;
  return Live;
};

/** What the grid's grouping, order and rows depend on. A quantity, allowance or reason edit leaves it unchanged. */
export const gridStructureKey = (lines) => lines
  .map((l) => `${l.key}|${l.fabricId}|${l.colorName}|${l.panelName}|${l.sequenceNo}|${l.processName}|${l.processOtherName ?? ''}`)
  .join('\n');

/** `value` as it was when `key` last changed: the same object while the key stays the same. */
export const useStableUntil = (value, key) => {
  const [held, setHeld] = useState({ key, value });
  if (held.key !== key) {
    setHeld({ key, value });
    return value;
  }
  return held.value;
};
