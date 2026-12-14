import { Typography } from 'antd';
import { formatNumber } from '../../../utils/formatters';

const { Text } = Typography;

/** Signed variance, one line per unit (`totals` from varianceByUnit); nothing counted reads +0.00. */
const VarianceByUnit = ({ totals }) => {
  const lines = totals?.length ? totals : [{ uom: '', qty: 0 }];
  return lines.map(({ uom, qty }) => (
    <div key={uom}>
      <Text strong style={{ color: qty < 0 ? 'var(--error-color)' : qty > 0 ? 'var(--success-color)' : undefined }}>
        {qty >= 0 ? '+' : ''}{formatNumber(qty, 2)} <Text type="secondary">{uom}</Text>
      </Text>
    </div>
  ));
};

export default VarianceByUnit;
