import { openPendingPrintWindow } from '../../../utils/printDoc';
import { companyForPrint } from '../../../utils/printCompany';

/** What a cutting screen says when the browser would not open the print window: nothing was sent to the server. */
export const PRINT_BLOCKED = 'Your browser blocked the print window, so nothing was saved. Allow pop-ups for this site, then save again.';

/**
 * The window a "Save & Print" button prints into, opened inside the click before anything is awaited (a browser
 * lets a click open a window, not what follows it). Null when the browser blocked it: then nothing is saved.
 */
export const openSavePrintWindow = (waiting) => openPendingPrintWindow({ waiting });

/**
 * Prints a document the server has just recorded into the window opened for it. `build(prints, org)` makes the
 * HTML with utils/cuttingRoomPrints, loaded only now rather than with the screen (ui-standards rule 12), and the
 * company profile. Never throws: false when nothing printed (the window was closed meanwhile, or the document
 * could not be prepared), so the screen can say the record is saved but its document did not print.
 */
export const printSaved = async (printWindow, build) => {
  try {
    const [prints, org] = await Promise.all([import('../../../utils/cuttingRoomPrints'), companyForPrint()]);
    return printWindow.print(build(prints, org || {}));
  } catch {
    printWindow.close();
    return false;
  }
};
