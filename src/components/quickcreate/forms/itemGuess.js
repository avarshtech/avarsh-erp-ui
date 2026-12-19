import { COLOR_HEX_MAP } from '../../../utils/colorConstants';

/** Select value standing for "the new sub-category / item type named in this form". */
export const NEW = '__new__';

/**
 * Reads what the user typed ("180 GSM single jersey black") into a starting point for the new
 * material: the item type it most likely is, and attribute values it already states. Guesses
 * only pre-fill the form — the user sees and confirms every one before anything is saved.
 */
export const tokens = (text) =>
  String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 1);

/** A word without its plural "s", as the server's classifier names compare ("Labels" is "Label"). */
const stem = (word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word);

/** How many words the name has, when the text states every one of them; 0 otherwise. */
const named = (have, name) => {
  const words = tokens(name).map(stem);
  return words.length && words.every((w) => have.has(w)) ? words.length : 0;
};

/** The best-scoring guess; on a tie only what the tied guesses share (their sub-category), else none. */
const clearWinner = (guesses) => {
  if (!guesses.length) return null;
  const top = Math.max(...guesses.map((g) => g.score));
  const best = guesses.filter((g) => g.score === top);
  if (best.length === 1) return best[0];
  return best.every((g) => g.sub === best[0].sub) ? { sub: best[0].sub, type: null, score: top } : null;
};

/**
 * The item type (and so sub-category) the text names outright: every word of the type's name must
 * be in it. A guess that merely shares a word ("test", a date, "muse") would put a new carton on the
 * polybag's item, so when no name is stated in full — or two are, equally — nothing is guessed and
 * the user picks. A sub-category the text names in full limits the guess to its own types, and is
 * guessed alone when none of them is named ("woven label" is not the Printed sub-category's Label).
 */
export function guessClassifiers(category, text) {
  const have = new Set(tokens(text).map(stem));
  const types = [];
  const subs = [];
  (category?.subCategories || []).forEach((sub) => {
    const subWords = named(have, sub.name);
    if (subWords) subs.push({ sub, type: null, score: subWords });
    (sub.itemTypes || []).filter((type) => type.isActive !== false).forEach((type) => {
      const typeWords = named(have, type.name);
      if (typeWords) types.push({ sub, type, score: typeWords * 2 + subWords });
    });
  });
  if (!subs.length) return clearWinner(types);
  const namedSubs = subs.map((s) => s.sub);
  return clearWinner(types.filter((t) => namedSubs.includes(t.sub))) || clearWinner(subs);
}

const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const colourIn = (text) => {
  const lower = ` ${String(text || '').toLowerCase()} `;
  const hit = Object.keys(COLOR_HEX_MAP)
    .filter((name) => lower.includes(` ${name} `))
    .sort((a, b) => b.length - a.length)[0];
  return hit ? titleCase(hit) : undefined;
};

const RULES = [
  { match: /gsm|weight/i, read: (t) => t.match(/(\d{2,4})\s*g(?:sm|pm)?\b/i)?.[1] },
  { match: /colou?r|shade/i, read: colourIn },
  { match: /width|dia/i, read: (t) => t.match(/(\d{2,3})\s*(?:"|''|inch(?:es)?\b|in\b|cm\b)/i)?.[1] },
  { match: /count|yarn/i, read: (t) => t.match(/\b(\d{2,3})\s*s\b/i)?.[1] },
  { match: /composition|content|blend/i, read: (t) => t.match(/(\d{1,3}\s*%\s*[a-z]+(?:\s*\/?\s*\d{1,3}\s*%\s*[a-z]+)*)/i)?.[1] },
];

/** { [attributeId]: value } for the attributes the text states outright. */
export function guessAttributes(attributes, text) {
  const values = {};
  (attributes || []).forEach((attr) => {
    const rule = RULES.find((r) => r.match.test(attr.attributeName || ''));
    const value = rule?.read(text);
    if (value) values[attr.id] = value;
  });
  return values;
}

/**
 * Item Master's attribute key rule (ItemMaster.jsx toCamelCase), which the server checks too:
 * "Fabric Type" → "fabricType", "GSM" → "gsm".
 */
export function attributeKey(name) {
  if (!name) return '';
  if (!name.includes(' ')) return name.toLowerCase();
  return name.split(' ')
    .map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join('');
}
