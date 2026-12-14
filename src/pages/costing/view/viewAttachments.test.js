// The read-only cost sheet view lists the sheet's stored files for the approver (U103).
//   npx vitest run src/pages/costing/view/viewAttachments.test.js
import { describe, test, expect } from 'vitest';
import { viewAttachmentRows } from './viewAttachments';

const file = (fileId, fileCategory, originalFilename = `${fileId}.pdf`) => ({ fileId, fileCategory, originalFilename });

describe('viewAttachmentRows', () => {
  test('labels each file by its kind and lists the garment image, tech pack and chart first', () => {
    const rows = viewAttachmentRows([
      file(1, 'OTHER'), file(2, 'MEASUREMENT_CHART'), file(3, 'IMAGE', 'front.png'), file(4, 'TECHPACK'), file(5, 'AUDIO'),
    ]);
    expect(rows.map((r) => [r.fileId, r.label])).toEqual([
      [3, 'Garment image'], [4, 'Techpack'], [2, 'Measurement Chart'], [5, 'Voice note'], [1, 'Other Uploads'],
    ]);
    expect(rows[0]).toMatchObject({ key: 3, originalFilename: 'front.png' });
  });

  test('an unknown kind counts as other, and files of one kind keep their stored order', () => {
    const rows = viewAttachmentRows([file(7, 'DOCUMENT'), file(8, 'TECHPACK'), file(9, 'TECHPACK')]);
    expect(rows.map((r) => [r.fileId, r.label])).toEqual([[8, 'Techpack'], [9, 'Techpack'], [7, 'Other Uploads']]);
  });

  test('nothing stored gives no rows', () => {
    expect(viewAttachmentRows(null)).toEqual([]);
    expect(viewAttachmentRows([])).toEqual([]);
  });
});
