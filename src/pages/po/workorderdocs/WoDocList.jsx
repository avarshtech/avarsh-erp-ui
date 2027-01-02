import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Card, Space, Table, Tag, Tooltip } from 'antd';
import { CheckOutlined, SettingOutlined, WarningOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import SearchFilterBar from '../../../components/SearchFilterBar';
import StatusTag from '../../../components/StatusTag';
import EmptyState from '../../../components/EmptyState';
import PoNoLink from '../components/PoNoLink';
import { ActionButton } from '../../../components/buttons';
import useDebouncedSearch from '../../../hooks/useDebouncedSearch';
import { listWoDocs } from '../../../services/po/production/workOrderDocService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { getTablePagination } from '../../../utils/paginationConfig';
import { formatDate } from '../../../utils/formatters';
import { WO_DOC_STATUS_CONFIG } from '../../../utils/statusConfig';
import {
  WO_DOC_TYPE_OPTIONS, WO_REV_STATUS_OPTIONS, WO_DOCS_SETTINGS_PATH, getWoRevStatusLabel, revLabel, woDocsWorkspacePath,
} from '../../../utils/workOrderDocConstants';

const OUTDATED_OPTIONS = [{ value: 'yes', label: 'Outdated only' }];
const EMPTY_FILTERS = { docType: undefined, status: undefined, outdated: undefined };

/** S1: every Work Order Print and Trims Card, with what is issued, what is in progress and what is outdated. */
const WoDocList = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { searchText, setSearchText, debouncedSearch } = useDebouncedSearch(300);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [paging, setPaging] = useState({ current: 1, pageSize: 25 });
  const [data, setData] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listWoDocs({
        search: debouncedSearch || undefined, docType: filters.docType, status: filters.status,
        outdated: filters.outdated === 'yes' ? true : undefined, page: paging.current - 1, size: paging.pageSize,
      });
      setData({ rows: res?.content || [], total: res?.totalElements || 0 });
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to load work order documents');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, filters, paging, message]);

  useEffect(() => { load(); }, [load]);

  const setFilter = useCallback((key) => (value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPaging((p) => ({ ...p, current: 1 }));
  }, []);

  const open = useCallback((r) => navigate(woDocsWorkspacePath(r.workOrderId)), [navigate]);

  const columns = useMemo(() => [
    { title: 'Work Order', dataIndex: 'workOrderNo', width: 150, fixed: 'left',
      render: (v, r) => <PoNoLink text={v} onOpen={() => open(r)} /> },
    { title: 'Document', dataIndex: 'label', width: 150 },
    { title: 'Order', dataIndex: 'orderNo', width: 130 },
    { title: 'Style', dataIndex: 'styleNo', width: 130 },
    { title: 'Buyer', dataIndex: 'buyer', width: 160, ellipsis: true },
    { title: 'Issued', key: 'current', width: 170,
      render: (_, r) => (r.currentRevisionNo === null || r.currentRevisionNo === undefined ? <Tag>Not issued</Tag> : (
        <Space size={4}>
          <Tag color="cyan">{revLabel(r.currentRevisionNo)}</Tag>
          <span>{formatDate(r.issuedAt)}</span>
          {r.acknowledged && <Tooltip title="Acknowledged by the factory"><CheckOutlined style={{ color: 'var(--color-success, #52c41a)' }} /></Tooltip>}
        </Space>
      )) },
    { title: 'In progress', key: 'working', width: 190, align: 'center',
      render: (_, r) => (r.workingStatus ? (
        <Space size={4}>
          <span>{revLabel(r.workingRevisionNo)}</span>
          <StatusTag status={r.workingStatus} config={WO_DOC_STATUS_CONFIG} getLabel={getWoRevStatusLabel} />
        </Space>
      ) : null) },
    { title: 'Outdated', key: 'outdated', width: 130, align: 'center',
      render: (_, r) => (r.outdated ? (
        <Tooltip title={`${r.openChangeFlags} source change(s) since it was issued`}>
          <Tag color="orange" icon={<WarningOutlined />}>Outdated</Tag>
        </Tooltip>
      ) : null) },
    { title: 'Actions', key: 'actions', width: 90, fixed: 'right',
      render: (_, r) => <ActionButton action="view" tooltip="Open the workspace" onClick={() => open(r)} /> },
  ], [open]);

  return (
    <div className="animate-fade-in-up">
      <PageHeader title="Work Order Prints & Trims Cards">
        <ActionButton action="custom" icon={<SettingOutlined />} text="Settings" onClick={() => navigate(WO_DOCS_SETTINGS_PATH)} />
      </PageHeader>
      <Card>
        <SearchFilterBar
          searchText={searchText}
          onSearchChange={(e) => { setSearchText(e.target.value); setPaging((p) => ({ ...p, current: 1 })); }}
          searchPlaceholder="Search WO / order / buyer / style…"
          style={{ marginBottom: 16 }}
          filters={[
            { type: 'select', key: 'docType', span: { lg: 4 }, props: { placeholder: 'Document', value: filters.docType, onChange: setFilter('docType'), options: WO_DOC_TYPE_OPTIONS } },
            { type: 'select', key: 'status', span: { lg: 4 }, props: { placeholder: 'Status', value: filters.status, onChange: setFilter('status'), options: WO_REV_STATUS_OPTIONS } },
            { type: 'select', key: 'outdated', span: { lg: 4 }, props: { placeholder: 'Outdated', value: filters.outdated, onChange: setFilter('outdated'), options: OUTDATED_OPTIONS } },
          ]}
          onClear={() => { setFilters(EMPTY_FILTERS); setSearchText(''); }}
          onRefresh={load}
        />
        <Table
          rowKey="documentId"
          columns={columns}
          dataSource={data.rows}
          loading={loading}
          scroll={{ x: 1200 }}
          pagination={getTablePagination({ ...paging, total: data.total }, 'documents')}
          onChange={(p) => setPaging({ current: p.current, pageSize: p.pageSize })}
          locale={{ emptyText: <EmptyState title="No documents yet" description="Open an approved Work Order and generate its Work Order Print or Trims Card" /> }}
        />
      </Card>
    </div>
  );
};

export default WoDocList;
