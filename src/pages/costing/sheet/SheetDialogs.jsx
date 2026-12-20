import { App, Form } from 'antd';
import { convertGramsTo, convertQuantity, sameUom } from '../../../utils/uomConversions';
import KnitsConsumptionModal from '../KnitsConsumptionModal';
import WovenConsumptionModal from '../WovenConsumptionModal';
import ConsumptionCalcModal from '../ConsumptionCalcModal';
import BomImportModal from '../BomImportModal';
import CostingTemplateModal from '../CostingTemplateModal';
import BuyerPriceTrendModal from '../BuyerPriceTrendModal';
import { useSheet } from './CostingSheetContext';
import { SECTION_CONFIG, sectionsToPayloadRows } from './model/sectionConfig';
import { hydrateRows, nextKey, recalcRow } from './model/rowFactory';
import CopyCostingDrawer from './start/CopyCostingDrawer';
import useStartFrom from './start/useStartFrom';
import AiCaptureModal from './ai/AiCaptureModal';
import AiDraftReviewDrawer from './ai/AiDraftReviewDrawer';

const round4 = (n) => Math.round(n * 10000) / 10000;

/** Every modal and drawer the sheet opens. At most one is open; `dialog` says which. */
export default function SheetDialogs() {
  const { message } = App.useApp();
  const { form, sheet, dispatch, masters, dialog, openDialog, closeDialog } = useSheet();
  const { applyTemplate } = useStartFrom();
  const buyerId = Form.useWatch('buyerId', form);
  const type = dialog?.type;
  const rowKey = dialog?.payload?.rowKey;
  // The fabric section the calculator was opened from: B.1 local or B.2 import
  const section = dialog?.payload?.section || 'fabric';
  const row = rowKey ? sheet.sections[section].find((r) => r.key === rowKey) : null;
  const updateRow = (patch) => dispatch({ type: 'UPDATE_ROW', section, key: rowKey, patch });

  const onKnits = (totalGrams, parts) => {
    const grams = convertGramsTo(totalGrams, row?.uom) ?? 0;
    updateRow({ consumption: Math.round(grams * 10000) / 10000, knitsParts: parts });
    closeDialog();
  };
  /**
   * A calculator's figure in the row's own unit (the woven calculator works in metres, the AI in
   * kgs or meters, while a row may keep GMS or yards). Returns the converter, or null with a
   * warning when the units cannot be converted and the figure goes in as-is.
   */
  const toRowUnit = (fromUom, label) => {
    if (!row?.uom || !fromUom || sameUom(row.uom, fromUom)) return (v) => v;
    if (convertQuantity(1, fromUom, row.uom) == null) {
      message.warning(`${label} calculated in ${String(fromUom).toUpperCase()} but this fabric is consumed in ${row.uom.toUpperCase()}. Check the value — it was applied as-is.`);
      return (v) => v;
    }
    return (v) => round4(convertQuantity(v, fromUom, row.uom));
  };
  const onWoven = (consumption) => {
    const convert = toRowUnit('m', 'Woven calculator');
    updateRow({ consumption: convert(consumption) });
    closeDialog();
  };
  const onAiConsumption = (result) => {
    const convert = toRowUnit(result.uom, 'AI');
    if (result.splitBySizes && row) {
      const rows = (result.sizes || []).map((size) => recalcRow(section, {
        ...row, key: nextKey(SECTION_CONFIG[section].prefix), sizes: size, consumption: convert(result.consumptionPerSize?.[size] || 0), uom: row.uom || result.uom,
      }));
      dispatch({ type: 'REPLACE_ROW', section, key: rowKey, rows });
    } else {
      updateRow({ consumption: convert(result.consumption), uom: row?.uom || result.uom });
    }
    closeDialog();
    message.success('Consumption updated from the AI calculation.');
  };
  // "Verify in calculator": the AI's panels, in grams per garment, open in the knits calculator.
  const onOpenKnits = (aiParts, gsm, size) => openDialog('knits', {
    rowKey,
    section,
    parts: (aiParts || []).map((p, i) => ({
      key: `kp_ai_${i}`, partName: p.partName || `Part ${i + 1}`, length: '', width: '', nop: p.numberOfPieces || 1, gsm: gsm || '',
      gramsPerPart: p.contributionPerSize?.[size] != null ? Math.round(p.contributionPerSize[size] * 100000) / 100 : '',
    })),
  });
  const onBom = ({ fabricRows, localTrims, importedTrims }) => {
    dispatch({
      type: 'APPLY_ROWS', mode: 'append',
      rows: { fabric: hydrateRows('fabric', fabricRows), localTrim: hydrateRows('localTrim', localTrims), importedTrim: hydrateRows('importedTrim', importedTrims) },
    });
    message.success('BOM lines imported.');
  };

  const values = form.getFieldsValue(['costingType', 'pricingUnit', 'currency', 'quoteCurrency']);
  const templateData = {
    ...sectionsToPayloadRows(sheet.sections),
    header: { ...values, agentCommissionPct: sheet.commercial.agentCommissionPct, profitPct: sheet.commercial.profitPct },
  };

  return (
    <>
      <KnitsConsumptionModal open={type === 'knits'} onCancel={closeDialog} onApply={onKnits}
        initialParts={dialog?.payload?.parts || row?.knitsParts || []} targetUom={row?.uom || ''} />
      <WovenConsumptionModal open={type === 'woven'} onCancel={closeDialog} onApply={onWoven} />
      <ConsumptionCalcModal open={type === 'aiConsumption'} onClose={closeDialog} onApply={onAiConsumption}
        onOpenKnitsCalc={onOpenKnits} fabricRow={row} />
      <BomImportModal open={type === 'bom'} onClose={closeDialog} styleId={form.getFieldValue('styleNo')} onApply={onBom} />
      {/* One per mode: a shared one turned into the Load view while Save closed, and lost the
          reset of the name and description that runs after the close. */}
      <CostingTemplateModal open={type === 'template'} mode="load" onClose={closeDialog} onApply={applyTemplate} />
      <CostingTemplateModal open={type === 'saveTemplate'} mode="save" onClose={closeDialog} currentData={templateData} />
      <BuyerPriceTrendModal open={type === 'priceTrend'} onClose={closeDialog} buyerId={buyerId}
        buyerName={masters.buyerOptions.find((b) => b.value === buyerId)?.label} />
      {type === 'copy' && <CopyCostingDrawer open onClose={closeDialog} />}
      {type === 'capture' && (
        <AiCaptureModal initialMode={dialog.payload?.mode} onClose={closeDialog} onRead={(draft) => openDialog('aiReview', { draft })} />
      )}
      {type === 'aiReview' && <AiDraftReviewDrawer draft={dialog.payload.draft} onClose={closeDialog} />}
    </>
  );
}
