/**
 * The generic BOM template's rules (BOM CR 2026-12-20), as the API applies them (BomTemplate.java).
 *
 * Every new BOM opens with the template's Fabric and Trims components. Each is marked Available
 * (true) or Not available (false); a component with no mark is "not chosen". An Available
 * component is pending until a line added for it (line.templateComponent) has an item. Lines
 * added with "+ Add Line" belong to no component and never count.
 */

export const SECTIONS = [
  { key: 'FABRIC', title: 'Fabric' },
  { key: 'TRIMS', title: 'Trims' },
];

/** The lines added for one component. */
export const linesOf = (lines, code) => (lines || []).filter((l) => l.templateComponent === code);

/** Whether a component has at least one line with an item chosen. */
const hasItem = (lines, code) => linesOf(lines, code).some((l) => l.itemId);

/** The components marked Available that have no item yet, in template order. */
export const pendingComponents = (components, selections, lines) => (selections
  ? (components || []).filter((c) => selections[c.code] === true && !hasItem(lines, c.code))
  : []);

/** The components with no Available / Not available mark yet. */
export const unchosenComponents = (components, selections) => (selections
  ? (components || []).filter((c) => selections[c.code] !== true && selections[c.code] !== false)
  : []);

/**
 * The item category a component's lines start in: the first category named like its section
 * ("Fabric" for FABRIC, "Trims" for TRIMS), as the BOM accepts only those two.
 */
export const sectionCategory = (metaData, section) => {
  const word = section === 'FABRIC' ? 'fabric' : 'trim';
  return (metaData || []).find((c) => (c.name || '').toLowerCase().includes(word)) || null;
};

/** A line nobody has touched yet: no category, no item, no component and never saved. */
export const isBlankLine = (line) => !line.id && !line.categoryId && !line.itemId && !line.templateComponent;

/** "Main Label, Care Label and 3 more" style list of names, for messages. */
export const shortNames = (components, shown = 5) => {
  const names = components.map((c) => c.name);
  return names.length > shown ? `${names.slice(0, shown).join(', ')} and ${names.length - shown} more` : names.join(', ');
};
