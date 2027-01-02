/**
 * The attachment lists after a batch upload the server refused part-way. It stores a batch file
 * by file, so the files before the refused one are kept: they are listed as stored, and only the
 * staged files it did not store (matched by category, name and size) stay staged for the next
 * save. Before, the whole batch stayed staged and each later save stored another copy.
 *
 * @param {Object<string, Array>} stored   the sheet's stored files, by category, as just read back
 * @param {Object<string, Array>} previous the lists before the upload (stored and staged files)
 */
export const keepUnstored = (stored, previous) => Object.fromEntries(Object.entries(stored).map(([category, list]) => [
  category,
  [
    ...list,
    ...(previous[category] || []).filter((f) => !f.fileId && !list.some((s) => s.name === f.name && (s.size ?? 0) === f.size)),
  ],
]));
