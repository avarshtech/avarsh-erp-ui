// A partly refused attachment batch on a new sheet is not uploaded again by the next save (U107).
//   npx vitest run src/pages/costing/sheet/model/attachmentFiles.test.js
import { describe, test, expect } from 'vitest';
import { keepUnstored } from './attachmentFiles';

const staged = (name, size) => ({ uid: `rc-${name}`, name, size });
const stored = (fileId, name, size) => ({ uid: fileId, fileId, name, size, status: 'done' });

describe('keepUnstored', () => {
  test('files the server stored are listed as stored, and only the refused one stays staged', () => {
    const previous = {
      TECHPACK: [staged('a.pdf', 10), staged('b.pdf', 20)],
      MEASUREMENT_CHART: [staged('chart.png', 30)],
      OTHER: [],
    };
    const next = keepUnstored({ TECHPACK: [stored('f1', 'a.pdf', 10)], MEASUREMENT_CHART: [], OTHER: [] }, previous);
    expect(next.TECHPACK).toEqual([stored('f1', 'a.pdf', 10), staged('b.pdf', 20)]);
    expect(next.MEASUREMENT_CHART).toEqual([staged('chart.png', 30)]);
    expect(next.OTHER).toEqual([]);
  });

  test('a file matches only by name and size within its own category', () => {
    const previous = { TECHPACK: [staged('a.pdf', 10)], OTHER: [staged('a.pdf', 10)] };
    const next = keepUnstored({ TECHPACK: [stored('f1', 'a.pdf', 10)], OTHER: [stored('f2', 'a.pdf', 99)] }, previous);
    expect(next.TECHPACK).toEqual([stored('f1', 'a.pdf', 10)]);
    expect(next.OTHER).toEqual([stored('f2', 'a.pdf', 99), staged('a.pdf', 10)]);
  });

  test('stored files from before are not listed twice: the read-back is the list of record', () => {
    const previous = { TECHPACK: [stored('f0', 'old.pdf', 5), staged('new.pdf', 6)] };
    const next = keepUnstored({ TECHPACK: [stored('f0', 'old.pdf', 5)] }, previous);
    expect(next.TECHPACK).toEqual([stored('f0', 'old.pdf', 5), staged('new.pdf', 6)]);
  });
});
