import { openPendingPrintWindow, printInFrame } from '../../../utils/printDoc';
import { companyForPrint } from '../../../utils/printCompany';

/**
 * The window a "Save & Print" button prints into, opened inside the click before anything is awaited (a browser
 * lets a click open a window, not what follows it). Null when the browser blocked it: the record is saved all the
 * same, and printSaved prints its document through a frame of the page instead. A blocked pop-up never stops a save.
 */
export const openSavePrintWindow = (waiting) => openPendingPrintWindow({ waiting });

/** Prints into the window opened for it; false when that window was blocked, or is gone or unusable by now. */
const printInWindow = (printWindow, html) => {
  try {
    return Boolean(printWindow?.print(html));
  } catch {
    printWindow?.close();
    return false;
  }
};

/**
 * Prints a document the server has just recorded, into the window opened for it or, when a pop-up blocker refused that
 * window or closed it before the document was ready, through an off-screen frame. `build(prints, org)` makes the HTML
 * with utils/cuttingRoomPrints, loaded only now rather than with the screen (ui-standards rule 12), and the company
 * profile. Never throws: false when nothing printed (the document could not be prepared), so the screen can say the
 * record is saved but its document did not print.
 */
export const printSaved = async (printWindow, build) => {
  try {
    const [prints, org] = await Promise.all([import('../../../utils/cuttingRoomPrints'), companyForPrint()]);
    const html = build(prints, org || {});
    return printInWindow(printWindow, html) || printInFrame(html);
  } catch {
    printWindow?.close();
    return false;
  }
};
