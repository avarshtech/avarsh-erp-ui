import { Tag, Typography } from 'antd';

const { Text } = Typography;

/**
 * The documents that use an item or item type, module by module, each named by the number its own
 * list shows (Costing ID, the BOM's Order No, PO No, GRN No, …) so it can be found there and dealt with.
 * `details` comes from GET /items/{id}/usage or /item-types/{id}/usage.
 */
export default function UsageDetails({ details }) {
  if (!details?.length) return null;
  return (
    <ul style={{ margin: '8px 0', paddingLeft: 18 }} data-testid="usage-details">
      {details.map((d) => (
        <li key={d.module} style={{ marginBottom: 6 }}>
          <Text strong>{d.module}</Text> <Text type="secondary">({d.kind})</Text>:{' '}
          {d.refs.map((ref) => (
            <Tag key={ref} style={{ fontFamily: 'monospace', marginBottom: 4 }}>{ref}</Tag>
          ))}
          {d.more && <Text type="secondary">and more</Text>}
        </li>
      ))}
    </ul>
  );
}
