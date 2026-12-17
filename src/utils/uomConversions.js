import { formatAmount } from './formatters';

/**
 * Garment-industry UOM conversions.
 *
 * An item is purchased in its PRIMARY UOM and consumed in its SECONDARY UOM —
 * thread is bought in Cones but consumed in Meters, buttons are bought in Gross
 * but consumed in Pieces. The conversion factor answers "how many secondary UOM
 * make one primary UOM", and is stored per item because it genuinely varies:
 * one supplier's cone holds 5000m, another's holds 4000m.
 */

/**
 * Standard conversions that are fixed by definition, keyed by `primary>secondary`
 * symbol as seeded in mst_units_of_measure. Used only to pre-fill the field —
 * the user can always override.
 *
 * Deliberately absent: cone>m, roll>m, bdl>pcs, set>pcs, bag>kg. These vary by
 * item and supplier, so a preset would be a guess dressed up as a fact.
 */
export const UOM_CONVERSION_PRESETS = {
  'm>cm': 100,
  'm>mm': 1000,
  'yd>in': 36,
  'yd>m': 0.9144,
  'kg>g': 1000,
  'lb>g': 453.592,
  'grs>pcs': 144,
  'grs>dz': 12,
  'dz>pcs': 12,
  'pr>pcs': 2,
  'L>ml': 1000,
  'sqm>sqft': 10.7639,
};

/** Standard factor for a UOM pair, or null when the pair has no fixed conversion. */
export const getPresetFactor = (primarySymbol, secondarySymbol) => {
  if (!primarySymbol || !secondarySymbol) return null;
  const key = `${primarySymbol}>${secondarySymbol}`;
  return UOM_CONVERSION_PRESETS[key] ?? null;
};

/**
 * Whether a conversion is actually in play. False when there is no secondary UOM
 * (common for trims) or it matches the primary — both mean quantities pass
 * through untouched, which is a valid setup rather than an error.
 */
export const conversionApplies = (primaryUomId, secondaryUomId, factor) => {
  if (secondaryUomId == null || primaryUomId == null) return false;
  if (String(secondaryUomId) === String(primaryUomId)) return false;
  return Number(factor) > 0;
};

/** Convert a quantity from the secondary (consumption) UOM into the primary (purchase) UOM. */
export const convertToPrimary = (qtySecondary, factor) => {
  const qty = Number(qtySecondary);
  const f = Number(factor);
  if (!Number.isFinite(qty)) return null;
  if (!(f > 0)) return qty;
  return qty / f;
};

/** Full-word sentence for confirmation UI: "1 Gross = 144 Pieces". */
export const formatConversionLabel = (primaryName, secondaryName, factor) => {
  if (!primaryName || !secondaryName || !(Number(factor) > 0)) return '';
  const f = formatAmount(Number(factor), { maxDecimals: 6 });
  return `1 ${primaryName} = ${f} ${secondaryName}`;
};

/** Compact symbol form for dense table cells: "1 grs = 144 pcs". */
export const formatConversionShort = (primarySymbol, secondarySymbol, factor) =>
  formatConversionLabel(primarySymbol, secondarySymbol, factor);

// ─── Mass units ──────────────────────────────────────────────────────────────
// The knits consumption formula (L x W x NOP x GSM / 10000) inherently produces GRAMS,
// but the row it feeds stores consumption in the item's own secondary UOM — which may be
// grams, kilograms or pounds. These helpers restate a grams figure in that unit.

/**
 * Grams in one unit, keyed by NORMALISED symbol. Deliberately alias-based rather than
 * matched against the seeded symbols: the seed ships 'g'/'kg' but live tenants create
 * their own UOM rows and use 'GMS', 'KGS', 'Grams' — all of which must resolve.
 */
const GRAMS_PER_MASS_UNIT = {
  g: 1, gm: 1, gms: 1, gram: 1, grams: 1,
  kg: 1000, kgs: 1000, kilo: 1000, kilos: 1000, kilogram: 1000, kilograms: 1000,
  lb: 453.59237, lbs: 453.59237, pound: 453.59237, pounds: 453.59237,
  oz: 28.349523125, ozs: 28.349523125, ounce: 28.349523125, ounces: 28.349523125,
};

