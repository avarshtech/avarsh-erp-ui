import { useCallback, useEffect, useRef } from 'react';
import dayjs from 'dayjs';
import {
  autosaveCostSheet, createCostSheet, submitCostSheet, updateCostSheet, withdrawCostSheet,
} from '../../../../services/costing/costingService';
import { COSTING_STATUS } from '../../../../utils/costingConstants';
import { toPayload } from '../model/payloadMapper';

/** The withdraw command needs a reason; saving a submitted sheet as a draft here asks for none. */
const REVISE_REASON = 'Changed in the cost sheet editor after it was submitted';

/**
 * The one save path — Save Draft, Submit and autosave all go through it. Saves run one after
 * another, each starting only when the one before it has settled, so an autosave in flight and a
 * click on Save (or two Ctrl+S) never race each other with the same version; each save sends the
 * version the previous one returned (the server flushes before answering).
 *
 * An existing sheet changes status by its own commands, not by the save: Submit saves the edits
 * with the status the sheet has, then sends it for approval with the version the save answered;
 * Save Draft or Submit on a submitted sheet first takes it back to Draft (the withdraw), then saves
 * the edits (and Submit sends it for approval again). A draft's save beside a command goes as an autosave, so the people told about cost
 * sheets get the command's one message, as before. A new sheet is still created as Draft or Final.
 */
export default function useSheetPersist({ form, sheet, dispatch, totals, meta, setMeta, todaysRate, labelsOf }) {
  const metaRef = useRef(meta);
  // The last save asked for; the next one waits for it, whether it succeeds or fails.
  const queue = useRef(Promise.resolve());
  useEffect(() => { metaRef.current = meta; }, [meta]);

  return useCallback((status, { autosave = false } = {}) => {
    const run = queue.current.then(async () => {
      const adopt = (base, saved) => {
        const next = {
          ...base, id: saved.id, costingId: saved.costingId, version: saved.version,
          status: saved.status, date: saved.date ? dayjs(saved.date) : base.date,
        };
        metaRef.current = next;
        setMeta(next);
        return next;
      };

      let current = metaRef.current;
      const existing = !!current.id && !autosave;
      let withdrawn = false;
      // A submitted sheet opened to revise (the list's Revise) is taken back to Draft before its
      // edits are saved — whether it is then kept as a draft or submitted again. The server
      // refuses edits to a Final sheet, so Submit straight from a revised sheet used to fail (409).
      if (existing && current.status === COSTING_STATUS.FINAL) {
        current = adopt(current, await withdrawCostSheet(current.id, current.version, REVISE_REASON));
        withdrawn = true;
      }
      const submitting = existing && status === COSTING_STATUS.FINAL && current.status !== COSTING_STATUS.FINAL;
      // Beside a command, a draft's edits are saved the way autosave saves them: no WhatsApp
      // message and no feed row of their own, so the command's are the only ones, as when the
      // save itself carried the move. A rejected sheet cannot autosave and is saved as usual.
      const silent = autosave || ((submitting || withdrawn) && current.status === COSTING_STATUS.DRAFT);

      const values = form.getFieldsValue(true);
      const payload = toPayload({
        values, sheet, totals, meta: current, todaysRate, labels: labelsOf(values),
        status: submitting ? current.status : status,
      });
      const saved = silent
        ? await autosaveCostSheet(current.id, payload)
        : current.id ? await updateCostSheet(current.id, payload) : await createCostSheet(payload);
      current = adopt(current, saved);
      dispatch({ type: 'MARK_SAVED', rev: sheet.rev });
      if (!submitting) return saved;

      const submitted = await submitCostSheet(saved.id, saved.version);
      adopt(current, submitted);
      return submitted;
    });
    queue.current = run.catch(() => {});
    return run;
  }, [form, sheet, totals, todaysRate, labelsOf, setMeta, dispatch]);
}
