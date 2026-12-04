/**
 * How an export invoice's exchange rate reads on screen (owner, 2026-11-17: the CBIC customs export rate in force
 * on the invoice date). Pure.
 *
 * The server takes an invoice's terms from its orders (erp-purchase exportdoc/rules/InvoiceTerms) and decides
 * whether its rate blocks finalise (InvoiceFx). The browser's copies of the terms rules were retired after Export
 * Docs Phase 8; the cases the server's port was proven with stay in the API's parity fixtures
 * (expDocInvoiceTerms.retired.json). CUSTOMS_RATE_STALE_DAYS stays in the live fixture, so it keeps matching
 * InvoiceFx's.
 */

/** CBIC notifies twice a month, so a rate in force for longer has probably been replaced. */
export const CUSTOMS_RATE_STALE_DAYS = 16;

const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / 86400000);

/**
 * How the invoice's exchange rate reads on screen: the tag, its tooltip, and a warning when there is
 * no rate or the customs rate in force is older than a notification cycle. Invoices made before the
 * customs rate list carry MASTER / MASTER_LIVE.
 */
export const invoiceFxStatus = (inv) => {
  if (inv.fxSource === 'MANUAL') {
    return { tag: 'manual', color: 'purple', tooltip: `Overridden: ${inv.fxOverrideReason || 'no reason recorded'}`, warning: null };
  }
  if (!(Number(inv.fxRate) > 0)) {
    return {
      tag: 'no rate', color: 'red', tooltip: null,
      warning: `No customs rate for ${inv.currency || 'this currency'} is in force on ${inv.invoiceDate}. Add the CBIC notification under "Customs rates" on the Export Invoices list, or override the rate.`,
    };
  }
  if (inv.fxSource === 'CUSTOMS') {
    const age = inv.fxDate && inv.invoiceDate ? dayNo(inv.invoiceDate) - dayNo(inv.fxDate) : 0;
    return {
      tag: 'customs rate',
      color: 'blue',
      tooltip: `CBIC customs export rate${inv.fxNotificationNo ? `, notification ${inv.fxNotificationNo}` : ''}, in force from ${inv.fxDate}.`,
      warning: age > CUSTOMS_RATE_STALE_DAYS
        ? `This rate has been in force for ${age} days. CBIC notifies twice a month: check that no newer notification applies to ${inv.invoiceDate}.`
        : null,
    };
  }
  return { tag: 'rate master', color: 'default', tooltip: 'Taken from the rate master before customs rates were kept.', warning: null };
};
