import { createContext, useCallback, useContext, useMemo, useReducer, useState } from 'react';
import { Form } from 'antd';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import { initialSheet, isDirty, sheetReducer, undoHeader } from './model/sheetReducer';
import { computeTotals, lossWarning } from './model/costCalculator';
import useSheetMasters from './hooks/useSheetMasters';
import useVariantOptions from './hooks/useVariantOptions';
import useBuyerStyles from './hooks/useBuyerStyles';
import useExchangeRate from './hooks/useExchangeRate';
import usePastPrices from './hooks/usePastPrices';
import useSheetLoader from './hooks/useSheetLoader';
import useSheetPersist from './hooks/useSheetPersist';
import useSheetSave from './hooks/useSheetSave';
import useDraftAutosave from './hooks/useDraftAutosave';
import useLocalDraft from './hooks/useLocalDraft';
import useAttachments from './hooks/useAttachments';
import useGarmentImage from './hooks/useGarmentImage';
import { EDITABLE_STATUSES } from '../../../utils/costingConstants';

const SheetContext = createContext(null);

const EMPTY_META = { id: null, costingId: null, version: null, status: null, date: null, scenarioGroupId: null };

/**
 * The costing sheet's state and wiring, shared by every part of the page (and later the Help
 * Genie): the header form, the row sections, totals, masters, save and autosave.
 */
export function CostingSheetProvider({ id, instanceKey, children }) {
  const [form] = Form.useForm();
  const [sheet, dispatch] = useReducer(sheetReducer, undefined, initialSheet);
  const [meta, setMeta] = useState(EMPTY_META);
  const [dialog, setDialog] = useState(null);

  const masters = useSheetMasters();
  const fabric = useVariantOptions(masters.categories.fabric);
  const localTrim = useVariantOptions(masters.categories.localTrim);
  const importedTrim = useVariantOptions(masters.categories.importedTrim);
  const variants = useMemo(() => ({ fabric, localTrim, importedTrim }), [fabric, localTrim, importedTrim]);

  const buyerId = Form.useWatch('buyerId', form);
  const currency = Form.useWatch('currency', form);
  const quoteCurrency = Form.useWatch('quoteCurrency', form);
  const actualRate = Form.useWatch('actualRate', form);
  const importRate = Form.useWatch('importRate', form);
  const costingType = Form.useWatch('costingType', form);
  const pricingUnit = Form.useWatch('pricingUnit', form);
  const sizes = Form.useWatch('sizes', form);
  const header = useMemo(
    () => ({ currency, quoteCurrency, actualRate, importRate, costingType, pricingUnit, sizes: sizes || [] }),
    [currency, quoteCurrency, actualRate, importRate, costingType, pricingUnit, sizes],
  );

  const rates = useExchangeRate(currency, quoteCurrency);
  const totals = useMemo(() => computeTotals(sheet, header, rates.usdToInrRate), [sheet, header, rates.usdToInrRate]);
  const styles = useBuyerStyles(buyerId);
  const pastPrices = usePastPrices();
  // Files dropped on a submitted or approved sheet wait for the save that takes it back to Draft.
  const markChanged = useCallback(() => dispatch({ type: 'MARK_DIRTY' }), []);
  const attachments = useAttachments(meta.id, {
    hold: !!meta.status && !EDITABLE_STATUSES.includes(meta.status), onStage: markChanged,
  });
  const garmentImage = useGarmentImage();

  const { load: loadAttachments } = attachments;
  const { load: loadImage } = garmentImage;
  const onLoaded = useCallback((loaded) => { loadAttachments(loaded.id); loadImage(loaded.id); }, [loadAttachments, loadImage]);
  const loading = useSheetLoader(id, { form, dispatch, meta, setMeta, onLoaded });

  const dirty = isDirty(sheet);
  // Keyed by the URL id: a new sheet's first save clears the guard to move to /costing/edit/:id,
  // and anything typed while that save ran must be guarded again there.
  const { clearDirty } = useUnsavedChanges(dirty, id);
  const localDraft = useLocalDraft({ isNew: !id, form, sheet, dispatch });

  const labelsOf = useCallback((values) => ({
    buyerName: masters.buyerOptions.find((b) => b.value === values.buyerId)?.label,
    styleNo: styles.options.find((s) => s.value === values.styleNo)?.label,
  }), [masters.buyerOptions, styles.options]);
  const persist = useSheetPersist({ form, sheet, dispatch, totals, meta, setMeta, todaysRate: rates.todaysRate, labelsOf });

  const { uploadStaged: uploadAttachments } = attachments;
  const { uploadStaged: uploadImage } = garmentImage;
  const { clear: clearLocalDraft } = localDraft;
  const afterSave = useCallback(async (sheetId) => {
    await uploadAttachments(sheetId);
    await uploadImage(sheetId);
    clearLocalDraft();
  }, [uploadAttachments, uploadImage, clearLocalDraft]);

  const loss = useMemo(() => lossWarning(totals, sheet.commercial.targetPrice), [totals, sheet.commercial.targetPrice]);
  const save = useSheetSave({ form, persist, meta, dirty, sections: sheet.sections, afterSave, clearDirty, instanceKey, loss });
  const canAutosave = useCallback(() => {
    const v = form.getFieldsValue(['buyerId', 'styleNo', 'sizes', 'actualRate']);
    return !!(v.buyerId && v.styleNo && v.sizes?.length && Number(v.actualRate) > 0);
  }, [form]);
  const autosave = useDraftAutosave({ meta, dirty, rev: sheet.rev, busy: save.busy, persist, canSave: canAutosave });

  // The recording, photos or tech pack an AI draft was read from; attached to the sheet on save.
  const addAiSources = useCallback((fileIds) => setMeta((m) => ({
    ...m, aiSourceFileIds: [...new Set([...(m.aiSourceFileIds || []), ...fileIds])],
  })), []);

  // Undo takes the last batch back: its rows, notes and commercials, and the header fields it set
  // (which live in the form, so they are set back here).
  const undo = useCallback(() => {
    const header = undoHeader(sheet);
    if (header) form.setFieldsValue(header);
    dispatch({ type: 'UNDO' });
  }, [sheet, form]);

  const openDialog = useCallback((type, payload) => setDialog({ type, payload }), []);
  const closeDialog = useCallback(() => setDialog(null), []);

  // Memoised (UI standard rule 13). It does not spare the consumers a keystroke: an edit changes
  // `sheet` and `totals`, so every consumer, each grid cell included, still re-renders on it.
  const isNew = !id;
  const value = useMemo(() => ({
    form, sheet, dispatch, meta, header, totals, rates, masters, variants, styles, pastPrices,
    attachments, garmentImage, loading, dirty, save, autosave, localDraft, isNew,
    dialog, openDialog, closeDialog, addAiSources, instanceKey, undo,
  }), [
    form, sheet, meta, header, totals, rates, masters, variants, styles, pastPrices,
    attachments, garmentImage, loading, dirty, save, autosave, localDraft, isNew,
    dialog, openDialog, closeDialog, addAiSources, instanceKey, undo,
  ]);
  return <SheetContext.Provider value={value}>{children}</SheetContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSheet = () => useContext(SheetContext);
