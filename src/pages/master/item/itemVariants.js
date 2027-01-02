/**
 * Item Master variant tabs. A saved variant is only marked inactive (the API keeps it); an unsaved one is
 * dropped, which moves every later variant down one place.
 */

/**
 * The variants after removing the one at `index`, and the tab to show next: the first active variant of
 * that new list. Picking it from the old list pointed past the end once an unsaved variant was dropped,
 * so the panel edited nothing and typing made a phantom variant (U298). `activeIndex` is -1 when none is left.
 */
export const removeVariant = (variants, index) => {
  const target = variants[index];
  if (!target) return { variants, activeIndex: variants.findIndex((v) => v.isActive !== false) };
  const next = target.id
    ? variants.map((v, i) => (i === index ? { ...v, isActive: false } : v))
    : variants.filter((_, i) => i !== index);
  return { variants: next, activeIndex: next.findIndex((v) => v.isActive !== false) };
};
