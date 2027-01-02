import { useEffect, useState } from 'react';
import { Select } from 'antd';
import { variantsOf } from './variantLookup';

/**
 * The variant of an opening-stock row. Stock is held per variant, and a lot posted without one
 * is never counted for a BOM line that names a variant, so the issue screens offered 0 of stock
 * that was on the shelf (U223).
 */
const VariantPicker = ({ itemId, value, onChange, disabled, size = 'small' }) => {
  const [loaded, setLoaded] = useState({ itemId: null, variants: [] });

  useEffect(() => {
    if (itemId == null) return undefined;
    let cancelled = false;
    variantsOf(itemId).then((variants) => { if (!cancelled) setLoaded({ itemId, variants }); });
    return () => { cancelled = true; };
  }, [itemId]);

  const variants = loaded.itemId === itemId ? loaded.variants : [];
  const options = variants
    .filter((v) => v.isActive !== false || v.id === value)
    .map((v) => ({ value: v.id, label: [v.variantCode, v.variantName].filter(Boolean).join(' - ') || `Variant ${v.id}` }));

  return (
    <Select
      size={size}
      value={value ?? undefined}
      disabled={disabled || itemId == null}
      placeholder={itemId == null ? 'Pick an item first' : 'Select variant'}
      options={options}
      onChange={(id) => onChange?.(id ?? null)}
      allowClear
      style={{ width: '100%' }}
    />
  );
};

export default VariantPicker;
