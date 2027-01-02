import {
  calcAutoProfit,
  calcFinalPrice,
  calcTotalMakingPrice,
  calcTotalOverheadCharges,
} from '../../../../utils/costingConstants';

/**
 * The sheet's totals — whole-garment and per size — in one place. It mirrors the server's
 * CostingCalculator (which stays authoritative on save): fabric is B.1 local plus B.2 import
 * fabric converted at the same rate as imported trims — the Import Rate, or the Actual Rate on a
 * sheet without one — and CMT excludes buyer-supplied fabric
 * from the making price, per size as well as overall. The profit % is the one typed: the target
 * (USD) is a reference the final price is compared with, and fills the profit only on request
 * (profitToMeetTarget).
 */
const sum = (rows = [], field) => rows.reduce((s, r) => s + (Number(r[field]) || 0), 0);
const round2 = (n) => Math.round(n * 100) / 100;
export const rowSizes = (row) => (row.sizes || '').split(',').map((s) => s.trim()).filter(Boolean);
const inSize = (row, size) => { const list = rowSizes(row); return list.length === 0 || list.includes(size); };
// Sizes in the order the sheet lists them (XS, S, M, L…); any a row names outside that list go last.
const bySheetOrder = (sheetSizes = []) => (a, b) => {
  const rank = (s) => { const i = sheetSizes.indexOf(s); return i < 0 ? sheetSizes.length : i; };
  return rank(a) - rank(b) || a.localeCompare(b);
};

export function computeTotals({ sections, commercial }, header, usdToInrRate) {
  const { currency, quoteCurrency, costingType } = header;
  const actualRate = Number(header.actualRate) || 1;
  const importRate = Number(header.importRate) || 0;
  // No conversion when the sheet is already in USD / already in the quote currency. Imports
  // convert at the Import Rate; a sheet saved before it had one still uses the Actual Rate.
  const usdToCostingRateFrom = currency === 'USD' ? 'SAME' : importRate > 0 ? 'IMPORT' : 'ACTUAL';
  const usdToCostingRate = { SAME: 1, IMPORT: importRate, ACTUAL: actualRate }[usdToCostingRateFrom];
  const costingToQuoteRate = currency === quoteCurrency ? 1 : actualRate;
  const isCmt = costingType === 'CMT';

  const breakdown = (pick) => {
    const localFabric = sum(pick('fabric'), 'netCost');
    const importFabricUsd = sum(pick('importFabric'), 'netCost');
    const importFabric = importFabricUsd * usdToCostingRate;
    const fabric = localFabric + importFabric;
    const local = sum(pick('localTrim'), 'price');
    const importedUsd = sum(pick('importedTrim'), 'priceUsd');
    const accessories = local + importedUsd * usdToCostingRate;
    const manufacturing = sum(pick('manufacturing'), 'cost');
    const markup = sum(pick('overhead'), 'cost');
    const making = calcTotalMakingPrice(isCmt ? 0 : fabric, accessories, manufacturing, markup);
    return { fabric, localFabric, importFabricUsd, importFabric, local, importedUsd, accessories, manufacturing, markup, making };
  };
  // USD equivalent exactly as CostingCalculator saves it: the final price when quoting in USD,
  // otherwise the costing-currency total over the stored USD→INR rate.
  const quote = (making, agentPct, profitPct) => {
    const charges = calcTotalOverheadCharges(agentPct, profitPct, making);
    const total = making + charges;
    const final = calcFinalPrice(total, costingToQuoteRate);
    const usd = quoteCurrency === 'USD' ? final : usdToInrRate > 0 ? total / usdToInrRate : 0;
    return { charges, total, final, usd };
  };

  const whole = breakdown((key) => sections[key]);
  const agentPct = Number(commercial.agentCommissionPct) || 0;
  const profitPct = Number(commercial.profitPct) || 0;
  const price = quote(whole.making, agentPct, profitPct);

  const allRows = Object.values(sections).flat();
  const sizeKeys = [...new Set(allRows.flatMap(rowSizes))].sort(bySheetOrder(header.sizes));
  const perSize = sizeKeys.length <= 1 ? [] : sizeKeys.map((size) => {
    const part = breakdown((key) => (sections[key] || []).filter((r) => inSize(r, size)));
    const override = commercial.perSizeOverrides[size] || {};
    const agent = commercial.syncPercentages ? agentPct : override.agentCommissionPct ?? agentPct;
    const profit = commercial.syncPercentages ? profitPct : override.profitPct ?? profitPct;
    return { size, ...part, agentPct: agent, profitPct: profit, targetPrice: override.targetPrice ?? '', ...quote(part.making, agent, profit) };
  });

  return { ...whole, agentPct, profitPct, ...price, usdToCostingRate, usdToCostingRateFrom, costingToQuoteRate, sizeKeys, perSize };
}

/**
 * The profit % that makes the final price (USD) equal the target (USD), or null when it cannot be
 * worked out: no target, no USD price yet (no exchange rate) or nothing costed. The USD price is
 * the total over a fixed rate, so the target is restated in the costing currency at that same
 * ratio and the profit solved as before (calcAutoProfit).
 */
export function profitToMeetTarget(totals, targetUsd) {
  const target = Number(targetUsd) || 0;
  if (!(target > 0) || !(totals.usd > 0) || !(totals.making > 0)) return null;
  const targetTotal = target * (totals.total / totals.usd);
  return round2(calcAutoProfit(targetTotal, totals.making, totals.agentPct));
}

const usd = (n) => `$${n.toFixed(2)}`;

/**
 * Why the costing is at a loss — a negative profit %, or a final price (USD) below the target —
 * for the whole garment and each size priced on its own; null when it is not. A loss never stops a
 * save or a submit: this is the warning shown with them.
 */
export function lossWarning(totals, targetUsd) {
  const reasons = [];
  if (totals.profitPct < 0) reasons.push(`profit is ${totals.profitPct}%`);
  const target = Number(targetUsd) || 0;
  if (target > 0 && totals.usd > 0 && round2(totals.usd) < round2(target)) {
    reasons.push(`the final price ${usd(totals.usd)} is below the target ${usd(target)}`);
  }
  totals.perSize.forEach((p) => {
    const sizeTarget = Number(p.targetPrice) || 0;
    if (p.profitPct < 0 && p.profitPct !== totals.profitPct) reasons.push(`size ${p.size} profit is ${p.profitPct}%`);
    if (sizeTarget > 0 && p.usd > 0 && round2(p.usd) < round2(sizeTarget)) {
      reasons.push(`size ${p.size} final price ${usd(p.usd)} is below its target ${usd(sizeTarget)}`);
    }
  });
  return reasons.length ? `This costing is at a loss: ${reasons.join('; ')}.` : null;
}
