import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { App, Button, Card, Row, Col, Table, Progress, Alert, Space, Tag, Spin } from 'antd';
import { ScissorOutlined, PercentageOutlined, RedoOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import StatCard from '../../../components/StatCard';
import EmptyState from '../../../components/EmptyState';
import CuttingOutputCards from './CuttingOutputCards';
import { statusLabel, CUTTING_STATUS_COLORS } from '../../../utils/cuttingConstants';
import useCuttingMasters from '../../../hooks/useCuttingMasters';
import useModuleSelection from '../../../hooks/useModuleSelection';
import { getDashboard, getReconciliation, getCutPos } from '../../../services/production/cuttingService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { fabricUtilizationTile, hasFloorUtilization } from './fabricUtilizationTile';

/** The relaxation queue's columns: static, so they are not rebuilt on every render. */
const RELAXATION_COLUMNS = [
  { title: 'Relaxation #', dataIndex: 'relaxationNo', width: 160, render: (v) => <code>{v}</code> },
  { title: 'Cut PO', dataIndex: 'cuttingPoNo', width: 150 },
  { title: 'Fabric', dataIndex: 'fabricType', width: 130 },
  { title: 'Min Hours', dataIndex: 'minRelaxHours', width: 90, align: 'center' },
  { title: 'Ready At', dataIndex: 'readyAt', width: 140, render: (v) => (v ? dayjs(v).format('DD-MMM HH:mm') : '—') },
  {
    title: 'Remaining', dataIndex: 'remainingHours', width: 110, align: 'center',
    render: (v) => (v <= 0 ? <Tag color="green">Ready</Tag> : <Tag color="blue">{v} h</Tag>),
  },
];

/** ENH-04 — cutting room overview: KPIs, 30-day and style-wise output, order progress, relaxation queue, alerts. */
const CuttingDashboard = ({ onNavigateTab }) => {
  const { message } = App.useApp();
  const [data, setData] = useState(null);
  const { threshold } = useCuttingMasters();
  const reCutAlertPct = threshold('RECUT_ALERT_PCT', 2);
  const [cutPos, setCutPos] = useState([]);
  const { defaultCutPoId } = useModuleSelection('cutting');

  useEffect(() => {
    Promise.all([getDashboard(), getCutPos()])
      .then(([dash, pos]) => { setData(dash); setCutPos(pos); })
      .catch((e) => toastUnlessHandled(message, e, 'Failed to load cutting dashboard'));
  }, [message]);

  /*
   * The dashboard sends the floor's utilization over its approved Cut POs (U272). An API without it has only one
   * figure per Cut PO (its reconciliation): the tile then shows the Cut PO the cutting room is working on (the one
   * the other tabs open on) and says which, rather than reading as the whole floor's figure.
   */
  const floorWide = hasFloorUtilization(data);
  const utilPo = useMemo(
    () => (floorWide ? null : cutPos.find((p) => p.id === defaultCutPoId(cutPos)) || null),
    [floorWide, cutPos, defaultCutPoId],
  );
  const utilPoId = utilPo?.id ?? null;
  const [utilization, setUtilization] = useState({ poId: null, pct: null });
  useEffect(() => {
    if (!utilPoId) return undefined;
    let alive = true;
    getReconciliation(utilPoId)
      .then((recon) => { if (alive) setUtilization({ poId: utilPoId, pct: recon?.utilizationPct ?? null }); })
      // The interceptor has told the user; the tile shows a dash
      .catch(() => { if (alive) setUtilization({ poId: utilPoId, pct: null }); });
    return () => { alive = false; };
  }, [utilPoId]);
  const utilizationPct = utilization.poId === utilPoId ? utilization.pct : null;

  if (!data) return <div style={{ textAlign: 'center', padding: 80 }}><Spin /></div>;

  const utilTile = fabricUtilizationTile(data, { cutPoNo: utilPo?.cutPoNo, pct: utilizationPct });

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}><StatCard title="Today's Output (pcs)" value={data.todayOutput} color="var(--primary-color)" icon={<ScissorOutlined />} /></Col>
        <Col xs={12} md={6}><StatCard title={utilTile.title} value={utilTile.value} color="var(--success-color)" icon={<PercentageOutlined />} /></Col>
        <Col xs={12} md={6}><StatCard title="Re-Cut Rate" value={`${data.reCutPct}%`} color={data.reCutPct > reCutAlertPct ? 'var(--error-color)' : 'var(--warning-color)'} icon={<RedoOutlined />} /></Col>
        <Col xs={12} md={6}><StatCard title="TMB First-Pass Rate" value={`${data.tmbPassPct}%`} color="var(--success-color)" icon={<SafetyCertificateOutlined />} /></Col>
      </Row>

      <CuttingOutputCards data={data} />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={14}>
          <Card title="Cutting Progress by Cut PO" size="small" styles={{ body: { paddingTop: 12 } }}>
            {data.progress.map((p) => (
              <div key={p.cutPoNo} style={{ marginBottom: 14 }}>
                <Space style={{ justifyContent: 'space-between', width: '100%', marginBottom: 2 }}>
                  <span><strong>{p.cutPoNo}</strong> · {p.styleNo} · {p.color}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{p.cut} / {p.orderQty} pcs</span>
                </Space>
                <Progress percent={p.pct} size="small" status={p.pct >= 100 ? 'success' : 'active'} />
              </div>
            ))}
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="Bundle Status" size="small" styles={{ body: { paddingTop: 12 } }}>
            {Object.keys(data.bundleStatus).length === 0
              ? <EmptyState title="No bundles yet" description="Bundles appear after cutting + TMB" />
              : Object.entries(data.bundleStatus).map(([status, count]) => (
                <Space key={status} style={{ justifyContent: 'space-between', width: '100%', marginBottom: 10 }}>
                  <Tag color={CUTTING_STATUS_COLORS[status]}>{statusLabel(status)}</Tag>
                  <div style={{ flex: 1, margin: '0 12px', minWidth: 120 }}>
                    <div style={{
                      height: 8, borderRadius: 4, background: 'var(--bg-secondary)', overflow: 'hidden',
                    }}>
                      <div style={{
                        height: '100%', borderRadius: 4, background: 'var(--primary-color)',
                        width: `${Math.round((count / Math.max(1, Object.values(data.bundleStatus).reduce((s, v) => s + v, 0))) * 100)}%`,
                      }} />
                    </div>
                  </div>
                  <strong>{count}</strong>
                </Space>
              ))}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title="Fabric in Relaxation" size="small"
            extra={<Button type="link" size="small" style={{ padding: 0 }} onClick={() => onNavigateTab?.('fabric-in')}>Fabric In →</Button>}>
            <Table
              rowKey="id" size="small" pagination={false}
              dataSource={data.pendingRelaxations}
              columns={RELAXATION_COLUMNS}
              locale={{ emptyText: <EmptyState title="Nothing relaxing right now" description="All received fabric is ready for laying" /> }}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="Alerts" size="small">
            {data.alerts.length === 0
              ? <EmptyState title="No alerts" description="Cutting room is running clean" />
              : data.alerts.map((a, i) => (
                <Alert key={i} type={a.type} showIcon title={a.text} style={{ marginBottom: 8 }} />
              ))}
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default CuttingDashboard;
