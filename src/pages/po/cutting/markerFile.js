import { uploadFile, deleteFile, getFilesByEntity } from '../../../services/core/fileService';

/**
 * A Cutting PO's CAD marker is kept in file storage against the PO, the way a BOM line keeps its
 * marker (review U150). The PO's own `markerFileUrl` still carries the file's name, so lists and
 * prints that read it are unchanged.
 */
export const CAD_MARKER_FILE = { module: 'PRODUCTION', entity: 'CUTTING_PO', fileCategory: 'CAD_MARKER' };

const stamp = (f) => Date.parse(f?.createdAt || '') || 0;

/** The newest CAD marker among a PO's stored files, or null. */
export const pickMarkerFile = (files) => {
  const list = Array.isArray(files) ? files : (files?.data || []);
  return list
    .filter((f) => f && f.fileCategory === CAD_MARKER_FILE.fileCategory)
    .reduce((best, f) => (!best || stamp(f) >= stamp(best) ? f : best), null);
};

/** The PO's stored CAD marker, or null when it has none or it cannot be read. Never toasts. */
export const loadMarkerFile = async (poId) => {
  if (!poId) return null;
  try {
    return pickMarkerFile(await getFilesByEntity(CAD_MARKER_FILE.entity, poId, { silent: true }));
  } catch {
    return null;
  }
};

/**
 * Brings the PO's stored marker in line with the form, once the PO is saved and has an id.
 *
 * - A picked file is uploaded first; the file it replaces is deleted only once the new one is stored,
 *   so a failed upload never leaves the PO with no marker.
 * - A removed file (nothing picked) is deleted.
 *
 * The requests are silent: the caller reports a failure once, in its own words, with `error`.
 * Returns the marker now stored and the error of the step that failed, if any. Never throws.
 */
export const syncMarkerFile = async ({ poId, stored, staged, removed }) => {
  const quiet = { silent: true };
  let current = stored || null;
  let error = null;
  if (staged) {
    try {
      const uploaded = await uploadFile(staged, { ...CAD_MARKER_FILE, entityId: poId }, null, quiet);
      // The old marker goes once the new one is stored; if that delete fails, the newer file still wins
      if (current?.fileId) await deleteFile(current.fileId, quiet).catch(() => {});
      current = uploaded || null;
    } catch (e) {
      error = e;
    }
  } else if (removed && current?.fileId) {
    try {
      await deleteFile(current.fileId, quiet);
      current = null;
    } catch (e) {
      error = e;
    }
  }
  return { stored: current, error };
};