/** Lowercase, trim, drop a trailing period — 'GMS. ' and 'gms' must match the same key. */
export const normaliseUomSymbol = (symbol) =>
  String(symbol ?? '').trim().toLowerCase().replace(/\.+$/, '');

// Unit identity by alias, mirroring the API's shared.uom.StockUom: the UOM master
// ships 'KG' while goods receipts wrote 'Kilogram', and both are the same unit.
const UOM_ALIASES = {
  g: ['g', 'gm', 'gms', 'gram', 'grams', 'grm', 'grms'],
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms'],
  lb: ['lb', 'lbs', 'pound', 'pounds'],
  m: ['m', 'mtr', 'mtrs', 'meter', 'meters', 'metre', 'metres'],
  cm: ['cm', 'cms', 'centimeter', 'centimeters', 'centimetre', 'centimetres'],
  yd: ['yd', 'yds', 'yard', 'yards'],
  pcs: ['pc', 'pcs', 'piece', 'pieces', 'nos', 'no'],
  cone: ['cone', 'cones'],
};
const CANONICAL_UOM = Object.fromEntries(
  Object.entries(UOM_ALIASES).flatMap(([canon, names]) => names.map((n) => [n, canon])),
);

/** Whether two unit names denote the same unit ('KG' and 'Kilogram' do). */
export const sameUom = (a, b) => {
  const ca = CANONICAL_UOM[normaliseUomSymbol(a)] ?? normaliseUomSymbol(a);
  const cb = CANONICAL_UOM[normaliseUomSymbol(b)] ?? normaliseUomSymbol(b);
  return ca !== '' && ca === cb;
};

/** Grams per one unit of `symbol`, or null when it is not a unit of mass. */
export const gramsPerUnitOf = (symbol) =>
  GRAMS_PER_MASS_UNIT[normaliseUomSymbol(symbol)] ?? null;

/** Whether `symbol` denotes a unit of mass (and so can carry a grams-based figure). */
export const isMassUom = (symbol) => gramsPerUnitOf(symbol) != null;

/**
 * Restate a grams figure in `symbol`. A non-mass or unknown symbol returns the grams
 * unchanged — callers warn rather than silently emitting a figure in the wrong unit.
 */
export const convertGramsTo = (grams, symbol) => {
  const g = Number(grams);
  if (!Number.isFinite(g)) return null;
  const per = gramsPerUnitOf(symbol);
  return per == null ? g : g / per;
};

/**
 * Sensible decimal places for a mass figure: gram-scale units need 2 (59.33 GMS),
 * kilogram-scale units need 4 to hold the same precision (0.0593 KG).
 */
export const massDecimalPlaces = (symbol) => ((gramsPerUnitOf(symbol) ?? 1) >= 1000 ? 4 : 2);

// ─── Converting between units of one kind ────────────────────────────────────

/** Metres in one unit of length, keyed by canonical or normalised symbol. */
const METRES_PER_LENGTH_UNIT = {
  m: 1, cm: 0.01, mm: 0.001, yd: 0.9144,
  in: 0.0254, inch: 0.0254, inches: 0.0254, ft: 0.3048, feet: 0.3048, foot: 0.3048,
};

/**
 * Restate `value` given in `fromUom` in `toUom`: masses through grams, lengths through metres,
 * the same unit unchanged. Null when the two units cannot be converted (different kinds, or one
 * unknown), so the caller can warn instead of writing a figure in the wrong unit.
 */
export const convertQuantity = (value, fromUom, toUom) => {
  const v = Number(value);
  if (!Number.isFinite(v)) return null;
  if (sameUom(fromUom, toUom)) return v;
  const gFrom = gramsPerUnitOf(fromUom);
  const gTo = gramsPerUnitOf(toUom);
  if (gFrom != null && gTo != null) return (v * gFrom) / gTo;
  const lengthOf = (u) => {
    const n = normaliseUomSymbol(u);
    return METRES_PER_LENGTH_UNIT[CANONICAL_UOM[n] ?? n] ?? null;
  };
  const mFrom = lengthOf(fromUom);
  const mTo = lengthOf(toUom);
  if (mFrom != null && mTo != null) return (v * mFrom) / mTo;
  return null;
};
