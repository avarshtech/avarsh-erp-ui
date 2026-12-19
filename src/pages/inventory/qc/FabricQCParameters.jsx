import { memo, useCallback, useMemo } from 'react';
import { Card, InputNumber, Rate, Space, Tag, Tooltip, Typography, Table, Empty } from 'antd';
import {
  FABRIC_QC_PARAMETERS,
  FABRIC_QC_TOLERANCE_PCT,
  QC_PARAM_DIRECTION,
} from '../../../utils/inventoryConstants';
import { judgeParameter } from '../../../utils/qcValidation';
import { numericInputProps, numericKeyDown, numericParser } from '../../../utils/inputHelpers';

const { Text } = Typography;

// Shrinkage, the MAX parameters, is signed: a negative reading is growth, so its reading takes a minus sign
const signedInputProps = {
  onKeyDown: (e) => numericKeyDown(e, { allowNegative: true }),
  parser: (v) => numericParser(v, { allowNegative: true }),
};

/**
 * Normalised QC parameter row shape (A7):
 *   { key, label, unit, standard?, actual, result?, direction? }
 *
 * Two parameter flavours handled by this table:
 *   1. Numeric (gsm, width, shrinkageLength, shrinkageWidth, tensileStrength) — standard + actual, and a
 *      Pass/Fail judged by the parameter's direction (judgeParameter):
 *        gsm                  RANGE — within ±FABRIC_QC_TOLERANCE_PCT % of the standard
 *        width, tensile       MIN   — at least the standard
 *        shrinkage (L / W)    MAX   — its size at most the standard; signed, a negative reading is growth
 *   2. Rating 1–5 (shadeMatch, colorFastnessWash, colorFastnessRub, pillingResistance) —
 *      actual only, rendered as stars, no Pass/Fail.
 *
 * The API judges and stores the result of the standard parameters itself, so the chip shown while typing
 * is the one saved. The `type` on FABRIC_QC_PARAMETERS drives the editor widget.
 */

const isNumericParam = (type) => type === 'number';
const isRatingParam = (type) => type === 'rating';

// The rule beside the standard, and what it means on hover
const RULES = {
  [QC_PARAM_DIRECTION.MIN]: { label: '≥', hint: 'Passes at or above the standard' },
  [QC_PARAM_DIRECTION.MAX]: { label: '≤', hint: 'Passes when the shrinkage or growth is at most the standard' },
  [QC_PARAM_DIRECTION.RANGE]: {
    label: `±${FABRIC_QC_TOLERANCE_PCT}%`,
    hint: `Passes within ${FABRIC_QC_TOLERANCE_PCT}% either side of the standard`,
  },
};

// The saved row's direction (the API's), else the definition's
const directionOf = (definition, row) => row?.direction ?? definition?.direction;

const computeResult = (type, direction, standard, actual) => {
  if (!isNumericParam(type)) return null;
  return judgeParameter(direction, standard, actual);
};

/**
 * Convert the canonical parameter-row array (from the mock/API payload) into
 * a lookup keyed by param.key so the render loop can match it against the
 * FABRIC_QC_PARAMETERS definition list.
 */
const buildRowLookup = (rows = []) => {
  const map = new Map();
  rows.forEach((r) => { if (r?.key) map.set(r.key, r); });
  return map;
};

