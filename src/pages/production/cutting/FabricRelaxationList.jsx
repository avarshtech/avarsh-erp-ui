import { useCallback, useMemo, useState } from 'react';
import { App, Card, Table, Space, Tooltip } from 'antd';
import dayjs from 'dayjs';
import { ActionButton } from '../../../components/buttons';
import EmptyState from '../../../components/EmptyState';
import { getTablePagination } from '../../../utils/paginationConfig';
import useServerList from '../../../hooks/useServerList';
import { pageRelaxations, listReceipts, generateRelaxationReport } from '../../../services/production/cuttingService';
import { toastUnlessHandled } from '../../../utils/apiError';
import CuttingStatusTag from './CuttingStatusTag';
import FabricRelaxationDrawer from './FabricRelaxationDrawer';
import { CUTTING, can } from '../shared/productionRights';

const fmtDuration = (mins) => `${Math.floor(mins / 60)}h ${String(Math.round(mins % 60)).padStart(2, '0')}m`;
const NO_FILTERS = {};

/**
 * A page of relaxations, each with its receipt (for the fabric it names) and its duration so far, worked out once
 * at load (live "so far" for in-progress rows). The receipts are read per Cut PO on the page.
 */
const fetchRelaxationPage = async (params) => {
  const page = await pageRelaxations(params);
  const poIds = [...new Set(page.content.map((r) => r.cuttingPoId).filter(Boolean))];
  const receipts = (await Promise.all(poIds.map((id) => listReceipts({ cuttingPoId: id })))).flat();
  const receiptById = new Map(receipts.map((r) => [r.id, r]));
  const at = dayjs();
  return {
    ...page,
    content: page.content.map((r) => ({
      ...r,
      receipt: receiptById.get(r.receiptId) ?? null,
      durationMins: r.startTime ? (r.endTime ? dayjs(r.endTime) : at).diff(dayjs(r.startTime), 'minute') : 0,
    })),
  };
};

/** FR-02 — mandatory rest period per fabric type before laying (Knit 24h / Woven 12h / Denim 48h). Paged on the server. */
const FabricRelaxationList = () => {
  const { message } = App.useApp();
  const list = useServerList(fetchRelaxationPage, NO_FILTERS, 'Failed to load relaxations');
  const { load } = list;
  const [drawer, setDrawer] = useState({ open: false, record: null, readOnly: false });
  const canAdd = can(CUTTING, 'add');
  const canUpdate = can(CUTTING, 'update');

  const handleReport = useCallback(async (record) => {
    try {
      await generateRelaxationReport(record.id);
      message.success(`Relaxation report generated for ${record.relaxationNo}`);
      load();
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to generate the relaxation report');
    }
  }, [message, load]);

  const columns = useMemo(() => [
    { title: 'Relaxation #', dataIndex: 'relaxationNo', width: 170, render: (v) => <code>{v}</code> },
    { title: 'Fabric Receipt', dataIndex: 'receiptNo', width: 170, render: (v, r) => v || r.receipt?.receiptNo || '—' },
    { title: 'Fabric', key: 'fabric', width: 180, ellipsis: true, render: (_, r) => r.receipt?.fabricName || r.receipt?.fabricType || '—' },
    { title: 'Fabric Type', dataIndex: 'fabricType', width: 130, render: (v) => v || '—' },
    { title: 'Start', dataIndex: 'startTime', width: 140, render: (v) => (v ? dayjs(v).format('DD-MMM HH:mm') : '—') },
    { title: 'End', dataIndex: 'endTime', width: 140, render: (v) => (v ? dayjs(v).format('DD-MMM HH:mm') : '—') },
    {
      title: 'Duration', dataIndex: 'durationMins', width: 120, align: 'center',
      render: (v, r) => <strong>{fmtDuration(v)}{r.endTime ? '' : ' …'}</strong>,
    },
    { title: 'Shrink % (post)', dataIndex: 'shrinkagePostPct', width: 120, align: 'center', render: (v) => (v ?? '—') },
    { title: 'Status', dataIndex: 'status', width: 150, render: (v) => <CuttingStatusTag status={v} /> },
    {
      title: 'Actions', key: 'actions', width: 160, fixed: 'right', align: 'center',
      render: (_, r) => (
        <Space size={4}>
          <ActionButton action="view" size="small"
            onClick={() => setDrawer({ open: true, record: r, readOnly: true })} />
          {/* editable until its report is generated: that is what the lay audit is signed against */}
          {canUpdate && ['IN_PROGRESS', 'COMPLETED'].includes(r.status) && (
            <ActionButton action="edit" size="small"
              onClick={() => setDrawer({ open: true, record: r, readOnly: false })} />
          )}
          {canAdd && r.status === 'COMPLETED' && (
            <Tooltip title="Generate Relaxation Report">
              <ActionButton action="print" size="small" onClick={() => handleReport(r)} />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ], [handleReport, canAdd, canUpdate]);

  return (
    <Card>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}>
        <span style={{ color: 'var(--text-secondary)' }}>Rolls cannot be selected for laying until relaxation is completed and its report generated.</span>
        {canAdd && (
          <ActionButton action="create" text="Start Relaxation"
            onClick={() => setDrawer({ open: true, record: null, readOnly: false })} />
        )}
      </Space>
      <Table
        rowKey="id"
        size="small"
        columns={columns}
        dataSource={list.rows}
        loading={list.loading}
        onChange={list.onTableChange}
        scroll={{ x: 1360 }}
        pagination={getTablePagination({ ...list.pagination, total: list.total }, 'relaxations')}
        locale={{ emptyText: <EmptyState title="No relaxation records" description="Start relaxation once fabric is received" /> }}
      />
      <FabricRelaxationDrawer
        open={drawer.open}
        record={drawer.record}
        readOnly={drawer.readOnly}
        onClose={() => setDrawer({ open: false, record: null, readOnly: false })}
        onSaved={() => { setDrawer({ open: false, record: null, readOnly: false }); load(); }}
      />
    </Card>
  );
};

export default FabricRelaxationList;
