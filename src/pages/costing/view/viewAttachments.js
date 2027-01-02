import { ATTACHMENT_CATEGORIES } from '../../../utils/costingConstants';

/** The kinds of file a cost sheet holds, in the order the view lists them. */
const KINDS = [
  { categories: ['IMAGE', 'PHOTO'], label: 'Garment image' },
  ...ATTACHMENT_CATEGORIES.filter((c) => c.value !== 'OTHER').map((c) => ({ categories: [c.value], label: c.label })),
  { categories: ['AUDIO'], label: 'Voice note' },
];
const OTHER = ATTACHMENT_CATEGORIES.find((c) => c.value === 'OTHER')?.label || 'Other Uploads';

/**
 * A cost sheet's stored files as rows for the read-only view: each with the label of its kind
 * (garment image, tech pack, measurement chart, voice note; anything else is "Other Uploads"),
 * ordered by kind and then as stored.
 */
export function viewAttachmentRows(list) {
  const kindOf = (category) => {
    const at = KINDS.findIndex((k) => k.categories.includes(category));
    return at === -1 ? { order: KINDS.length, label: OTHER } : { order: at, label: KINDS[at].label };
  };
  return (list || [])
    .map((f, i) => ({ ...f, ...kindOf(f.fileCategory), at: i }))
    .sort((a, b) => a.order - b.order || a.at - b.at)
    .map(({ order: _order, at: _at, ...row }) => ({ ...row, key: row.fileId }));
}
