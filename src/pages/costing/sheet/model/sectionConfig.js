import { FABRIC_CLASSIFICATIONS } from '../../../../utils/costingConstants';

/**
 * The row sections of a cost sheet: B.1 local and B.2 import fabric, C.1 local and C.2 imported
 * trims, manufacturing and overheads. One generic grid renders all of them from these
 * definitions, so a column added here appears everywhere it is read (grid, details, payload).
 *
 * Column spec types: master (variant / process / overhead picker), consumption, rate, pct,
 * amount, money, text, select, vendor. `main` columns sit in the grid; `details` open under a
 * row when it is expanded, keeping the grid narrow enough to sit beside the live price panel.
 * A text column's `maxLength` is its database column's size (500 when not given): a longer value
 * made the whole save fail with a message that named no field.
 * Titles keep the old sheet's wording — the e2e helpers address cells by header prefix.
 */
export const SECTION_KEYS = ['fabric', 'importFabric', 'localTrim', 'importedTrim', 'manufacturing', 'overhead'];

/** Both fabric sections: the same fabric master and row fields, B.2 priced in USD. */
export const isFabricSection = (key) => key === 'fabric' || key === 'importFabric';

const trimDetails = [
  { type: 'text', field: 'code', title: 'Code', placeholder: 'Item code', maxLength: 100 },
  { type: 'text', field: 'size', title: 'Size', placeholder: 'Size', maxLength: 50 },
];

const fabricDetails = [
  { type: 'select', field: 'classification', title: 'Classification', options: FABRIC_CLASSIFICATIONS },
  { type: 'text', field: 'description', title: 'Description', placeholder: 'Fabric desc' },
  { type: 'text', field: 'fabricWidthStd', title: 'Width (Std)', placeholder: 'e.g. 58"', maxLength: 20 },
  { type: 'text', field: 'fabricWidthVendor', title: 'Width (Vendor)', placeholder: 'e.g. 58"', maxLength: 20 },
  // A fabric row names the mill that supplies it: the Supplier master
  { type: 'vendor', source: 'supplier', title: 'Supplier' },
];

const fabricMain = (currency, rateTitle, amountTitle) => [
  { type: 'master', width: 230 },
  { type: 'consumption', title: 'Consumption', width: 200, calculators: true },
  { type: 'rate', field: 'fabricPrice', title: rateTitle, currency, width: 170, placeholder: 'Rate' },
  { type: 'pct', field: 'allowancePct', title: 'Allowance %', width: 95 },
  { type: 'pct', field: 'wastagePct', title: 'Wastage %', width: 95 },
  { type: 'amount', field: 'netCost', title: amountTitle, currency, width: 120 },
];

/**
 * `imported` marks the two fabric sections, which share the payload's fabricRows: B.2 rows go
 * with imported: true and come back split by it (see rowsOfSection / sectionsToPayloadRows).
 */
