import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Button, Card, Drawer, Empty, Input, Skeleton, Space, Table, Tag, Typography,
} from 'antd';
import { EyeOutlined, ReloadOutlined, AuditOutlined } from '@ant-design/icons';
import { getPendingApprovals, getApprovalHistory } from '../../services/core/approvalFlowService';
import {
  ENTITY_TYPES, ENTITY_TYPE_COLORS, entityActionUrl,
} from '../../utils/approvalFlowConstants';
import { formatDate } from '../../utils/formatters';
import { rememberListQuery } from '../../utils/listMemory';
import ApprovalActionBar from '../../components/approval/ApprovalActionBar';
import ApprovalHistoryTimeline from '../../components/approval/ApprovalHistoryTimeline';

const { Title, Text } = Typography;

const entityLabel = (value) =>
  ENTITY_TYPES.find((t) => t.value === value)?.label || value;

const AGING_WARN_HOURS = 48;

/** Compact "how long has this been waiting" label, e.g. "3h" / "2d 5h". */
const waitingFor = (submittedAt) => {
  if (!submittedAt) return null;
  const hours = Math.max(0, Math.floor((Date.now() - new Date(submittedAt).getTime()) / 3600000));
  const label = hours < 1 ? '<1h' : hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d ${hours % 24}h`;
  return { hours, label };
};

/**
 * Where Open goes. A cost sheet is told it came from here (?from=approvals), so its back arrow and
 * the end of an approval action return to this list rather than the costing list.
 */
const openUrl = (r) => {
  const url = entityActionUrl(r.entityType, r.entityId);
  return r.entityType === 'COST_SHEET' ? `${url}${url.includes('?') ? '&' : '?'}from=approvals` : url;
};

/**
 * "My Approvals" inbox — all pending approval requests across modules
 * that the current user can act on (server-filtered by user/role level match).
 */
const MyApprovals = () => {
  const navigate = useNavigate();
  // The type filter and the search live in the URL (?type=&q=), and the query is remembered, so
  // a document opened from here comes back to the list as it was left.
  const [params, setParams] = useSearchParams();
  const typeFilter = params.get('type') || null;
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [searchInput, setSearchInput] = useState(() => params.get('q') || '');
  const [search, setSearch] = useState(() => (params.get('q') || '').trim().toLowerCase());
  const [selected, setSelected] = useState(null);
  const [selectedHistory, setSelectedHistory] = useState([]);

  // Writes the URL and remembers it at once, from the address bar: the router shows a new URL in a
  // transition, which can still be pending when the user opens a document, so the params React last
  // rendered may be behind.
  const writeParams = useCallback((change) => {
    const next = new URLSearchParams(window.location.search);
    change(next);
    rememberListQuery('/approvals', next.toString());
    setParams(next, { replace: true });
  }, [setParams]);

  // Debounce free-text search (300ms). The URL is written only when the search differs from it:
  // setParams changes with every URL, so writing it each time re-ran this effect every 300ms.
  useEffect(() => {
    const q = searchInput.trim();
    const timer = setTimeout(() => {
      setSearch(q.toLowerCase());
      if (q === (new URLSearchParams(window.location.search).get('q') || '')) return;
      writeParams((next) => { if (q) next.set('q', q); else next.delete('q'); });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, writeParams]);

  const setTypeFilter = useCallback((type) => writeParams((next) => {
    if (type) next.set('type', type); else next.delete('type');
  }), [writeParams]);

  const query = params.toString();
  useEffect(() => { rememberListQuery('/approvals', query); }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRequests(await getPendingApprovals() || []);
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // The record the drawer shows now: a history that lands after the drawer moved on to another
  // record (or closed) belongs to that earlier one and is dropped, never shown under this one.
  const shownRef = useRef(null);

  const openDrawer = useCallback(async (record) => {
    shownRef.current = record;
    setSelected(record);
    // null while it loads, so the drawer shows a placeholder rather than "No approval history"
    setSelectedHistory(null);
    let history = [];
    try {
      history = await getApprovalHistory(record.entityType, record.entityId) || [];
    } catch {
      history = [];
    }
    if (shownRef.current === record) setSelectedHistory(history);
  }, []);

  const closeDrawer = useCallback(() => {
    shownRef.current = null;
    setSelected(null);
    setSelectedHistory([]);
  }, []);

  const dataSource = useMemo(
    () => requests.filter((r) =>
      (!typeFilter || r.entityType === typeFilter) &&
      (!search
        || r.entityReference?.toLowerCase().includes(search)
        || r.buyerName?.toLowerCase().includes(search)
        || r.styleNo?.toLowerCase().includes(search)
        || r.approvalFlowName?.toLowerCase().includes(search)
        || r.submittedByName?.toLowerCase().includes(search))),
    [requests, typeFilter, search],
  );

  const presentTypes = useMemo(() => {
    const counts = new Map();
    requests.forEach((r) => counts.set(r.entityType, (counts.get(r.entityType) || 0) + 1));
    return [...counts.entries()].map(([type, count]) => ({ type, count }));
  }, [requests]);

  const columns = useMemo(() => [
    {
      title: 'Reference',
      dataIndex: 'entityReference',
      key: 'entityReference',
      render: (text) => <Text strong style={{ fontFamily: 'monospace' }}>{text || '—'}</Text>,
    },
    {
      title: 'Buyer',
      dataIndex: 'buyerName',
      key: 'buyerName',
      ellipsis: true,
      render: (name) => name || '—',
    },
    {
      title: 'Style No',
      dataIndex: 'styleNo',
      key: 'styleNo',
      render: (styleNo) => (styleNo ? <Text style={{ fontFamily: 'monospace' }}>{styleNo}</Text> : '—'),
    },
    {
      title: 'Type',
      dataIndex: 'entityType',
      key: 'entityType',
      render: (type) => <Tag color={ENTITY_TYPE_COLORS[type] || 'default'}>{entityLabel(type)}</Tag>,
    },
    {
      title: 'Submitted By',
      dataIndex: 'submittedByName',
      key: 'submittedByName',
      render: (name) => name || '—',
    },
    {
      title: 'Submitted At',
      dataIndex: 'submittedAt',
      key: 'submittedAt',
      sorter: (a, b) => new Date(a.submittedAt) - new Date(b.submittedAt),
      render: (ts) => formatDate(ts, 'DD-MMM-YYYY HH:mm'),
    },
    {
      title: 'Waiting',
      key: 'waiting',
      width: 100,
      sorter: (a, b) => new Date(a.submittedAt) - new Date(b.submittedAt),
      render: (_, r) => {
        const aging = waitingFor(r.submittedAt);
        if (!aging) return '—';
        return (
          <Tag color={aging.hours >= AGING_WARN_HOURS ? 'warning' : 'default'}>
            {aging.label}
          </Tag>
        );
      },
    },
    {
      title: 'Waiting At',
      key: 'level',
      render: (_, r) => (
        <Tag color="processing">
          Level {r.currentLevel}/{r.totalLevels}{r.currentLevelName ? ` — ${r.currentLevelName}` : ''}
        </Tag>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      fixed: 'right',
      render: (_, r) => (
        <Space>
          <Button size="small" type="primary" icon={<AuditOutlined />} onClick={() => openDrawer(r)}>
            Review
          </Button>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => navigate(openUrl(r))}
          >
            Open
          </Button>
        </Space>
      ),
    },
  ], [navigate, openDrawer]);

  return (
    <div style={{ padding: '0 4px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <Title level={4} style={{ margin: 0 }}>My Approvals</Title>
        <Space>
          <Input.Search
            allowClear
            placeholder="Search reference, buyer, style, submitter"
            style={{ width: 260 }}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Button icon={<ReloadOutlined />} onClick={load}>Refresh</Button>
        </Space>
      </div>
      {presentTypes.length > 1 && (
        <Space wrap size={4} style={{ marginBottom: 12 }}>
          <Tag.CheckableTag checked={!typeFilter} onChange={() => setTypeFilter(null)}>
            All ({requests.length})
          </Tag.CheckableTag>
          {presentTypes.map(({ type, count }) => (
            <Tag.CheckableTag
              key={type}
              checked={typeFilter === type}
              onChange={(checked) => setTypeFilter(checked ? type : null)}
            >
              {entityLabel(type)} ({count})
            </Tag.CheckableTag>
          ))}
        </Space>
      )}

      <Card styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          size="middle"
          loading={loading}
          columns={columns}
          dataSource={dataSource}
          scroll={{ x: 1150 }}
          pagination={{ defaultPageSize: 10, showSizeChanger: true, pageSizeOptions: [10, 20, 50] }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No approvals waiting on you"
              />
            ),
          }}
        />
      </Card>

      <Drawer
        title={selected ? `${entityLabel(selected.entityType)} · ${selected.entityReference || ''}` : ''}
        open={!!selected}
        onClose={closeDrawer}
        size={480}
      >
        {selected && (
          <Space orientation="vertical" size={20} style={{ width: '100%' }}>
            <ApprovalActionBar
              entityType={selected.entityType}
              entityId={selected.entityId}
              docLabel={entityLabel(selected.entityType)}
              docNumber={selected.entityReference}
              onActionComplete={() => { closeDrawer(); load(); }}
            />
            <div>
              <Text strong>History</Text>
              {selectedHistory === null
                ? <Skeleton active title={false} paragraph={{ rows: 3 }} style={{ marginTop: 8 }} />
                : <ApprovalHistoryTimeline requests={selectedHistory} />}
            </div>
          </Space>
        )}
      </Drawer>
    </div>
  );
};

export default MyApprovals;
