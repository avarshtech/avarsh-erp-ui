import { laysAwaitingTmb } from './tmbUtils';

/**
 * Whether a bundling preview answers the TMB gate itself: the API's preview names the lays still waiting on a passed
 * TMB check since finding U259 (an empty list when none is, or when the gate is off). An older API's has no field.
 */
export const previewAnswersTmb = (preview) => Array.isArray(preview?.laysAwaitingTmb);

const WAITING = { awaiting: null, reason: null, blocked: true, unreadable: false, fromPreview: false };

/**
 * BR-FR-06-07: may the Generate Bundles drawer bundle the Cut PO's cut pieces yet. Every lay on its cutting report
 * needs a passed Top-Middle-Bottom check. The bundling preview's answer decides (U259): its `blockedReason` is set
 * exactly when the server would refuse a run, naming the lays. A preview without the field (an API from before U259)
 * leaves it to the drawer, as before: the lays on the cutting report judged against the Cut PO's own TMB checks.
 *
 * @param cutPoId the Cut PO picked
 * @param preview the preview answered for it: undefined while out, null when it failed
 * @param report  the cutting report read (any Cut PO's: only this one's counts)
 * @param checks  this Cut PO's TMB checks: undefined while out, null when they could not be read
 * @returns {{ awaiting: string[]|null, reason: string|null, blocked: boolean, unreadable: boolean,
 *   fromPreview: boolean }} awaiting: the lays held back, null while not known; reason: the server's, when it
 *   would refuse; unreadable: the checks could not be read; fromPreview: the preview answered.
 */
export const bundlingTmbGate = ({ cutPoId, preview, report, checks }) => {
  if (!cutPoId) return { awaiting: [], reason: null, blocked: false, unreadable: false, fromPreview: false };
  if (previewAnswersTmb(preview)) {
    const reason = preview.blockedReason || null;
    return { awaiting: preview.laysAwaitingTmb, reason, blocked: Boolean(reason), unreadable: false, fromPreview: true };
  }
  if (preview === undefined) return WAITING; // its answer may settle it
  if (checks === null) return { ...WAITING, unreadable: true };
  if (!report || report.cutPo?.id !== cutPoId || checks === undefined) return WAITING;
  const awaiting = laysAwaitingTmb(report.lays, checks).map((l) => l.layRef);
  return { awaiting, reason: null, blocked: awaiting.length > 0, unreadable: false, fromPreview: false };
};
