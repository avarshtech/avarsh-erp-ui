import { useEffect, useState } from 'react';
import { App, Modal, Tabs, Descriptions, Tag, Space, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import StatusTag from '../../../components/StatusTag';
import StatusSteps from '../../../components/StatusSteps';
import { ActionButton } from '../../../components/buttons';
import SizeColorMatrix from '../SizeColorMatrix';
import MaterialStockPanel from './MaterialStockPanel';
import ProductionEngineHistory from './ProductionEngineHistory';
import ProductionStatusBar from './ProductionStatusBar';
import ApprovalActionBar from '../../../components/approval/ApprovalActionBar';
import PpSampleGate from './PpSampleGate';
import ReferBackNotice from './ReferBackNotice';
import { PRODUCTION_PO_STATUS_CONFIG, PRODUCTION_PO_STATUS_FLOW } from '../../../utils/statusConfig';
import {
  getStatusLabel, PO_TYPE, PO_TYPE_META, getProcessLabel, PROD_PO_STATUS, EDITABLE_STATUSES,
  computeVariancePercent, getVarianceStatus, isPpApproved, isPrintBlocked, PRINT_BLOCKED_TIP,
} from '../../../utils/productionConstants';
import { hasPermission } from '../../../utils/permissions';
import { getStockByBom, getPpApprovalStatus } from '../../../services/po/production/productionLookupService';
import { getCuttingPo } from '../../../services/po/production/cuttingPoService';
import { getWorkOrder } from '../../../services/po/production/workOrderService';
import { getFinishingPo } from '../../../services/po/production/finishingPoService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { legacyHistoryOf } from './productionHistory';
import { generateProductionPoPdf } from '../../../utils/productionPoPdfGenerator';
import { printWorkOrder } from '../../../utils/workOrderPdfGenerator';
import { useBranch } from '../../../context/BranchContext';
import { downloadStoredFile } from '../../../services/core/fileService';
import { loadMarkerFile } from '../cutting/markerFile';
import { formatAmount, formatCount, formatDate } from '../../../utils/formatters';

const { Text } = Typography;
const KIND = { CUTTING: 'fabric', WORK_ORDER: 'trim', FINISHING: 'packing' };
const ENGINE_ENTITY_TYPE = { CUTTING: 'CUTTING_PO', WORK_ORDER: 'WORK_ORDER', FINISHING: 'FINISHING_PO' };
const STOCK_LABEL = { CUTTING: 'Fabric Stock', WORK_ORDER: 'Trim Stock', FINISHING: 'Packing Stock' };
// List rows carry no approval history; the record read by id does (U152)
const FETCH_FULL = { CUTTING: getCuttingPo, WORK_ORDER: getWorkOrder, FINISHING: getFinishingPo };
const NO_ROWS = [];
const money = (n) => formatAmount(Number(n) || 0, { minDecimals: 2 });

/** Generic read-only PO view modal reused by all three PO lists. */
const ProductionPoView = ({ open, onClose, poType, record, onChanged }) => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  // The stock and PP status as read for one record, shown only with that record: opening another PO never shows
  // the previous one's Shortage or PP state (nor enables its Submit) while its own are read (U184)
  const [stock, setStock] = useState({ of: null, rows: NO_ROWS });
  const [printing, setPrinting] = useState(false);
  const [pp, setPp] = useState({ of: null, status: null });
  const [full, setFull] = useState(null);
  // A Cutting PO's CAD marker as stored in file storage (U150); older POs hold only its name
  const [markerFile, setMarkerFile] = useState(null);
  const { isMultiBranch, branchName } = useBranch();
  // A Cutting PO's own CAD figure per fabric line (U127) comes only with the PO read by id, not with a list row: once
  // that read brings some, the stock is read again with them. A PO with none is read once, as before.
  const ownCads = poType === PO_TYPE.CUTTING && full?.id === record?.id ? full?.fabricCads : undefined;
  const cadsKey = ownCads?.length ? JSON.stringify(ownCads) : null;
  const meta = PO_TYPE_META[poType];

  useEffect(() => {
    if (!open || !record?.orderId) return;
    let active = true;
    // The PO's own reservation is not counted against it, so an approved PO is not shown short (U147)
    // A failed read counts as read, with nothing in it: the interceptor has said why
    // A Cutting PO's rows go too: each colour's fabric line is required for that colour's pieces only (B3)
    getStockByBom(record, KIND[poType], {
      cadPerPc: record.cadConsumptionPerPc, plannedQty: record.totalPlannedQty, branchId: record.branchId,
      excludeType: ENGINE_ENTITY_TYPE[poType], excludePoId: record.id,
      rows: poType === PO_TYPE.CUTTING && Array.isArray(record.items) ? record.items : undefined,
      // and its own CAD figure per fabric line, so the rib and the collar are required at the PO's figures (U127)
      fabricCads: cadsKey ? JSON.parse(cadsKey) : undefined,
    }).then((rows) => active && setStock({ of: record, rows }))
      .catch(() => active && setStock({ of: record, rows: NO_ROWS }));
    getPpApprovalStatus(record.orderId)
      .then((s) => active && setPp({ of: record, status: s }))
      .catch(() => active && setPp({ of: record, status: null }));
    return () => { active = false; };
  }, [open, record, poType, cadsKey]);

  useEffect(() => {
    setMarkerFile(null);
    if (!open || poType !== PO_TYPE.CUTTING || !record?.id) return undefined;
    let active = true;
    loadMarkerFile(record.id).then((f) => active && setMarkerFile(f));
    return () => { active = false; };
  }, [open, record?.id, poType]);

  useEffect(() => {
    if (!open || !record?.id) return undefined;
    let active = true;
    setFull(null);
    FETCH_FULL[poType]?.(record.id)
      .then((r) => active && setFull(r))
      .catch(() => { /* the history falls back to the list row's */ });
    return () => { active = false; };
  }, [open, record?.id, poType]);

  if (!record) return null;

  const stockRows = stock.of === record ? stock.rows : NO_ROWS;
  const stockLoading = Boolean(open && record.orderId) && stock.of !== record;
  const ppStatus = pp.of === record ? pp.status : null;
  const ppApproved = isPpApproved(ppStatus);
  const hasShortage = stockRows.some((r) => r.shortageSurplus < 0);
  // Consumption is settled on the cutting PO; the work order only carries it over
  const showVariance = poType === PO_TYPE.CUTTING && record.bomConsumptionPerPc != null;
  const variance = showVariance ? computeVariancePercent(record.cadConsumptionPerPc, record.bomConsumptionPerPc) : 0;
  const vStatus = showVariance ? getVarianceStatus(variance) : null;
  // A finishing PO is priced at one Rate/Pc for the whole PO, not per size-colour row
  const grandTotal = poType === PO_TYPE.FINISHING
    ? (record.totalPlannedQty || 0) * (record.vendorRate || 0)
    : (record.items || []).reduce((s, i) => s + (i.plannedQty || 0) * (i.ratePerPiece || 0), 0);
  // ...so its matrix shows that rate on every row, not the 0.00 its rate-less items would (U131)
  const matrixItems = poType === PO_TYPE.FINISHING
    ? (record.items || []).map((i) => ({ ...i, ratePerPiece: record.vendorRate || 0 }))
    : record.items || [];
  const canEdit = EDITABLE_STATUSES.includes(record.status) && hasPermission(meta.permission, 'update');
  const printBlocked = isPrintBlocked(record.status);

  const print = async () => {
    if (poType !== PO_TYPE.WORK_ORDER) return generateProductionPoPdf(record, poType);
    setPrinting(true);
    try {
      if (!(await printWorkOrder(record.id))) message.warning('Allow pop-ups for this site to print the work order');
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not prepare the work order print');
    } finally { setPrinting(false); }
  };
  const ppCompliance = ppStatus && !ppApproved; // pending or revoked

  const overview = (
    <>
      <ReferBackNotice record={record} />
      {ppCompliance && <PpSampleGate status={ppStatus} />}
      <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
        <Descriptions.Item label="Order">{record.orderNo}</Descriptions.Item>
        <Descriptions.Item label="Style">{record.styleNo}</Descriptions.Item>
        <Descriptions.Item label="Buyer">{record.buyer}</Descriptions.Item>
        <Descriptions.Item label="BOM">{record.bomNo}</Descriptions.Item>
        {isMultiBranch && <Descriptions.Item label="Branch">{branchName(record.branchId)}</Descriptions.Item>}
        {poType === PO_TYPE.FINISHING ? (
          <>
            <Descriptions.Item label="Work Order">{record.workOrderNo}</Descriptions.Item>
            <Descriptions.Item label="Processing">{record.isOutsourced ? record.vendorName : 'In-house'}</Descriptions.Item>
            <Descriptions.Item label="Rate / Pc">₹ {money(record.vendorRate)}</Descriptions.Item>
            <Descriptions.Item label="Processes" span={2}>
              <Space wrap>{(record.processes || []).map((p) => <Tag key={p.processName} color="blue">{getProcessLabel(p.processName)}</Tag>)}</Space>
            </Descriptions.Item>
          </>
        ) : (
          <>
            {poType === PO_TYPE.WORK_ORDER && <Descriptions.Item label="Cutting PO">{record.cuttingPoNo}</Descriptions.Item>}
            {poType === PO_TYPE.WORK_ORDER && record.garmentProcesses?.length > 0 && (
              <Descriptions.Item label="Garment Processes" span={2}>
                <Space wrap>{record.garmentProcesses.map((p) => <Tag key={p} color="purple">{p}</Tag>)}</Space>
              </Descriptions.Item>
            )}
            <Descriptions.Item label="Processing Unit">{record.processingUnitName}</Descriptions.Item>
            <Descriptions.Item label="Delivery Date">{formatDate(record.plannedDeliveryDate)}</Descriptions.Item>
            {poType === PO_TYPE.CUTTING && record.markerEfficiency != null && (
              <Descriptions.Item label="Marker Efficiency">{record.markerEfficiency}%</Descriptions.Item>
            )}
          </>
        )}
        <Descriptions.Item label="Order Qty">{formatCount(record.totalOrderQty)}</Descriptions.Item>
        <Descriptions.Item label="Planned Qty">{formatCount(record.totalPlannedQty)} ({record.allowancePercent}% allow.)</Descriptions.Item>
        {showVariance && (
          <Descriptions.Item label="Consumption Variance">
            <Tag color={vStatus.tagColor}>{variance >= 0 ? '+' : ''}{variance.toFixed(2)}% · {vStatus.label}</Tag>
          </Descriptions.Item>
        )}
        <Descriptions.Item label="Material Readiness">
          {stockLoading
            ? <Tag>Checking stock…</Tag>
            : <Tag color={hasShortage ? 'red' : 'green'}>{hasShortage ? 'Shortage' : 'Stock OK'}</Tag>}
        </Descriptions.Item>
        <Descriptions.Item label="PO Value">₹ {money(grandTotal)}</Descriptions.Item>
        {(markerFile || record.markerFileUrl) && (
          <Descriptions.Item label="CAD Marker">
            {markerFile ? (
              <Typography.Link
                onClick={() => downloadStoredFile(markerFile).catch((e) => toastUnlessHandled(message, e, 'Could not download the CAD marker'))}
              >
                {markerFile.originalFilename || record.markerFileUrl}
              </Typography.Link>
            ) : record.markerFileUrl}
          </Descriptions.Item>
        )}
        {record.remarks && <Descriptions.Item label="Remarks" span={2}>{record.remarks}</Descriptions.Item>}
      </Descriptions>
    </>
  );

  const tabs = [
    { key: 'overview', label: 'Overview', children: overview },
    { key: 'matrix', label: 'Size-Color Matrix', children: <SizeColorMatrix items={matrixItems} onChange={() => {}} editable={false} /> },
    { key: 'stock', label: STOCK_LABEL[poType], children: <MaterialStockPanel rows={stockRows} materialType={KIND[poType]} loading={stockLoading} /> },
    { key: 'history', label: 'Approval History',
      children: <ProductionEngineHistory entityType={ENGINE_ENTITY_TYPE[poType]} entityId={record.id}
        legacyHistory={legacyHistoryOf(full?.id === record.id ? full : record)} /> },
  ];

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={920}
      footer={
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            {/* a cancelled PO is not sent to anyone, so there is nothing to print */}
            {record.status !== PROD_PO_STATUS.CANCELLED && (
              <ActionButton action="print" text={poType === PO_TYPE.WORK_ORDER ? 'Print Work Order' : 'Print PO'}
                disabled={printBlocked} loading={printing}
                tooltip={printBlocked ? PRINT_BLOCKED_TIP : undefined}
                onClick={print} />
            )}
            {canEdit && (
              <ActionButton action="edit" text="Edit"
                onClick={() => { onClose?.(); navigate(`${meta.basePath}/edit/${record.id}`); }} />
            )}
          </Space>
          <ApprovalActionBar
            entityType={ENGINE_ENTITY_TYPE[poType]}
            entityId={record.id}
            docLabel={meta.label}
            docNumber={record[meta.noField]}
            onActionComplete={() => { onChanged?.(); onClose?.(); }}
            fallback={
              <ProductionStatusBar poType={poType} record={record} ppApproved={ppApproved}
                onChanged={(u) => { onChanged?.(u); onClose?.(); }} />
            } />
        </Space>
      }
      title={
        <Space>
          <Text strong>{record[meta.noField]}</Text>
          <StatusTag status={record.status} config={PRODUCTION_PO_STATUS_CONFIG} getLabel={getStatusLabel} />
          {ppStatus && <PpSampleGate status={ppStatus} compact />}
        </Space>
      }
    >
      {/* A referred-back PO is back at the start of the flow, awaiting rework */}
      <StatusSteps statusFlow={PRODUCTION_PO_STATUS_FLOW}
        currentStatus={record.status === PROD_PO_STATUS.REFERRED_BACK ? PROD_PO_STATUS.DRAFT : record.status}
        statusConfig={PRODUCTION_PO_STATUS_CONFIG} getLabel={getStatusLabel} size="small" style={{ margin: '4px 0 16px' }} />
      <Tabs items={tabs} />
    </Modal>
  );
};

export default ProductionPoView;
