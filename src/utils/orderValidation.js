/**
 * The checks an order must pass to be saved as a draft, or submitted (confirmed). Pure, so the
 * order form and the order view's Submit button apply the same rules.
 */
import { orderLineSizes } from './orderSizes';

export const COSTING_ID_PATTERN = /^CST\/\d{2}-\d{2}\/\d{4,}$/;

/**
 * @param header  { orderType, costingId, buyerId, material, component, components, paymentTerms, paymentDays, fabricDescription,
 *                  costingVerified } — costingVerified false: the form's last lookup did not accept this costing ID
 *                  (it was rejected, failed, or has not run since the ID was changed); left out, buyerId stands for it.
 * @param lines   form-shaped lines: { buyerPoNo, destination, dispatchDate, sizePreset, sizes, sizePrices, colorRows }
 * @param isSubmit true for Submit/Resubmit, false for Save Draft
 * @returns the error messages, in form order; empty when the order passes
 */
export const orderValidationErrors = (header, lines, isSubmit) => {
  const errors = [];
  const values = header || {};

  // ── Order Details (in form layout order) ──
  // Costing is optional for SAMPLE orders — bulk costing is raised only after
  // the buyer confirms the sample.
  const isSampleOrder = values.orderType === 'SAMPLE';
  const costingBlank = !values.costingId?.trim() || values.costingId.trim() === 'CST/';
  if (costingBlank) {
    if (!isSampleOrder) errors.push('Costing ID is required');
  } else if (!COSTING_ID_PATTERN.test(values.costingId.trim())) {
    errors.push('Costing ID format is invalid (expected: CST/25-26/1001)');
  } else if (!values.buyerId || values.costingVerified === false) {
    errors.push('Costing ID has not been verified — click outside the field or press Enter to look it up');
  }
  if (isSampleOrder && !values.buyerId) errors.push('Buyer is required for a sample order');
  if (!values.material) errors.push('Material is required');
  if (!values.component) errors.push('Component is required');
  if (values.component === 'Multiple' && (values.components || []).length < 2) {
    errors.push('Please define at least 2 components for Multiple component type');
  }
  if (!values.paymentTerms) errors.push('Payment Terms is required');
  if (!values.paymentDays || values.paymentDays <= 0) {
    errors.push('Payment Days is required and must be greater than 0');
  }
  if (!values.fabricDescription?.trim()) errors.push('Fabric Description is required');

  // Stop here if order details have errors — don't validate lines yet
  if (errors.length > 0) return errors;

  const orderLines = lines || [];
  // ── Order Lines ──
  if (orderLines.length === 0) errors.push('At least one Order Line is required');

  // Check for duplicate Buyer PO + Destination
  const seen = new Set();
  orderLines.forEach((line, idx) => {
    if (line.buyerPoNo && line.destination) {
      const key = `${line.buyerPoNo}::${line.destination}`;
      if (seen.has(key)) {
        errors.push(
          `Lines #${idx + 1}: Buyer PO '${line.buyerPoNo}' + Destination '${line.destination}' is duplicated — combine into a single line`
        );
      }
      seen.add(key);
    }
  });

  // Per-line validation
  orderLines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const sizes = line.sizes || [];
    const sizePrices = line.sizePrices || {};

    if (!line.buyerPoNo?.trim()) errors.push(`Line #${lineNum}: Buyer PO No is required`);
    if (!line.destination) errors.push(`Line #${lineNum}: Destination is required`);
    if (!line.dispatchDate) errors.push(`Line #${lineNum}: Dispatch Date is required`);

    if (isSubmit) {
      if (!line.sizePreset) {
        errors.push(`Line #${lineNum}: Size preset is required`);
      } else if (sizes.length === 0) {
        errors.push(`Line #${lineNum}: Configure sizes for the selected preset`);
      } else {
        // Must have at least one qty entered
        const hasAnyQty = (line.colorRows || []).some((row) =>
          sizes.some((s) => (row.quantities?.[s] || 0) > 0)
        );
        if (!hasAnyQty) {
          errors.push(`Line #${lineNum}: Enter at least one size quantity`);
        } else {
          // For every size with qty, price must be set; for every size with price, qty must be set
          sizes.forEach((s) => {
            const sizeHasQty = (line.colorRows || []).some((row) => (row.quantities?.[s] || 0) > 0);
            const sizePrice = sizePrices[s] || 0;
            if (sizeHasQty && sizePrice <= 0) {
              errors.push(`Line #${lineNum}: Price is missing for size "${s}" which has quantity entered`);
            }
            if (!sizeHasQty && sizePrice > 0) {
              errors.push(`Line #${lineNum}: Quantity is missing for size "${s}" which has a price entered`);
            }
          });
        }

        // Color names must be filled
        const emptyColors = (line.colorRows || []).filter((r) => !r.colorName?.trim());
        if (emptyColors.length > 0) {
          errors.push(`Line #${lineNum}: Color/Print name is required for all color rows`);
        }
      }
    }
  });

  return errors;
};

/** The submit errors of a saved order as the API returns it (the order view's Submit button). */
export const savedOrderSubmitErrors = (order, presets = []) => {
  if (!order) return ['The order could not be read'];
  const header = {
    orderType: order.orderType,
    costingId: order.costingId || '',
    buyerId: order.buyerId,
    material: order.material,
    component: order.component,
    components: order.components || [],
    paymentTerms: order.paymentTermsId,
    paymentDays: order.paymentDays,
    fabricDescription: order.fabricDescription,
  };
  const lines = (order.orderLines || []).map((l) => ({
    buyerPoNo: l.buyerPoNo || '',
    destination: l.destination || '',
    dispatchDate: l.dispatchDate || null,
    sizePreset: l.sizePresetId,
    sizes: orderLineSizes(l, presets),
    sizePrices: l.sizePrices || {},
    colorRows: l.colorRows || [],
  }));
  return orderValidationErrors(header, lines, true);
};
