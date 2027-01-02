/**
 * A Dropdown or Multi-Select attribute's options (finding U295, UI audit). The API keeps them since erp-purchase
 * #54: trimmed, without blanks or repeats (case ignored), in the order given, at most 200 of up to 100 characters
 * each. An API without them sends no `options` field on its attribute configs; the screens then work as before.
 */
export const MAX_ATTRIBUTE_OPTIONS = 200;
export const MAX_ATTRIBUTE_OPTION_LENGTH = 100;

/** Whether a data type's values are picked from options: 'select' (Dropdown) and 'multiselect' (Multi-Select). */
export const takesOptions = (dataType) => ['select', 'multiselect'].includes(String(dataType ?? '').trim().toLowerCase());

/** True when the attribute list was read from an API that keeps options: its records carry an `options` field. */
export const apiKeepsOptions = (attributes) =>
  Array.isArray(attributes) && attributes.some((a) => a != null && typeof a === 'object' && 'options' in a);

/** The options as the API keeps them: trimmed, blanks dropped, each kept once (case ignored), in the order given. */
export const normaliseOptions = (options) => {
  const seen = new Set();
  const kept = [];
  (Array.isArray(options) ? options : []).forEach((option) => {
    const value = String(option ?? '').trim();
    const key = value.toLowerCase();
    if (!value || seen.has(key)) return;
    seen.add(key);
    kept.push(value);
  });
  return kept;
};

/** What the API would refuse in these options, worded as it words it; null when it takes them. */
export const optionsProblem = (options) => {
  const kept = normaliseOptions(options);
  if (kept.some((option) => option.length > MAX_ATTRIBUTE_OPTION_LENGTH)) {
    return `An attribute option is at most ${MAX_ATTRIBUTE_OPTION_LENGTH} characters.`;
  }
  if (kept.length > MAX_ATTRIBUTE_OPTIONS) return `An attribute has at most ${MAX_ATTRIBUTE_OPTIONS} options.`;
  return null;
};

/**
 * An attribute save's body: a Dropdown or Multi-Select sends its options when the API keeps them; any other type,
 * or any type on an API without options, sends none, as before.
 */
export const attributePayload = (values, keepsOptions) => {
  const { options, ...rest } = values || {};
  return keepsOptions && takesOptions(rest.dataType) ? { ...rest, options: normaliseOptions(options) } : rest;
};

/** Each attribute's options by id, for the item form's pickers. */
export const optionsByAttributeId = (attributes) => new Map(
  (Array.isArray(attributes) ? attributes : []).map((a) => [a?.id, normaliseOptions(a?.options)]),
);

/**
 * A Multi-Select value as the variant keeps it: one string, the options picked joined with ", " in the options'
 * order, so the same picks always read the same (two variants are told apart by their values).
 */
export const joinMultiValue = (values, options = []) => {
  const order = normaliseOptions(options);
  const rank = (value) => (order.includes(value) ? order.indexOf(value) : order.length);
  return normaliseOptions(values)
    .map((value, i) => ({ value, i }))
    .sort((a, b) => rank(a.value) - rank(b.value) || a.i - b.i)
    .map(({ value }) => value)
    .join(', ');
};

/**
 * A stored Multi-Select value back to the options it holds. An option that itself holds a comma is kept whole; text
 * that is no option (typed before the attribute had options) is split at its commas.
 */
export const splitMultiValue = (value, options = []) => {
  if (Array.isArray(value)) return normaliseOptions(value);
  const known = normaliseOptions(options).sort((a, b) => b.length - a.length);
  const parts = [];
  let rest = String(value ?? '').trim();
  while (rest) {
    const hit = known.find((option) => rest === option || rest.startsWith(`${option},`));
    const comma = rest.indexOf(',');
    const end = hit ? hit.length : comma === -1 ? rest.length : comma;
    parts.push(rest.slice(0, end));
    rest = rest.slice(end).replace(/^,/, '').trim();
  }
  return normaliseOptions(parts);
};
