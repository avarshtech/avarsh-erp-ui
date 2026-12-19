import { Alert, Flex, Tag, Typography } from 'antd';
import { attributeKey } from './itemGuess';

const { Text } = Typography;
const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
// A stored key with no attribute behind it (an older variant): "fabricWidth" → "Fabric Width".
const keyLabel = (k) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());

/**
 * The item already saved for the chosen classifiers, with each of its variants in full — name,
 * code and attribute values — so the user sees, before saving, that the material becomes one more
 * variant of that item and not a new item. When the name being typed is already one of them, the
 * existing variant is used rather than a copy created. `classifier` is "Sub-category › Item type".
 */
export default function ExistingVariants({ item, attributes, variantName, classifier }) {
  const labels = Object.fromEntries((attributes || []).map((a) => [attributeKey(a.attributeName), a.attributeName]));
  const variants = (item.variants || []).filter((v) => v.isActive !== false);
  const same = variants.find((v) => norm(v.variantName) === norm(variantName));
  const names = classifier || [item.subCategoryName, item.itemTypeName].filter(Boolean).join(' › ');

  return (
    <Alert
      type="warning" showIcon style={{ marginBottom: 16 }}
      title={`Adds a variant to ${item.itemCode}${names ? ` (${names})` : ''} — not a new item`}
      description={(
        <Flex vertical gap={6}>
          <Text>Every material of this sub-category and item type is a variant of this one item. To make a separate item, pick another sub-category or item type.</Text>
          {same && <Text strong>“{same.variantName}” is already one of its variants ({same.variantCode}) — it will be used as it is.</Text>}
          {variants.length === 0 ? <Text type="secondary">It has no active variants yet.</Text> : (
            <>
              <Text type="secondary" style={{ fontSize: 12 }}>Its {variants.length} variant{variants.length === 1 ? '' : 's'}:</Text>
              <Flex vertical gap={6} style={{ maxHeight: 200, overflowY: 'auto' }} role="list" aria-label={`Variants of ${item.itemCode}`}>
                {variants.map((v) => (
                  <div key={v.id} role="listitem">
                    <Text strong>{v.variantName}</Text> <Text type="secondary" style={{ fontSize: 12 }}>{v.variantCode}</Text>
                    <div>
                      {Object.entries(v.attributes || {}).filter(([, value]) => value !== '' && value != null).map(([k, value]) => (
                        <Tag key={k} style={{ marginTop: 2 }}>{labels[k] || keyLabel(k)}: {String(value)}</Tag>
                      ))}
                    </div>
                  </div>
                ))}
              </Flex>
            </>
          )}
        </Flex>
      )}
    />
  );
}