export const SECTION_CONFIG = {
  fabric: {
    payloadKey: 'fabricRows',
    imported: false,
    prefix: 'f',
    addText: 'Add Fabric',
    emptyText: 'No fabrics yet. Type a fabric name below, or start from a template.',
    master: { kind: 'variant', slot: 'fabric', title: 'Fabric Name', nameField: 'fabricType' },
    amountField: 'netCost',
    total: { key: 'localFabric', label: 'Local Fabric Total' },
    main: fabricMain('costing', 'Price', 'Net Cost'),
    details: fabricDetails,
  },
  importFabric: {
    payloadKey: 'fabricRows',
    imported: true,
    prefix: 'if',
    addText: 'Add Import Fabric',
    emptyText: 'No import fabric. Add one bought in USD; it is converted at the exchange rate in Section A.',
    master: { kind: 'variant', slot: 'fabric', title: 'Fabric Name', nameField: 'fabricType' },
    amountField: 'netCost',
    total: { key: 'importFabricUsd', label: 'Import Fabric Total (USD)', currency: 'USD' },
    main: fabricMain('USD', 'Price ($)', 'Net Cost ($)'),
    details: fabricDetails,
  },
  localTrim: {
    payloadKey: 'localTrims',
    prefix: 'lt',
    addText: 'Add Local Item',
    emptyText: 'No local accessories yet.',
    master: { kind: 'variant', slot: 'localTrim', title: 'Item', nameField: 'item' },
    amountField: 'price',
    total: { key: 'local', label: 'Local Accessories Total' },
    main: [
      { type: 'master', width: 230 },
      { type: 'consumption', title: 'Consumption', width: 150 },
      { type: 'rate', field: 'cost', title: 'Cost', currency: 'costing', width: 170, placeholder: 'Cost' },
      { type: 'amount', field: 'price', title: 'Price', currency: 'costing', width: 120 },
    ],
    details: trimDetails,
  },
  importedTrim: {
    payloadKey: 'importedTrims',
    prefix: 'it',
    addText: 'Add Imported Item',
    emptyText: 'No imported accessories yet.',
    master: { kind: 'variant', slot: 'importedTrim', title: 'Item', nameField: 'item' },
    amountField: 'priceUsd',
    total: { key: 'importedUsd', label: 'Imported Accessories Total (USD)', currency: 'USD' },
    main: [
      { type: 'master', width: 230 },
      { type: 'consumption', title: 'Consumption', width: 150 },
      { type: 'rate', field: 'costUsd', title: 'Cost ($ USD)', currency: 'USD', width: 170, placeholder: 'Cost' },
      { type: 'amount', field: 'priceUsd', title: 'Price ($ USD)', currency: 'USD', width: 120 },
    ],
    details: trimDetails,
  },
  manufacturing: {
    payloadKey: 'manufacturingRows',
    prefix: 'm',
    addText: 'Add Process',
    emptyText: 'No manufacturing costs yet.',
    master: { kind: 'process', title: 'Process' },
    amountField: 'cost',
    total: { key: 'manufacturing', label: 'Total Manufacturing Cost' },
    main: [
      { type: 'master', width: 220 },
      // A manufacturing row names the job worker or CMT unit: the Vendor master
      { type: 'vendor', source: 'vendor', title: 'Vendor', width: 180 },
      { type: 'money', field: 'cost', title: 'Cost', currency: 'costing', width: 130 },
      { type: 'text', field: 'comments', title: 'Comments', placeholder: 'Notes' },
    ],
    details: [],
  },
  overhead: {
    payloadKey: 'overheadRows',
    prefix: 'o',
    addText: 'Add Overhead',
    emptyText: 'No overhead costs yet.',
    master: { kind: 'overhead', title: 'Description' },
    amountField: 'cost',
    total: { key: 'markup', label: 'Total Markup Cost' },
    main: [
      { type: 'master', width: 220 },
      { type: 'money', field: 'cost', title: 'Cost', currency: 'costing', width: 130 },
      { type: 'text', field: 'comments', title: 'Comments', placeholder: 'Notes' },
    ],
    details: [],
  },
};

/**
 * A section's rows in a saved sheet, a template or a payload (keyed by payloadKey). Both fabric
 * sections read fabricRows, split by `imported`; a row saved before import fabric is local.
 */
export const rowsOfSection = (key, data) => {
  const { payloadKey, imported } = SECTION_CONFIG[key];
  const rows = data?.[payloadKey] || [];
  return imported === undefined ? rows : rows.filter((r) => !!r.imported === imported);
};

/**
 * The sections as the payload's row lists, `pick` choosing each section's rows. The fabric
 * sections merge into fabricRows, each row marked with its section's `imported`.
 */
export const sectionsToPayloadRows = (sections, pick = (key, rows) => rows) => {
  const lists = {};
  SECTION_KEYS.forEach((key) => {
    const { payloadKey, imported } = SECTION_CONFIG[key];
    const rows = pick(key, sections[key] || []);
    lists[payloadKey] = [...(lists[payloadKey] || []), ...(imported === undefined ? rows : rows.map((r) => ({ ...r, imported })))];
  });
  return lists;
};
