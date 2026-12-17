import { useCallback, useEffect, useState } from 'react';
import { App } from 'antd';
import { deleteFile, downloadFileAsBlob, getFilesByEntity, uploadFile } from '../../../../services/core/fileService';
import { toastUnlessHandled } from '../../../../utils/apiError';

// module must be a storage Module enum value: COSTING. The old sheet sent COST_SHEET, which
// the server rejects, so the garment image never uploaded.
const TARGET = { module: 'COSTING', entity: 'COST_SHEET', fileCategory: 'IMAGE' };

/** The garment image stored against the cost sheet: uploaded at once on a saved sheet, staged on a new one. */
export default function useGarmentImage() {
  const { message } = App.useApp();
  const [image, setImage] = useState({ url: null, existing: null, staged: null, busy: false });

  useEffect(() => () => { if (image.url) URL.revokeObjectURL(image.url); }, [image.url]);

  const load = useCallback(async (sheetId) => {
    try {
      const files = await getFilesByEntity('COST_SHEET', sheetId, { silent: true });
      const img = (files || []).find((f) => ['IMAGE', 'PHOTO'].includes(f.fileCategory));
      if (img) setImage({ url: URL.createObjectURL(await downloadFileAsBlob(img.fileId, { silent: true })), existing: img, staged: null, busy: false });
    } catch {
      // No image, or it failed to load — not worth interrupting the user for.
    }
  }, []);

  // The old image is deleted only once the new one is stored: a refused upload keeps it.
  const upload = useCallback(async (file, sheetId, replaced) => {
    const res = await uploadFile(file, { ...TARGET, entityId: sheetId });
    if (replaced?.fileId) await deleteFile(replaced.fileId).catch(() => {});
    return res?.data || res;
  }, []);

  const select = useCallback(async (file, sheetId) => {
    const url = URL.createObjectURL(file);
    if (!sheetId) { setImage((s) => ({ ...s, url, staged: file })); return; }
    const kept = image.existing;
    setImage((s) => ({ ...s, url, busy: true }));
    try {
      const saved = await upload(file, sheetId, kept);
      setImage((s) => ({ ...s, existing: saved, staged: null, busy: false }));
      message.success('Garment image uploaded');
    } catch (e) {
      toastUnlessHandled(message, e, 'Image upload failed. Please try again.');
      // The card shows what is stored again: the old image, or none
      setImage({ url: null, existing: null, staged: null, busy: false });
      if (kept) load(sheetId);
    }
  }, [upload, load, image.existing, message]);

  const remove = useCallback(async () => {
    if (image.existing?.fileId) await deleteFile(image.existing.fileId).catch((e) => toastUnlessHandled(message, e, 'Failed to remove image.'));
    setImage({ url: null, existing: null, staged: null, busy: false });
  }, [image.existing, message]);

  const uploadStaged = useCallback(async (sheetId) => {
    if (!image.staged) return;
    try {
      const saved = await upload(image.staged, sheetId, null);
      setImage((s) => ({ ...s, existing: saved, staged: null }));
    } catch {
      message.warning('Cost sheet saved, but the garment image upload failed. You can upload it again.');
    }
  }, [image.staged, upload, message]);

  return { ...image, load, select, remove, uploadStaged };
}
