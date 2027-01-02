import { App, Button, Col, InputNumber, Row, Typography } from 'antd';
import { numericInputProps, signedNumericInputProps } from '../../../../utils/inputHelpers';
import { useSheet } from '../CostingSheetContext';
import { profitToMeetTarget } from '../model/costCalculator';

const { Text } = Typography;

function Field({ label, children }) {
  return (
    <Col span={8}>
      <div style={{ marginBottom: 4 }}><Text type="secondary" style={{ fontSize: 12 }}>{label}</Text></div>
      {children}
    </Col>
  );
}

/**
 * Agent commission, profit and target price. The profit % is the one typed, and may be negative:
 * a costing at a loss still saves. The target is in USD, a reference the final price (USD) is
 * compared with; "Set profit to meet target" fills the profit % from it only when asked.
 */
export default function CommercialInputs() {
  const { message } = App.useApp();
  const { sheet, dispatch, totals } = useSheet();
  const { commercial } = sheet;
  const set = (patch) => dispatch({ type: 'SET_COMMERCIAL', patch });
  const hasTarget = Number(commercial.targetPrice) > 0;

  const meetTarget = () => {
    const pct = profitToMeetTarget(totals, commercial.targetPrice);
    if (pct == null) {
      message.warning('Add the costs and the exchange rate first: the profit that meets the target cannot be worked out yet.');
    } else if (pct < -100 || pct > 100) {
      message.warning(`Meeting the target needs ${pct}% profit, outside the -100% to 100% a profit can be.`);
    } else {
      set({ profitPct: pct });
    }
  };

  return (
    <Row gutter={8} align="bottom" data-genie-anchor="commercials">
      <Field label="Agent Commission %">
        <InputNumber name="agentCommissionPct" value={commercial.agentCommissionPct} min={0} max={100} step={0.5}
          style={{ width: '100%' }} suffix="%" onChange={(v) => set({ agentCommissionPct: v })} {...numericInputProps} />
      </Field>
      <Field label="Profit %">
        <InputNumber name="profitPct" value={totals.profitPct} min={-100} max={100} step={0.5}
          status={totals.profitPct < 0 ? 'warning' : undefined}
          style={{ width: '100%' }} suffix="%" onChange={(v) => set({ profitPct: v })} {...signedNumericInputProps} />
      </Field>
      <Field label="Target ($)">
        <InputNumber name="targetPrice" value={commercial.targetPrice} min={0} step={0.01} placeholder="Optional"
          style={{ width: '100%' }} prefix="$" onChange={(v) => set({ targetPrice: v })} {...numericInputProps} />
      </Field>
      {hasTarget && (
        <Col span={24} style={{ textAlign: 'right' }}>
          <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={meetTarget} data-testid="profit-to-target">
            Set profit to meet target
          </Button>
        </Col>
      )}
    </Row>
  );
}
