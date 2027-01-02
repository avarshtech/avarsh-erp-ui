import { useCallback, useEffect, useState } from 'react';
import { App, Button, Card, Col, Descriptions, Drawer, Row, Skeleton, Space } from 'antd';
import { EditOutlined, ReloadOutlined } from '@ant-design/icons';
import { Link, useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import StatusTag from '../../../components/StatusTag';
import EmptyState from '../../../components/EmptyState';
import WoDocCard from './WoDocCard';
import FindingsTable from './FindingsTable';
import GenerateModal from './GenerateModal';
import RevisionDrawer from './RevisionDrawer';
import HistoryDrawer from './HistoryDrawer';
import CadWastageModal from './CadWastageModal';
import { getWoDocWorkspace, validateWoDoc } from '../../../services/po/production/workOrderDocService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { formatCount } from '../../../utils/formatters';
import { hasPermission } from '../../../utils/permissions';
import { PRODUCTION_PO_STATUS_CONFIG } from '../../../utils/statusConfig';
import { getStatusLabel } from '../../../utils/productionConstants';
import {
  CAD_WASTAGE_BASIS_OPTIONS, WO_DOCS_LIST_PATH, WO_DOC_TYPE, WO_DOC_TYPE_LABEL, WO_QUANTITY_BASIS_OPTIONS,
} from '../../../utils/workOrderDocConstants';

const DOC_TYPES = [WO_DOC_TYPE.WOP, WO_DOC_TYPE.TC];
const labelOf = (options, v) => options.find((o) => o.value === v)?.label || v || 'Not set';

/** S2: a Work Order's Work Order Print and Trims Card, side by side, with the live data they are made from. */
const WoDocWorkspace = () => {
  const { workOrderId } = useParams();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [ws, setWs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [readiness, setReadiness] = useState(null);
  const [checking, setChecking] = useState(false);
  const [generating, setGenerating] = useState(null);
  const [revisionId, setRevisionId] = useState(null);
  const [history, setHistory] = useState(null);
  const [cadOpen, setCadOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setWs(await getWoDocWorkspace(workOrderId));
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not open the work order documents');
    } finally {
      setLoading(false);
    }
  }, [workOrderId, message]);

  useEffect(() => { load(); }, [load]);

  const cardFor = (type) => ws?.documents?.find((d) => d.docType === type);
  const findingsFor = (type) => (type === WO_DOC_TYPE.WOP ? ws?.wopReadiness : ws?.tcReadiness) || [];

  const recheck = useCallback(async () => {
    setChecking(true);
    try {
      const findings = await validateWoDoc(workOrderId, readiness);
      setWs((w) => (readiness === WO_DOC_TYPE.WOP ? { ...w, wopReadiness: findings } : { ...w, tcReadiness: findings }));
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not run the readiness check');
    } finally {
      setChecking(false);
    }
  }, [workOrderId, readiness, message]);

  if (loading && !ws) return <Card><Skeleton active paragraph={{ rows: 8 }} /></Card>;
  if (!ws) return <EmptyState title="Work Order not found" description="It may be in another branch" />;

  const h = ws.live?.header || {};
  const canSetCad = hasPermission('work-order', 'update');

  return (
    <div className="animate-fade-in-up">
      <PageHeader title={`Documents: ${ws.workOrderNo}`} onBack={() => navigate(WO_DOCS_LIST_PATH)}>
        <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>Refresh</Button>
      </PageHeader>

      <Card style={{ marginBottom: 16 }}>
        <Descriptions size="small" column={{ xs: 1, md: 2, xl: 4 }} items={[
          { key: 'wo', label: 'Work Order',
            children: (
              <>
                <Link to={`/purchase-orders/work-order/edit/${ws.workOrderId}`}>{ws.workOrderNo}</Link>
                <StatusTag status={ws.workOrderStatus} config={PRODUCTION_PO_STATUS_CONFIG} getLabel={getStatusLabel} size="small" style={{ marginLeft: 8 }} />
              </>
            ) },
          { key: 'order', label: 'Order', children: ws.orderNo },
          { key: 'buyer', label: 'Buyer', children: ws.buyer },
          { key: 'style', label: 'Style', children: ws.styleNo },
          { key: 'oq', label: 'Buyer order qty', children: formatCount(h.buyerOrderQty) },
          { key: 'pq', label: 'Production qty', children: formatCount(h.productionQty) },
          { key: 'cq', label: 'Cutting qty', children: formatCount(h.cuttingQty) },
          { key: 'sc', label: 'Sizes / colours', children: [h.sizeRange, (h.colours || []).join(', ')].filter(Boolean).join(' · ') },
          { key: 'basis', label: 'Quantities worked on', children: labelOf(WO_QUANTITY_BASIS_OPTIONS, ws.quantityBasis) },
          { key: 'cad', label: 'CAD wastage',
            children: (
              <Space size={6}>
                <span>{labelOf(CAD_WASTAGE_BASIS_OPTIONS, ws.cadWastageBasis)}{ws.cadWastagePct ? ` (${ws.cadWastagePct}%)` : ''}</span>
                {canSetCad && <Button size="small" type="link" icon={<EditOutlined />} onClick={() => setCadOpen(true)}>Set</Button>}
              </Space>
            ) },
        ]} />
      </Card>

      <Row gutter={[16, 16]}>
        {DOC_TYPES.map((type) => {
          const card = cardFor(type);
          return (
            <Col xs={24} xl={12} key={type}>
              <WoDocCard
                label={WO_DOC_TYPE_LABEL[type]}
                card={card}
                findings={findingsFor(type)}
                canSeeDrafts={ws.canSeeDrafts}
                onReadiness={() => setReadiness(type)}
                onGenerate={() => setGenerating(type)}
                onOpen={setRevisionId}
                onHistory={(tab) => setHistory({ doc: card, tab })}
              />
            </Col>
          );
        })}
      </Row>

      <Drawer open={Boolean(readiness)} onClose={() => setReadiness(null)} size="70%" destroyOnHidden
        title={`Readiness: ${WO_DOC_TYPE_LABEL[readiness] || ''}`}
        extra={<Button icon={<ReloadOutlined />} loading={checking} onClick={recheck}>Check again</Button>}>
        <FindingsTable findings={readiness ? findingsFor(readiness) : []} />
      </Drawer>

      {generating && (
        <GenerateModal open workOrderId={ws.workOrderId} docType={generating} card={cardFor(generating)}
          findings={findingsFor(generating)}
          defaults={{ cellLayout: ws.cellLayout, physicalSampleBox: ws.physicalSampleBox }}
          onClose={() => setGenerating(null)}
          onDone={(rev) => { setGenerating(null); load(); setRevisionId(rev?.summary?.id); }} />
      )}

      <RevisionDrawer revisionId={revisionId} defaultUnit={(h.productionUnits || []).join(', ')}
        onClose={() => setRevisionId(null)} onChanged={load} />

      {history && (
        <HistoryDrawer document={history.doc} initialTab={history.tab} onClose={() => setHistory(null)}
          onOpenRevision={(id) => { setHistory(null); setRevisionId(id); }} />
      )}

      {cadOpen && (
        <CadWastageModal workOrderId={ws.workOrderId} basis={ws.cadWastageBasis} pct={ws.cadWastagePct}
          onClose={() => setCadOpen(false)} onSaved={() => { setCadOpen(false); load(); }} />
      )}
    </div>
  );
};

export default WoDocWorkspace;
