/**
 * Client-only keys for the rows of an editable production grid. A row keyed by its array index takes its
 * neighbour's key when a row above it is deleted, so an expanded row, a focused input or an open select moves
 * to the wrong row. Each row gets a key from a counter (never the clock) when it enters the grid; edits keep it,
 * because they copy the row (`{ ...row, field }`), and it is taken off before the rows are sent to the server.
 */
export const ROW_KEY = '_rowKey';

let seq = 0;

/** The row with a client key; a row that already has one keeps it. */
export const withRowKey = (row) => (row?.[ROW_KEY] ? row : { ...row, [ROW_KEY]: `row-${(seq += 1)}` });

/** Every row with a client key: for rows loaded from the server, a chart or an import. */
export const withRowKeys = (rows) => (rows || []).map(withRowKey);

/** The Table `rowKey` of a keyed row. */
export const rowKeyOf = (row) => row[ROW_KEY];

/** The rows as the server takes them, without their client keys. */
export const withoutRowKeys = (rows) => (rows || []).map(({ [ROW_KEY]: _key, ...row }) => row);
