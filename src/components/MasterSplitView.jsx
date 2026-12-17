import { useMemo, useState } from 'react';
import { App, Row, Col, Card, Button, Table, Typography, Input, Drawer } from 'antd';
import { PlusOutlined, SearchOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import { useTheme } from '../context/ThemeContext';
import useResponsive from '../hooks/useResponsive';
import { useMasterAssistant } from '../pages/master/genie/masterGenieContext';

const { Title } = Typography;

const MasterSplitView = ({
  title,
  subtitle,
  data,
  columns,
  loading,
  onAdd,
  addLabel = 'Add',
  selectedId,
  isEditing,
  renderForm,
  onSelectRow,
  onCloseForm,
  rowKey = "id",
  searchPlaceholder = "Search...",
  onSearch,
  searchFilter,
  assistant,
  orderBy,
  isDirty = false,
}) => {
  const { modal } = App.useApp();
  const [searchText, setSearchText] = useState('');
  // Opt-in: a master that passes its unsaved-changes flag gets a confirm before a row click or Add replaces
  // the open form, which used to drop the edits without a word (U299). Laya's own open/close is not asked.
  const confirmDiscard = (proceed) => {
    if (!isDirty) { proceed(); return; }
    modal.confirm({
      title: 'Unsaved Changes',
      icon: <ExclamationCircleOutlined />,
      content: 'You have unsaved changes in the open form that will be lost. Do you want to continue?',
      okText: 'Discard',
      okType: 'danger',
      cancelText: 'Stay',
      onOk: proceed,
    });
  };
  const search = (text) => { setSearchText(text); onSearch?.(text); };
  // Opt-in filtering here: a master that passes `searchFilter(record, query)` (query is the
  // search text in lower case) hands over all its rows, and the search box's text is applied
  // to whatever rows it has now. A master that filtered in its own state reset to every row
  // after a save or delete while the box still showed the search (U300). `onSearch` still
  // tells a master that filters itself (or on the server) about each change.
  // Opt-in stable order for masters whose API returns rows without an ORDER BY: PostgreSQL
  // writes an updated row elsewhere, so an edit would otherwise move it in the list.
  // orderBy names an immutable numeric key (normally the id); masters that have a defined
  // order of their own (sort order, name, slab ladder) leave it unset.
  const rows = useMemo(() => {
    if (!Array.isArray(data)) return data;
    let out = data;
    if (searchFilter && searchText) {
      const query = searchText.toLowerCase();
      out = out.filter((record) => searchFilter(record, query));
    }
    if (!orderBy) return out;
    return [...out].sort((a, b) => (a?.[orderBy] ?? 0) - (b?.[orderBy] ?? 0));
  }, [data, searchFilter, searchText, orderBy]);
  // Laya AI on the Master Data page: `assistant` = { form, markDirty, fillable?, refresh? }.
  useMasterAssistant(assistant ? {
    rows, columns, searchText, search,
    openNew: onAdd, openRecord: (record) => onSelectRow(record), close: onCloseForm,
    isOpen: !!isEditing, recordId: selectedId ?? null,
    form: assistant.form, markDirty: assistant.markDirty, fillable: assistant.fillable !== false, refresh: assistant.refresh,
  } : null);
  const { isDarkMode } = useTheme();
  const { isMobile, isMobileOrTablet } = useResponsive();
  const borderColor = isDarkMode ? '#334155' : '#f0f0f0';
  const selectedBg = isDarkMode ? '#312e81' : '#e6f7ff';
  const textMutedColor = isDarkMode ? '#94a3b8' : '#8c8c8c';
  const searchIconColor = isDarkMode ? '#64748b' : '#bfbfbf';

  const listContent = (
    <Card
      title={
        <div>
          <div style={{ fontSize: isMobile ? 14 : 16, fontWeight: 600 }}>{title}</div>
          {subtitle && <div style={{ fontSize: 12, color: '#888', fontWeight: 400 }}>{subtitle}</div>}
        </div>
      }
      style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
      styles={{ body: { flex: 1, overflow: 'hidden', padding: 0, display: 'flex', flexDirection: 'column' } }}
    >
      <div style={{
        padding: isMobile ? '8px 12px' : '12px 16px',
        borderBottom: `1px solid ${borderColor}`,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: isMobile ? 8 : 12,
        flexWrap: 'wrap',
      }}>
        <Input
          name="masterSearch"
          data-laya="search"
          placeholder={searchPlaceholder}
          prefix={<SearchOutlined style={{ color: searchIconColor }} />}
          value={searchText}
          onChange={(e) => search(e.target.value)}
          allowClear
          style={{ flex: '1 1 180px', maxWidth: 280, minWidth: 0 }}
        />
        {onAdd && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => confirmDiscard(onAdd)} style={{ flexShrink: 0 }} data-laya="add">
            {addLabel}
          </Button>
        )}
      </div>
      <div style={{ flex: 1, overflow: 'auto' }} data-laya="list">
        <Table
          className="master-split-table"
          dataSource={rows}
          columns={columns}
          rowKey={rowKey}
          loading={loading}
          pagination={false}
          size="middle"
          scroll={{ x: 'max-content' }}
          onRow={(record) => ({
            onClick: () => confirmDiscard(() => onSelectRow(record)),
            // A row opens from the keyboard too: Tab to it, then Enter or Space
            tabIndex: 0,
            onKeyDown: (e) => {
              if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
              e.preventDefault();
              confirmDiscard(() => onSelectRow(record));
            },
            style: {
              cursor: 'pointer',
              backgroundColor: record[rowKey] === selectedId ? selectedBg : 'transparent'
            }
          })}
        />
      </div>
      <div style={{ padding: '8px 16px', borderTop: `1px solid ${borderColor}`, textAlign: 'right', color: textMutedColor }}>
         Total: {rows.length}
      </div>
    </Card>
  );

  // On mobile/tablet: form opens in a Drawer instead of a side panel
  if (isMobileOrTablet) {
    return (
      <div style={{ height: '100%', overflow: 'hidden' }}>
        {listContent}
        <Drawer
          open={isEditing}
          onClose={onCloseForm}
          placement="right"
          size={isMobile ? '100%' : '80%'}
          title={title}
          styles={{
            body: { padding: 0 },
          }}
          destroyOnHidden
        >
          {isEditing && renderForm()}
        </Drawer>
        <style>{`
          .master-split-table .ant-table-thead > tr > th {
            border-radius: 0 !important;
          }
        `}</style>
      </div>
    );
  }

  // Desktop: original side-by-side layout
  return (
    <div style={{ height: '100%', overflow: 'hidden' }}>
      <Row gutter={16} style={{ height: '100%' }}>
        {/* Left Side: List */}
        <Col span={isEditing ? 8 : 24} style={{ height: '100%', transition: 'all 0.3s ease' }}>
          {listContent}
        </Col>

        {/* Right Side: Form */}
        {isEditing && (
          <Col span={16} style={{ height: '100%', animation: 'fadeIn 0.3s' }}>
            <Card
              style={{ height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
              // A form taller than the panel used to be clipped, not scrolled: its
              // buttons were simply below the cut with no way to reach them, so a
              // record could be opened and then neither saved nor closed. Any master
              // with enough fields hits this; the statutory figures one always does.
              styles={{ body: { flex: 1, minHeight: 0, overflow: 'auto', padding: 0 } }}
            >
              {renderForm()}
            </Card>
          </Col>
        )}
      </Row>
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateX(20px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .master-split-table .ant-table-thead > tr > th {
          border-radius: 0 !important;
        }
      `}</style>
    </div>
  );
};

export default MasterSplitView;
