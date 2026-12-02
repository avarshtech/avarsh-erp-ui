import { useState } from 'react';
import { App } from 'antd';
import { buildStickerSheetHtml } from '../../../../utils/expDocStickerHtml';
import { openPendingPrintWindow, documentFileName } from '../../../../utils/printDoc';
import { generateStickerRun, stickerRunCartons } from '../../../../services/expdoc/expDocService';
import { num, renderContext } from './stickerWorkspaceModel';

/**
 * Records a run of the layout on screen and prints it (owner, 2026-12-02, Q3). The print window
 * opens first, inside the click, saying the labels are being prepared; only then is the run made on
 * the server, and its cartons, as recorded, are written to the window and printed with the layout
 * the run froze. A window the browser blocks records nothing; a run the server refuses closes the
 * window and says why. `busy` spins the Generate button meanwhile; afterwards the workspace reloads,
 * so the history shows the run.
 */
const useStickerRun = ({
  plId, ctx, scope, settings, exporter, askValues, reload,
}) => {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const { paper, faceKeys, printBarcodes } = settings;

  const generate = async (extra = {}) => {
    // Opened before anything is awaited: a browser lets a click open a window, not what follows it
    const printWindow = openPendingPrintWindow({ waiting: 'Preparing the labels…' });
    if (!printWindow) {
      message.warning('Your browser blocked the print window, so nothing was printed or recorded. Allow pop-ups for this site, then print again.');
      return;
    }
    setBusy(true);
    let run = null;
    try {
      // The layout on screen is the one recorded — not whatever the service would pick now.
      run = await generateStickerRun(plId, {
        version: ctx.pl.version,
        scope,
        templateId: ctx.layout.id,
        paper,
        faceKeys,
        printBarcodes,
        askValues,
        ...extra,
      });
      const all = await stickerRunCartons(run);
      const html = buildStickerSheetHtml(all.cartons, {
        layout: (run.templateSnapshot || ctx.layout).stickerLayout,
        paper: run.paper ?? paper,
        faceKeys: run.faceKeys,
        printBarcodes: run.printBarcodes,
        draft: run.fromDraft,
        title: documentFileName({ docType: 'Stickers', buyer: ctx.pl.buyerName, docNo: run.runNo }),
        ctx: renderContext(all.context, exporter, run.askValues),
      });
      if (printWindow.print(html)) {
        message.success(`${run.runNo} — ${num(run.labelCount)} label(s) for cartons ${run.cartonLabel}`);
      } else {
        message.warning(`${run.runNo} is recorded, but its print window was closed. Print those cartons again: it will be a reprint.`);
      }
      reload();
    } catch (e) {
      printWindow.close();
      if (run) {
        message.error(`${run.runNo} is recorded, but its labels could not be prepared${e.message ? ` (${e.message})` : ''}. Print those cartons again: it will be a reprint.`);
        reload();
      } else if (!e.isOptimisticLockConflict) {
        // A list changed meanwhile opens the conflict dialog instead
        message.error(e.message || 'Could not generate stickers');
      }
    } finally {
      setBusy(false);
    }
  };

  return { busy, generate };
};

export default useStickerRun;
