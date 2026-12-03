/**
 * The key two colour names are matched on, so "Classic Blue 19-4052" and "19-4052" reconcile: the Pantone code when
 * the name carries one, else its PMS number, else the name in lower case with its spaces collapsed.
 *
 * The order, the packing room and the buyer's sheets each spell a colour their own way. V-09, the order-vs-packed
 * comparison and Orders → EANs all match colours on this key, and the server's port of it is
 * exportdoc/rules/ColourKeys.java. It mirrors the normalisation OrderView applies when grouping order colours.
 */
export const colourKey = (name) => {
  const raw = String(name ?? '').trim();
  if (!raw) return '';
  const pantone = raw.match(/(\d{2}-\d{3,4})/);
  if (pantone) return pantone[1];
  const pms = raw.match(/PMS\s*(\d+)/i);
  if (pms) return `pms${pms[1]}`;
  return raw.toLowerCase().replace(/\s+/g, ' ');
};
