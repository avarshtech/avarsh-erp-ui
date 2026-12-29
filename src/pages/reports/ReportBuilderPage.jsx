import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Card, Row, Col, Button, Space, Skeleton, Steps, Collapse, Badge, Tag, App } from 'antd';
import { PlayCircleOutlined, SaveOutlined, SettingOutlined, TableOutlined } from '@ant-design/icons';
import PageHeader from '../../components/PageHeader';
import ReportsBreadcrumb from './components/ReportsBreadcrumb';
import ReportFieldSelector from './components/ReportFieldSelector';
import ReportFilterBar from './components/ReportFilterBar';
import ReportResultsTable from './components/ReportResultsTable';
import ReportExportBar from './components/ReportExportBar';
import SaveReportDrawer from './components/SaveReportDrawer';
import { sourceHasCurrency } from './reportCurrency';
import {
  getReportDefinition,
  executeReport,
  exportReport,
  getSavedReports,
} from '../../services/core/reportService';
import { getModuleColor } from '../../utils/reportConstants';
import { reportFiltersOf, toServerFilters } from './reportFilters';
import { exportCutOf, exportWarning, rowsKey } from './reportExport';
import { toastUnlessHandled } from '../../utils/apiError';
import { reportFailureText } from './reportErrors';

const ReportBuilderPage = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { message } = App.useApp();

  const [definition, setDefinition] = useState(null);
  // Designer reports keep their filters on their fields; raw definitions in definition.filters
  const reportFilters = useMemo(() => reportFiltersOf(definition), [definition]);
  const [loading, setLoading] = useState(true);
  const [executing, setExecuting] = useState(false);
  // The last Generate's rows and total: an export of the same rows past the API's cap says so.
  const lastRun = useRef(null);
  const [exporting, setExporting] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [configCollapsed, setConfigCollapsed] = useState(false);

  // Config state
  const [selectedFields, setSelectedFields] = useState([]);
  const [filterValues, setFilterValues] = useState({});
  const [sortConfig, setSortConfig] = useState(null);

  // Results state
  const [results, setResults] = useState({ columns: [], data: [] });
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });

  // Load definition + optionally restore saved config
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const def = await getReportDefinition(id);
        if (cancelled) return;
        setDefinition(def);

        // Pre-select default fields
        const defaults = (def.fields || [])
          .filter((f) => f.isDefault)
          .map((f) => f.fieldCode);
        setSelectedFields(defaults);

        // Restore saved config if ?saved= param
        const savedId = searchParams.get('saved');
        if (savedId) {
          const allSaved = await getSavedReports();
          const saved = allSaved?.find((s) => String(s.id) === savedId);
          if (saved && !cancelled) {
            if (saved.selectedFields?.length) setSelectedFields(saved.selectedFields);
            if (saved.appliedFilters) setFilterValues(saved.appliedFilters);
            if (saved.sortConfig) setSortConfig(saved.sortConfig);
          }
        }
      } catch (err) {
        toastUnlessHandled(message, err, 'Failed to load report definition');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFilterChange = useCallback((code, value) => {
    setFilterValues((prev) => ({ ...prev, [code]: value }));
  }, []);

  const handleClearFilters = useCallback(() => {
    setFilterValues({});
  }, []);

  const handleGenerate = useCallback(async (page = 1, pageSize = 20, sorter = sortConfig) => {
    setExecuting(true);
    try {
      const rows = { selectedFieldCodes: selectedFields, filters: toServerFilters(filterValues, reportFilters) };
      const res = await executeReport({
        reportDefId: Number(id),
        ...rows,
        sortColumn: sorter?.field || null,
        sortDirection: sorter?.direction || null,
        page: page - 1,
        size: pageSize,
      }, { silent: true });
      setResults({ columns: res.columns || [], data: res.rows || [] });
      setPagination({ current: page, pageSize, total: res.totalRows || 0 });
      lastRun.current = { key: rowsKey(rows), total: res.totalRows || 0 };
      setConfigCollapsed(true);
    } catch (err) {
      // Silent: a failed run came back with the database's own text, generated SQL included.
      message.error(reportFailureText(err));
    } finally {
      setExecuting(false);
    }
  }, [id, selectedFields, filterValues, reportFilters, sortConfig, message]);

  const handleTableChange = useCallback((pag, _filters, sorter) => {
    const newSort = sorter?.field
      ? { field: sorter.field, direction: sorter.order === 'ascend' ? 'asc' : 'desc' }
      : null;
    setSortConfig(newSort);
    handleGenerate(pag.current, pag.pageSize, newSort);
  }, [handleGenerate]);

  const handleExport = useCallback(async (format) => {
    setExporting(true);
    try {
      const rows = { selectedFieldCodes: selectedFields, filters: toServerFilters(filterValues, reportFilters) };
      const { blob, headers } = await exportReport({
        reportDefId: Number(id),
        ...rows,
        sortColumn: sortConfig?.field || null,
        sortDirection: sortConfig?.direction || null,
        format,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const ext = format === 'EXCEL' ? 'xlsx' : format.toLowerCase();
      a.download = `${definition?.displayName || 'report'}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      // A file that stopped at the API's row cap: its X-Export-* headers say so, or, from an API
      // without them, the last Generate's total tells.
      const warning = exportWarning(exportCutOf(headers), lastRun.current, rowsKey(rows));
      if (warning) message.warning(warning);
      else message.success(`${format} export downloaded`);
    } catch {
      // Error shown by axiosInstance
    } finally {
      setExporting(false);
    }
  }, [id, selectedFields, filterValues, reportFilters, sortConfig, definition?.displayName, message]);

  // Steps indicator
  const currentStep = useMemo(() => {
    if (results.data.length > 0 || results.columns.length > 0) return 2;
    if (executing) return 1;
    return 0;
  }, [results, executing]);

  const hasResults = results.data.length > 0 || results.columns.length > 0;

  // Breadcrumb
  const breadcrumbItems = useMemo(() => {
    const items = [];
    // moduleName, not module: the API's field name. See ModuleReportCard.
    if (definition?.moduleName) {
      items.push(definition.moduleName.replace(/_/g, ' '));
    }
    items.push(definition?.displayName || 'Report');
    return items;
  }, [definition]);

  // Skeleton loading
  if (loading) {
    return (
      <div>
        <PageHeader title="Report" backPath="/reports/list" />
        <Skeleton active paragraph={{ rows: 1 }} style={{ marginBottom: 16, maxWidth: 400 }} />
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col xs={24} md={8}>
            <Card size="small" title="Select Columns">
              <Skeleton active paragraph={{ rows: 6 }} />
            </Card>
          </Col>
          <Col xs={24} md={16}>
            <Card size="small" title="Filters">
              <Skeleton active paragraph={{ rows: 4 }} />
            </Card>
          </Col>
        </Row>
        <Card size="small">
          <Skeleton.Button active style={{ width: 150 }} />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={definition?.displayName || 'Report'}
        subtitle={definition?.description}
        backPath="/reports/list"
        status={definition?.moduleName
          ? <Tag color={getModuleColor(definition.moduleName)} style={{ fontSize: 13 }}>{definition.moduleName.replace(/_/g, ' ')}</Tag>
          : undefined
        }
      />

      {/* Breadcrumb */}
      <ReportsBreadcrumb items={breadcrumbItems} />

      {/* Steps indicator */}
      <Steps
        size="small"
        current={currentStep}
        style={{ marginBottom: 16 }}
        items={[
          { title: 'Configure', icon: <SettingOutlined /> },
          { title: 'Generate', icon: <PlayCircleOutlined /> },
          { title: 'Results', icon: <TableOutlined /> },
        ]}
      />

      {/* Collapsible config section */}
      <Collapse
        activeKey={configCollapsed ? [] : ['config']}
        onChange={(keys) => setConfigCollapsed(!keys.includes('config'))}
        style={{ marginBottom: 16 }}
        items={[
          {
            key: 'config',
            label: (
              <Space>
                <SettingOutlined />
                <span>Report Configuration</span>
                <Tag color="blue" style={{ fontSize: 14, padding: '2px 10px', marginLeft: 4, fontWeight: 500 }}>
                  {selectedFields.length} columns
                </Tag>
              </Space>
            ),
            children: (
              <Row gutter={16}>
                <Col xs={24} md={8}>
                  <ReportFieldSelector
                    fields={definition?.fields || []}
                    selectedFields={selectedFields}
                    onChange={setSelectedFields}
                  />
                </Col>
                <Col xs={24} md={16}>
                  <ReportFilterBar
                    filters={reportFilters}
                    values={filterValues}
                    onChange={handleFilterChange}
                    onClear={handleClearFilters}
                    reportDefId={id}
                  />
                </Col>
              </Row>
            ),
          },
        ]}
      />

      {/* Action bar */}
      <Card size="small" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <Space>
            <Button
              type="primary"
              icon={<PlayCircleOutlined />}
              onClick={() => handleGenerate()}
              loading={executing}
              disabled={!selectedFields.length}
            >
              Generate Report
            </Button>
            {hasResults && (
              <ReportExportBar onExport={handleExport} loading={exporting} />
            )}
            {hasResults && (
              <Tag color="var(--primary-color)" style={{ fontSize: 13, padding: '2px 10px' }}>
                {pagination.total.toLocaleString('en-IN')} records
              </Tag>
            )}
          </Space>
          <Button icon={<SaveOutlined />} onClick={() => setDrawerOpen(true)}>
            Save Report
          </Button>
        </div>
      </Card>

      {/* Results */}
      <ReportResultsTable
        columns={results.columns}
        data={results.data}
        loading={executing}
        pagination={pagination}
        onTableChange={handleTableChange}
        sourceHasCurrency={sourceHasCurrency(definition)}
      />

      <SaveReportDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        reportDefId={Number(id)}
        selectedFields={selectedFields}
        appliedFilters={filterValues}
        sortConfig={sortConfig}
      />
    </div>
  );
};

export default ReportBuilderPage;