const FabricQCParameters = memo(function FabricQCParameters({
  parameters = [],
  onParameterChange,
  readOnly = false,
}) {
  // Accept legacy nested-object shape OR new row-array — new is the canonical.
  const rowLookup = useMemo(() => buildRowLookup(Array.isArray(parameters) ? parameters : []), [parameters]);

  // Takes the table row, which carries the saved row it was built from, so the columns below do not
  // depend on the rows and are not rebuilt on every keystroke (U252)
  const updateRow = useCallback((tableRow, patch) => {
    if (!onParameterChange) return;
    const { key } = tableRow;
    const existing = tableRow.saved || { key };
    const definition = FABRIC_QC_PARAMETERS.find((p) => p.key === key) || {};
    const next = {
      key,
      label: definition.label,
      unit: definition.unit,
      ...existing,
      ...patch,
    };
    // Recompute result for numeric parameters, by the parameter's direction
    if (isNumericParam(definition.type)) {
      next.direction = directionOf(definition, next);
      next.result = computeResult(definition.type, next.direction, next.standard, next.actual);
    }
    onParameterChange(key, next);
  }, [onParameterChange]);

  const dataSource = useMemo(() => FABRIC_QC_PARAMETERS.map((def) => {
    const row = rowLookup.get(def.key);
    const direction = directionOf(def, row);
    return {
      key: def.key,
      label: def.label,
      unit: def.unit,
      type: def.type,
      direction,
      standard: row?.standard ?? null,
      actual: row?.actual ?? null,
      result: row?.result ?? computeResult(def.type, direction, row?.standard, row?.actual),
      saved: row,
    };
  }), [rowLookup]);

  const columns = useMemo(() => [
    {
      title: 'Parameter',
      dataIndex: 'label',
      key: 'label',
      render: (label, row) => (
        <span>
          <Text style={{ fontSize: 13 }}>{label}</Text>
          <Text type="secondary" style={{ fontSize: 11, marginLeft: 6 }}>({row.unit})</Text>
        </span>
      ),
      width: '30%',
    },
    {
      title: <div style={{ textAlign: 'center' }}>Standard</div>,
      dataIndex: 'standard',
      key: 'standard',
      align: 'center',
      width: '25%',
      render: (val, row) => {
        if (isRatingParam(row.type)) return <Text type="secondary" style={{ fontSize: 12 }}>Grade 1-5</Text>;
        if (!isNumericParam(row.type)) return <Text type="secondary">—</Text>;
        // The rule the reading is judged by, beside the standard: ≥, ≤ or ±5%
        const rule = RULES[row.direction];
        const ruleTag = rule && (
          <Tooltip title={rule.hint}>
            <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }} aria-label={rule.hint}>
              {rule.label}
            </Text>
          </Tooltip>
        );
        if (readOnly) {
          return (
            <Space size={4}>
              {ruleTag}
              <Text>{val ?? '—'}</Text>
            </Space>
          );
        }
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {ruleTag}
            <InputNumber
              size="small"
              style={{ flex: 1, minWidth: 0 }}
              value={val}
              controls={false}
              aria-label={`${row.label} standard`}
              onChange={(v) => updateRow(row, { standard: v })}
              {...numericInputProps}
            />
          </div>
        );
      },
    },
    {
      title: <div style={{ textAlign: 'center' }}>Actual</div>,
      dataIndex: 'actual',
      key: 'actual',
      align: 'center',
      width: '25%',
      render: (val, row) => {
        if (isRatingParam(row.type)) {
          return (
            <Rate
              value={typeof val === 'number' ? val : 0}
              disabled={readOnly}
              onChange={(v) => updateRow(row, { actual: v })}
              style={{ fontSize: 16, color: 'var(--warning-color)' }}
              className="qc-rate-themed"
            />
          );
        }
        if (readOnly) return <Text>{val ?? '—'}</Text>;
        return (
          <InputNumber
            size="small"
            style={{ width: '100%' }}
            value={val}
            controls={false}
            aria-label={`${row.label} actual`}
            onChange={(v) => updateRow(row, { actual: v })}
            {...(row.direction === QC_PARAM_DIRECTION.MAX ? signedInputProps : numericInputProps)}
          />
        );
      },
    },
    {
      title: <div style={{ textAlign: 'center' }}>Result</div>,
      dataIndex: 'result',
      key: 'result',
      align: 'center',
      width: '20%',
      render: (val) => {
        if (!val) return <Text type="secondary">—</Text>;
        return <Tag color={val === 'Pass' ? 'green' : 'red'}>{val}</Tag>;
      },
    },
  ], [readOnly, updateRow]);

  return (
    <Card title="QC Parameters" size="small">
      <Table
        rowKey="key"
        size="small"
        columns={columns}
        dataSource={dataSource}
        pagination={false}
        locale={{ emptyText: <Empty description="No parameters defined." /> }}
      />
    </Card>
  );
});

export default FabricQCParameters;
