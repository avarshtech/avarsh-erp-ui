import { beforeEach, describe, expect, it, vi } from 'vitest';
import { printInFrame } from '../../../utils/printDoc';
import { companyForPrint } from '../../../utils/printCompany';
import { printSaved } from './printSaved';

vi.mock('../../../utils/printDoc', () => ({ openPendingPrintWindow: vi.fn(), printInFrame: vi.fn(() => true) }));
vi.mock('../../../utils/printCompany', () => ({ companyForPrint: vi.fn(async () => ({ name: 'Avarsh' })) }));
vi.mock('../../../utils/cuttingRoomPrints', () => ({ note: (org) => `<p>note of ${org.name}</p>` }));

const HTML = '<p>note of Avarsh</p>';
const note = (prints, org) => prints.note(org);

describe('printSaved: a saved record prints its document whatever became of the pop-up', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('prints into the window opened in the click', async () => {
    const printWindow = { print: vi.fn(() => true), close: vi.fn() };
    expect(await printSaved(printWindow, note)).toBe(true);
    expect(printWindow.print).toHaveBeenCalledWith(HTML);
    expect(printInFrame).not.toHaveBeenCalled();
  });

  it('prints through the page when the browser blocked the window', async () => {
    expect(await printSaved(null, note)).toBe(true);
    expect(printInFrame).toHaveBeenCalledWith(HTML);
  });

  it('prints through the page when the window was closed while the record was being saved', async () => {
    const printWindow = { print: vi.fn(() => false), close: vi.fn() };
    expect(await printSaved(printWindow, note)).toBe(true);
    expect(printInFrame).toHaveBeenCalledWith(HTML);
  });

  it('prints through the page when the window can no longer be written, and closes that window', async () => {
    const printWindow = { print: vi.fn(() => { throw new Error('SecurityError'); }), close: vi.fn() };
    expect(await printSaved(printWindow, note)).toBe(true);
    expect(printWindow.close).toHaveBeenCalledTimes(1);
    expect(printInFrame).toHaveBeenCalledWith(HTML);
  });

  it('answers false, never throwing, when the document could not be prepared', async () => {
    companyForPrint.mockRejectedValueOnce(new Error('offline'));
    const printWindow = { print: vi.fn(), close: vi.fn() };
    expect(await printSaved(printWindow, note)).toBe(false);
    expect(printWindow.close).toHaveBeenCalledTimes(1);
    expect(printInFrame).not.toHaveBeenCalled();
  });
});
