import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Card, Table, Space, Tooltip } from 'antd';
import dayjs from 'dayjs';
import { ActionButton } from '../../../components/buttons';
import EmptyState from '../../../components/EmptyState';
import { getTablePagination } from '../../../utils/paginationConfig';
import { formatNumber } from '../../../utils/formatters';
import useServerList from '../../../hooks/useServerList';
import { pageReceipts, getCutPos } from '../../../services/production/cuttingService';
import CuttingStatusTag from './CuttingStatusTag';
import FabricReceiptDrawer from './FabricReceiptDrawer';
import { CUTTING, can } from '../shared/productionRights';
import { toastUnlessHandled } from '../../../utils/apiError';

const NO_FILTERS = {};

/** FR-01 — confirm which issued rolls physically arrived at the cutting floor. Paged on the server. */
const FabricReceiptList = () => {
  const { message } = App.useApp();
  const list = useServerList(pageReceipts, NO_FILTERS, 'Failed to load fabric receipts');
  const [cutPos, setCutPos] = useState([]);
  const [drawer, setDrawer] = useState({ open: false, mode: 'create', record: null });
  const canAdd = can(CUTTING, 'add');
  const canUpdate = can(CUTTING, 'update');

  const loadCutPos = useCallback(() => {
    getCutPos().then(setCutPos).catch((e) => toastUnlessHandled(message, e, 'Failed to load Cut POs'));
  }, [message]);

  useEffect(() => { loadCutPos(); }, [loadCutPos]);

  const columns = useMemo(() => [
    { title: 'Receipt #', dataIndex: 'receiptNo', width: 170, render: (v) => <code>{v}</code> },
    { title: 'Date', dataIndex: 'receiptDate', width: 110, render: (v) => dayjs(v).format('DD-MMM-YYYY') },
    { title: 'Cut PO', dataIndex: 'cuttingPoNo', width: 150, render: (v) => <code>{v}</code> },
    // receipts saved before a receipt named its BOM fabric carry only a fabric type
    { title: 'Fabric', key: 'fabric', width: 200, ellipsis: true, render: (_, r) => r.fabricName || r.fabricType || '—' },
    { title: 'Fabric Issue #', dataIndex: 'materialIssueNo', width: 150, render: (v) => (v ? <code>{v}</code> : '—') },
    {
      title: 'Rolls (received / issued)', key: 'rolls', width: 170, align: 'center',
      render: (_, r) => `${r.receivedRollCount} / ${r.rolls.length}`,
    },
    {
      title: 'Received Weight', key: 'wt', width: 140, align: 'right',
      render: (_, r) => `${formatNumber(r.receivedQty, 3)} ${r.rolls[0]?.uom || ''}`,
    },
    { title: 'Status', dataIndex: 'status', width: 160, render: (v) => <CuttingStatusTag status={v} /> },
    {
      title: 'Actions', key: 'actions', width: 110, fixed: 'right', align: 'center',
      render: (_, r) => (
        <Space size={4}>
          <ActionButton action="view" size="small" onClick={() => setDrawer({ open: true, mode: 'view', record: r })} />
          {canUpdate && (
            <Tooltip title="Correct which rolls arrived">
              <ActionButton action="edit" size="small" onClick={() => setDrawer({ open: true, mode: 'edit', record: r })} />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ], [canUpdate]);

  return (
    <Card>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}>
        <span style={{ color: 'var(--text-secondary)' }}>Rolls issued from stores must be confirmed here before relaxation can start.</span>
        {canAdd && <ActionButton action="create" text="New Fabric Receipt" onClick={() => setDrawer({ open: true, mode: 'create', record: null })} />}
      </Space>
      <Table
        rowKey="id"
        size="small"
        columns={columns}
        dataSource={list.rows}
        loading={list.loading}
        onChange={list.onTableChange}
        scroll={{ x: 1110 }}
        pagination={getTablePagination({ ...list.pagination, total: list.total }, 'receipts')}
        locale={{ emptyText: <EmptyState title="No fabric receipts" description="Confirm rolls received from stores to begin" /> }}
      />
      <FabricReceiptDrawer
        open={drawer.open}
        mode={drawer.mode}
        record={drawer.record}
        cutPos={cutPos}
        onClose={() => setDrawer({ open: false, mode: 'create', record: null })}
        onSaved={() => { setDrawer({ open: false, mode: 'create', record: null }); list.load(); loadCutPos(); }}
      />
    </Card>
  );
};

export default FabricReceiptList;
