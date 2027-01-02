// Node-only: a Cutting PO's CAD marker is kept in file storage against the PO (review U150), the way a
// BOM line keeps its marker. A replacement is uploaded before the old file is deleted, so a failed upload
// never leaves the PO without one; a removal deletes; the requests are silent and a failure is returned.
//   npx vitest run src/pages/po/cutting/markerFile.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const files = vi.hoisted(() => ({
  uploadFile: vi.fn(),
  deleteFile: vi.fn(),
  getFilesByEntity: vi.fn(),
}));

vi.mock('../../../services/core/fileService', () => files);

const {
  CAD_MARKER_FILE, pickMarkerFile, loadMarkerFile, syncMarkerFile,
} = await import('./markerFile.js');

const OLD = { fileId: 'old', fileCategory: 'CAD_MARKER', originalFilename: 'v1.dxf', createdAt: '2026-12-01T10:00:00' };
const NEW = { fileId: 'new', fileCategory: 'CAD_MARKER', originalFilename: 'v2.dxf', createdAt: '2026-12-02T10:00:00' };
const picked = { name: 'v2.dxf' };

beforeEach(() => {
  vi.resetAllMocks();
});

describe('pickMarkerFile', () => {
  test('takes the newest CAD marker and ignores other files', () => {
    const doc = { fileId: 'doc', fileCategory: 'DOCUMENT', createdAt: '2026-12-09T10:00:00' };
    expect(pickMarkerFile([OLD, doc, NEW])).toBe(NEW);
    expect(pickMarkerFile({ data: [NEW, OLD] })).toBe(NEW);
    expect(pickMarkerFile([doc])).toBeNull();
    expect(pickMarkerFile(null)).toBeNull();
  });
});

describe('loadMarkerFile', () => {
  test('reads the PO\'s files quietly, as a Cutting PO', async () => {
    files.getFilesByEntity.mockResolvedValue([OLD]);
    expect(await loadMarkerFile(7)).toBe(OLD);
    expect(files.getFilesByEntity).toHaveBeenCalledWith('CUTTING_PO', 7, { silent: true });
  });

  test('a PO whose files cannot be read has no marker, and nothing is asked for an unsaved PO', async () => {
    files.getFilesByEntity.mockRejectedValue(new Error('400'));
    expect(await loadMarkerFile(7)).toBeNull();
    expect(await loadMarkerFile(null)).toBeNull();
    expect(files.getFilesByEntity).toHaveBeenCalledTimes(1);
  });
});

describe('syncMarkerFile', () => {
  test('a picked file is stored against the PO as its CAD marker, silently', async () => {
    files.uploadFile.mockResolvedValue(NEW);
    const r = await syncMarkerFile({ poId: 7, stored: null, staged: picked, removed: false });
    expect(files.uploadFile).toHaveBeenCalledWith(picked, { ...CAD_MARKER_FILE, entityId: 7 }, null, { silent: true });
    expect(CAD_MARKER_FILE).toEqual({ module: 'PRODUCTION', entity: 'CUTTING_PO', fileCategory: 'CAD_MARKER' });
    expect(r).toEqual({ stored: NEW, error: null });
    expect(files.deleteFile).not.toHaveBeenCalled();
  });

  test('a replacement is uploaded before the old marker is deleted', async () => {
    const order = [];
    files.uploadFile.mockImplementation(async () => { order.push('upload'); return NEW; });
    files.deleteFile.mockImplementation(async (id) => { order.push(`delete ${id}`); });
    const r = await syncMarkerFile({ poId: 7, stored: OLD, staged: picked, removed: false });
    expect(order).toEqual(['upload', 'delete old']);
    expect(r).toEqual({ stored: NEW, error: null });
  });

  test('a failed upload keeps the old marker and returns the error', async () => {
    const fail = Object.assign(new Error('Request failed'), { errorMessage: 'Invalid entity' });
    files.uploadFile.mockRejectedValue(fail);
    const r = await syncMarkerFile({ poId: 7, stored: OLD, staged: picked, removed: false });
    expect(files.deleteFile).not.toHaveBeenCalled();
    expect(r).toEqual({ stored: OLD, error: fail });
  });

  test('the old marker failing to delete after a replacement still counts as stored', async () => {
    files.uploadFile.mockResolvedValue(NEW);
    files.deleteFile.mockRejectedValue(new Error('gone'));
    expect(await syncMarkerFile({ poId: 7, stored: OLD, staged: picked, removed: false })).toEqual({ stored: NEW, error: null });
  });

  test('a removed marker is deleted; a failed delete keeps it and returns the error', async () => {
    files.deleteFile.mockResolvedValueOnce({});
    expect(await syncMarkerFile({ poId: 7, stored: OLD, staged: null, removed: true })).toEqual({ stored: null, error: null });
    expect(files.deleteFile).toHaveBeenCalledWith('old', { silent: true });

    const fail = new Error('403');
    files.deleteFile.mockRejectedValueOnce(fail);
    expect(await syncMarkerFile({ poId: 7, stored: OLD, staged: null, removed: true })).toEqual({ stored: OLD, error: fail });
  });

  test('nothing picked and nothing removed changes nothing', async () => {
    expect(await syncMarkerFile({ poId: 7, stored: OLD, staged: null, removed: false })).toEqual({ stored: OLD, error: null });
    expect(await syncMarkerFile({ poId: 7, stored: null, staged: null, removed: true })).toEqual({ stored: null, error: null });
    expect(files.uploadFile).not.toHaveBeenCalled();
    expect(files.deleteFile).not.toHaveBeenCalled();
  });
});
