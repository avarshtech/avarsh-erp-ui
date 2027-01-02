import { useEffect, useState } from 'react';
import { checkStickerGeneration } from '../../../../services/expdoc/expDocService';

/**
 * The server's pre-flight for a generate: cartons blocked, cartons changed since printed, what the
 * run needs, and whether the button may be pressed. It checks the layout on screen with the faces
 * ticked and the barcode choice. Only the latest check lands, and `checking` holds until it has.
 */
const useStickerCheck = (plId, {
  scope, ctx, printBarcodes, faceKeys,
}) => {
  const [done, setDone] = useState({ check: null });

  useEffect(() => {
    if (!ctx) return undefined;
    let latest = true;
    const land = (check) => { if (latest) setDone({ scope, ctx, printBarcodes, faceKeys, check }); };
    // Quiet: a failure shows once, as the button's reason, not as a toast too
    checkStickerGeneration(plId, {
      scope, templateId: ctx.layout?.id, printBarcodes, faceKeys,
    }, { silent: true })
      .then(land)
      // A check that cannot run blocks the button with its reason rather than failing the page.
      .catch((e) => land({ canGenerate: false, blockedReason: e.message || 'The print check could not run.' }));
    return () => { latest = false; };
  }, [plId, scope, ctx, printBarcodes, faceKeys]);

  const current = done.scope === scope && done.ctx === ctx
    && done.printBarcodes === printBarcodes && done.faceKeys === faceKeys;
  return { check: done.check, checking: !current };
};

export default useStickerCheck;
