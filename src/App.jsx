import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { ConfigProvider, App as AntdApp, Spin, Skeleton, Card } from 'antd';
import { LoadingOutlined } from '@ant-design/icons';
import { Suspense, useEffect } from 'react';
import { installChunkReload, lazyRoute } from './utils/chunkReload';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { StoreProvider } from './context/StoreContext';
import { BranchProvider } from './context/BranchContext';
import { LiveActivityFeedProvider } from './context/LiveActivityFeedContext';
import MainLayout from './layout/MainLayout';
import ConflictDialog from './components/ConflictDialog';
import GlobalMessageEmitter from './components/GlobalMessageEmitter';
import ScrollToTop from './components/ScrollToTop';
import UpdatePrompt from './components/UpdatePrompt';
import UpdateOverlay from './components/UpdateOverlay';
import NotificationPermissionPrompt from './components/NotificationPermissionPrompt';
import ProtectedRoute from './components/ProtectedRoute';
import PermissionRoute from './components/PermissionRoute';
import ErrorBoundary from './components/ErrorBoundary';
const Login = lazyRoute(() => import('./pages/auth/Login'));
const Dashboard = lazyRoute(() => import('./pages/Dashboard'));
const OrderList = lazyRoute(() => import('./pages/orders/OrderList'));
const OrderForm = lazyRoute(() => import('./pages/orders/OrderForm'));
const BOMList = lazyRoute(() => import('./pages/bom/BOMList'));
const BOMForm = lazyRoute(() => import('./pages/bom/BOMForm'));
const POList = lazyRoute(() => import('./pages/po/POList'));
const POForm = lazyRoute(() => import('./pages/po/POForm'));
// Inventory Module (lazy-loaded)
const InventoryDashboard = lazyRoute(() => import('./pages/inventory/dashboard/InventoryDashboard'));
const GRNList = lazyRoute(() => import('./pages/inventory/grn/GRNList'));
const AllowancePage = lazyRoute(() => import('./pages/inventory/allowance/AllowancePage'));
const FabricGRNForm = lazyRoute(() => import('./pages/inventory/grn/FabricGRNForm'));
const AccessoriesGRNForm = lazyRoute(() => import('./pages/inventory/grn/AccessoriesGRNForm'));
const FabricQCInspection = lazyRoute(() => import('./pages/inventory/qc/FabricQCInspection'));
const TrimsQCInspection = lazyRoute(() => import('./pages/inventory/qc/TrimsQCInspection'));
const QualityControlPage = lazyRoute(() => import('./pages/inventory/qc/QualityControlPage'));
const StockRegisterPage = lazyRoute(() => import('./pages/inventory/stock/StockRegisterPage'));
const OpeningStockDashboard = lazyRoute(() => import('./pages/inventory/opening-stock/OpeningStockDashboard'));
const OpeningStockBatchForm = lazyRoute(() => import('./pages/inventory/opening-stock/OpeningStockBatchForm'));
const MaterialIssuePage = lazyRoute(() => import('./pages/inventory/issue/MaterialIssuePage'));
const FabricIssueForm = lazyRoute(() => import('./pages/inventory/issue/FabricIssueForm'));
const AccessoriesIssueForm = lazyRoute(() => import('./pages/inventory/issue/AccessoriesIssueForm'));
const SampleFabricIssueForm = lazyRoute(() => import('./pages/inventory/issue/SampleFabricIssueForm'));
const SampleTrimsIssueForm = lazyRoute(() => import('./pages/inventory/issue/SampleTrimsIssueForm'));
const StockAdjustmentList = lazyRoute(() => import('./pages/inventory/adjustment/StockAdjustmentList'));
const StockAdjustmentForm = lazyRoute(() => import('./pages/inventory/adjustment/StockAdjustmentForm'));
const ReturnToSupplierPage = lazyRoute(() => import('./pages/inventory/return-to-supplier/ReturnToSupplierPage'));
const StockTransferList = lazyRoute(() => import('./pages/inventory/transfer/StockTransferList'));
const StockTransferForm = lazyRoute(() => import('./pages/inventory/transfer/StockTransferForm'));
const BillPassingList = lazyRoute(() => import('./pages/inventory/bill-passing/BillPassingList'));
const BillPassingForm = lazyRoute(() => import('./pages/inventory/bill-passing/BillPassingForm'));
const JobWorkBillForm = lazyRoute(() => import('./pages/inventory/bill-passing/jobwork/JobWorkBillForm'));
// BOM — process requirements (UI mock phase, lazy-loaded)
const CutPanelList = lazyRoute(() => import('./pages/bom/cutPanel/CutPanelList'));
const CutPanelForm = lazyRoute(() => import('./pages/bom/cutPanel/CutPanelForm'));
const GarmentProcessList = lazyRoute(() => import('./pages/bom/garmentProcess/GarmentProcessList'));
const GarmentProcessForm = lazyRoute(() => import('./pages/bom/garmentProcess/GarmentProcessForm'));
// Production PO screens (now grouped under the Purchase Orders module)
const CuttingPoList = lazyRoute(() => import('./pages/po/cutting/CuttingPoList'));
const CuttingPoForm = lazyRoute(() => import('./pages/po/cutting/CuttingPoForm'));
const WorkOrderList = lazyRoute(() => import('./pages/po/workorder/WorkOrderList'));
const WorkOrderForm = lazyRoute(() => import('./pages/po/workorder/WorkOrderForm'));
// Work Order Print and Trims Card (CR-WOP-001)
const WoDocList = lazyRoute(() => import('./pages/po/workorderdocs/WoDocList'));
const WoDocWorkspace = lazyRoute(() => import('./pages/po/workorderdocs/WoDocWorkspace'));
const WoDocSettingsPage = lazyRoute(() => import('./pages/po/workorderdocs/WoDocSettingsPage'));
const FinishingPoList = lazyRoute(() => import('./pages/po/finishing/FinishingPoList'));
const FinishingPoGenerateWizard = lazyRoute(() => import('./pages/po/finishing/FinishingPoGenerateWizard'));
const FinishingPoForm = lazyRoute(() => import('./pages/po/finishing/FinishingPoForm'));
const CutPanelPoList = lazyRoute(() => import('./pages/po/cutPanelPo/CutPanelPoList'));
const CutPanelPoForm = lazyRoute(() => import('./pages/po/cutPanelPo/CutPanelPoForm'));
const GarmentProcessPoList = lazyRoute(() => import('./pages/po/garmentProcessPo/GarmentProcessPoList'));
const GarmentProcessPoForm = lazyRoute(() => import('./pages/po/garmentProcessPo/GarmentProcessPoForm'));
// Time & Action (CR-TNA-001) — derived, read-only plans; mock source data in Round 1 (lazy-loaded)
const TnaControlTower = lazyRoute(() => import('./pages/tna/control-tower/ControlTower'));
const TnaPlanPage = lazyRoute(() => import('./pages/tna/plan/TnaPlanPage'));
const TnaMyActivities = lazyRoute(() => import('./pages/tna/MyActivities'));
const TnaRevisionsAudit = lazyRoute(() => import('./pages/tna/revisions/RevisionsAudit'));
const TnaExceptionsConsole = lazyRoute(() => import('./pages/tna/exceptions/ExceptionsConsole'));
const TnaMastersPage = lazyRoute(() => import('./pages/tna/masters/TnaMastersPage'));
const TnaAnalytics = lazyRoute(() => import('./pages/tna/analytics/TnaAnalytics'));
const CuttingWorkspace = lazyRoute(() => import('./pages/production/cutting/CuttingWorkspace'));
const MarkerPlanForm = lazyRoute(() => import('./pages/production/cutting/MarkerPlanForm'));
const LayAuditForm = lazyRoute(() => import('./pages/production/cutting/LayAuditForm'));
const TmbCheckForm = lazyRoute(() => import('./pages/production/cutting/TmbCheckForm'));
const PanelCheckForm = lazyRoute(() => import('./pages/production/cutting/PanelCheckForm'));
const SewingWorkspace = lazyRoute(() => import('./pages/production/sewing/SewingWorkspace'));
const SewingPlanForm = lazyRoute(() => import('./pages/production/sewing/SewingPlanForm'));
const MeasurementReportForm = lazyRoute(() => import('./pages/production/sewing/MeasurementReportForm'));
const TopseForm = lazyRoute(() => import('./pages/production/sewing/TopseForm'));
const FinishingWorkspace = lazyRoute(() => import('./pages/production/finishing/FinishingWorkspace'));
const ProductionMastersPage = lazyRoute(() => import('./pages/production/masters/ProductionMastersPage'));
const CheckingForm = lazyRoute(() => import('./pages/production/finishing/CheckingForm'));
const GarmentCheckForm = lazyRoute(() => import('./pages/production/finishing/GarmentCheckForm'));
const CartonPackingList = lazyRoute(() => import('./pages/production/packing/CartonPackingList'));
const CartonPackingForm = lazyRoute(() => import('./pages/production/packing/CartonPackingForm'));
const JobWorkWorkspace = lazyRoute(() => import('./pages/production/jobwork/JobWorkWorkspace'));
const VirtualFactoryPage = lazyRoute(() => import('./pages/virtual-factory/VirtualFactoryPage'));
const CostingList = lazyRoute(() => import('./pages/costing/CostingList'));
const CostingSheetPage = lazyRoute(() => import('./pages/costing/sheet/CostingSheetPage'));
const CostingView = lazyRoute(() => import('./pages/costing/CostingView'));
const CostComparison = lazyRoute(() => import('./pages/costing/CostComparison'));
const AdminDashboard = lazyRoute(() => import('./pages/admin/AdminDashboard'));
const UserManagement = lazyRoute(() => import('./pages/admin/UserManagement'));
const RoleAccess = lazyRoute(() => import('./pages/admin/RoleAccess'));
const RoleForm = lazyRoute(() => import('./pages/admin/RoleForm'));
const ApprovalFlowList = lazyRoute(() => import('./pages/admin/ApprovalFlowList'));
const CompanyProfile = lazyRoute(() => import('./pages/admin/CompanyProfile'));
const MasterDashboard = lazyRoute(() => import('./pages/master/MasterDashboard'));
const Profile = lazyRoute(() => import('./pages/Profile'));

// Lazy-loaded report pages
const MyApprovals = lazyRoute(() => import('./pages/approvals/MyApprovals'));

const ReportListPage = lazyRoute(() => import('./pages/reports/ReportListPage'));
const ReportBuilderPage = lazyRoute(() => import('./pages/reports/ReportBuilderPage'));
const SavedReportsPage = lazyRoute(() => import('./pages/reports/SavedReportsPage'));
const AiChatPage = lazyRoute(() => import('./pages/reports/AiChatPage'));
const OrderPnlPage = lazyRoute(() => import('./pages/reports/OrderPnlPage'));
// HR & Payroll (lazy-loaded)
const HrDashboard = lazyRoute(() => import('./pages/hr/HrDashboard'));
const EmployeeList = lazyRoute(() => import('./pages/hr/employee/EmployeeList'));
const EmployeeForm = lazyRoute(() => import('./pages/hr/employee/EmployeeForm'));
const EmployeeView = lazyRoute(() => import('./pages/hr/employee/EmployeeView'));
// Attendance & Leave (lazy-loaded)
const AttendanceCalendar = lazyRoute(() => import('./pages/hr/attendance/AttendanceCalendar'));
const AttendanceImport = lazyRoute(() => import('./pages/hr/attendance/AttendanceImport'));
const AttendanceReports = lazyRoute(() => import('./pages/hr/attendance/AttendanceReports'));
const MissPunchList = lazyRoute(() => import('./pages/hr/attendance/MissPunchList'));
const GatePassList = lazyRoute(() => import('./pages/hr/attendance/GatePassList'));
const PermissionList = lazyRoute(() => import('./pages/hr/attendance/PermissionList'));
const StrengthReport = lazyRoute(() => import('./pages/hr/reports/StrengthReport'));
const LeaveApplicationList = lazyRoute(() => import('./pages/hr/leave/LeaveApplicationList'));
const LeaveBalanceView = lazyRoute(() => import('./pages/hr/leave/LeaveBalanceView'));
// Payroll & Loans (lazy-loaded)
const PayrollList = lazyRoute(() => import('./pages/hr/payroll/PayrollList'));
const PayrollWizard = lazyRoute(() => import('./pages/hr/payroll/PayrollWizard'));
const PayrollRunView = lazyRoute(() => import('./pages/hr/payroll/PayrollRunView'));
const SalarySlipView = lazyRoute(() => import('./pages/hr/payroll/SalarySlipView'));
const SalaryRegister = lazyRoute(() => import('./pages/hr/payroll/register/SalaryRegister'));
const LoanList = lazyRoute(() => import('./pages/hr/loan/LoanList'));
const AdvanceList = lazyRoute(() => import('./pages/hr/loan/AdvanceList'));
const LoanView = lazyRoute(() => import('./pages/hr/loan/LoanView'));
// Bonus, Statutory, F&F (lazy-loaded)
const BonusList = lazyRoute(() => import('./pages/hr/bonus/BonusList'));
const BonusWizard = lazyRoute(() => import('./pages/hr/bonus/BonusWizard'));
const BonusRunView = lazyRoute(() => import('./pages/hr/bonus/BonusRunView'));
const PtReturnList = lazyRoute(() => import('./pages/hr/statutory/PtReturnList'));
const LwfReturn = lazyRoute(() => import('./pages/hr/statutory/LwfReturn'));
const PtReturnView = lazyRoute(() => import('./pages/hr/statutory/PtReturnView'));
const ElEncashmentList = lazyRoute(() => import('./pages/hr/statutory/ElEncashmentList'));
const ContributionFiling = lazyRoute(() => import('./pages/hr/statutory/ContributionFiling'));
const ElEncashmentRunView = lazyRoute(() => import('./pages/hr/statutory/ElEncashmentRunView'));
const FnfList = lazyRoute(() => import('./pages/hr/fnf/FnfList'));
const FnfForm = lazyRoute(() => import('./pages/hr/fnf/FnfForm'));
const FnfView = lazyRoute(() => import('./pages/hr/fnf/FnfView'));
// Asset Management
const AssetList = lazyRoute(() => import('./pages/asset/AssetList'));
const AssetForm = lazyRoute(() => import('./pages/asset/AssetForm'));
const AssetView = lazyRoute(() => import('./pages/asset/AssetView'));
const AssetSetup = lazyRoute(() => import('./pages/asset/AssetSetup'));
const AssetTransferList = lazyRoute(() => import('./pages/asset/AssetTransferList'));
const AssetTransferForm = lazyRoute(() => import('./pages/asset/AssetTransferForm'));
const AssetTransferView = lazyRoute(() => import('./pages/asset/AssetTransferView'));
const AssetDisposalList = lazyRoute(() => import('./pages/asset/AssetDisposalList'));
const AssetByCode = lazyRoute(() => import('./pages/asset/AssetByCode'));
const AssetDashboard = lazyRoute(() => import('./pages/asset/AssetDashboard'));
const AssetReports = lazyRoute(() => import('./pages/asset/AssetReports'));
const AssetVerificationList = lazyRoute(() => import('./pages/asset/AssetVerificationList'));
const AssetVerificationView = lazyRoute(() => import('./pages/asset/AssetVerificationView'));
// Sample Requests (lazy-loaded — UI mock phase)
const SampleRequestList = lazyRoute(() => import('./pages/sample-request/SampleRequestList'));
const SampleRequestForm = lazyRoute(() => import('./pages/sample-request/SampleRequestForm'));
const SampleInvoiceList = lazyRoute(() => import('./pages/sample-request/invoice/SampleInvoiceList'));
const SampleInvoiceForm = lazyRoute(() => import('./pages/sample-request/invoice/SampleInvoiceForm'));
const DispatchList = lazyRoute(() => import('./pages/sample-request/dispatch/DispatchList'));
const DispatchForm = lazyRoute(() => import('./pages/sample-request/dispatch/DispatchForm'));
const CustomerCommentsPage = lazyRoute(() => import('./pages/sample-request/comments/CustomerCommentsPage'));
// Export Documentation (lazy-loaded — UI mock phase)
const ShipmentList = lazyRoute(() => import('./pages/expdoc/shipments/ShipmentList'));
const ShipmentForm = lazyRoute(() => import('./pages/expdoc/shipments/ShipmentForm'));
const PackingListList = lazyRoute(() => import('./pages/expdoc/packing-list/PackingListList'));
const PackingListWorkspace = lazyRoute(() => import('./pages/expdoc/packing-list/PackingListWorkspace'));
const StickerConsole = lazyRoute(() => import('./pages/expdoc/sticker/StickerConsole'));
const StickerWorkspace = lazyRoute(() => import('./pages/expdoc/sticker/StickerWorkspace'));
const ExportInvoiceList = lazyRoute(() => import('./pages/expdoc/invoice/ExportInvoiceList'));
const ExportInvoiceForm = lazyRoute(() => import('./pages/expdoc/invoice/ExportInvoiceForm'));
const BuyerTemplateList = lazyRoute(() => import('./pages/expdoc/template/BuyerTemplateList'));
const BuyerTemplateBuilder = lazyRoute(() => import('./pages/expdoc/template/BuyerTemplateBuilder'));
const TemplateImportReview = lazyRoute(() => import('./pages/expdoc/template/review/TemplateImportReview'));
const ExportDocReports = lazyRoute(() => import('./pages/expdoc/reports/ExportDocReports'));
const ExportDocAudit = lazyRoute(() => import('./pages/expdoc/reports/AuditTrailViewer'));
// These pages are lazy, but their stylesheets stay in the app's own CSS, in the order they always
// had: loaded with their page, they would land after overrides.css and only once that page was opened.
import './pages/costing/sheet/costingSheet.css';
import './pages/admin/components/roles/accessGrid.css';
import './pages/admin/components/flowBuilder.css';
import 'react-quill-new/dist/quill.snow.css';
import './index.css';
import './styles/overrides.css';

// Scrolls every visible modal body back to the top whenever a modal opens.
// Watches only `style` attribute changes on `.ant-modal-wrap` elements —
// Ant Design toggles `display: none` on that wrapper when a modal opens/closes.
const useModalScrollReset = () => {
  useEffect(() => {
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type !== 'attributes') continue;
        const el = mutation.target;
        if (!el.classList?.contains('ant-modal-wrap')) continue;
        // Modal just became visible (display removed or set to non-none)
        if (el.style.display !== 'none') {
          const body = el.querySelector('.ant-modal-body');
          if (body) body.scrollTop = 0;
        }
      }
    });

    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['style'],
    });

    return () => observer.disconnect();
  }, []);
};

const PageSkeleton = () => (
  <div data-route-loading="" style={{ padding: '24px' }}>
    <Skeleton.Input active size="large" style={{ width: 300, marginBottom: 24, height: 48, borderRadius: 12 }} />
    <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
      {[1, 2, 3, 4].map((i) => (
        <Card key={i} style={{ flex: 1, borderRadius: 12 }} styles={{ body: { padding: 20 } }}>
          <Skeleton active paragraph={{ rows: 1 }} title={{ width: '60%' }} />
        </Card>
      ))}
    </div>
    <Card style={{ borderRadius: 12 }} styles={{ body: { padding: 24 } }}>
      <Skeleton active paragraph={{ rows: 8 }} />
    </Card>
  </div>
);

// Supplier PO moved from /purchase-orders/* to /purchase-orders/supplier-po/*.
// Old URLs stay alive for bookmarks and notification deep links already delivered,
// which carry ?viewId= and must keep their query string.
const LegacyPORedirect = ({ to }) => {
  const { search } = useLocation();
  const { id } = useParams();
  return <Navigate to={`${to}${id ? `/${id}` : ''}${search}`} replace />;
};

// Set global Spin indicator to LoadingOutlined for all Spin components
Spin.setDefaultIndicator(<LoadingOutlined style={{ fontSize: 24 }} spin />);

// A deploy removes the previous build's code files. A tab opened before it reloads itself once when
// a screen's file has gone, instead of showing the crash screen (utils/chunkReload.js).
installChunkReload();

// Inner component that uses theme context
const ThemedApp = () => {
  const { antThemeConfig } = useTheme();
  useModalScrollReset();

  return (
    <ConfigProvider theme={antThemeConfig}>
      <AntdApp message={{ maxCount: 3, top: 60, duration: 5 }}>
      <ConflictDialog />
      <GlobalMessageEmitter />
      <UpdatePrompt />
      <UpdateOverlay />
      {/* A render error in the login page, the layout or a provider below is caught here, in the
          app's theme, instead of unmounting everything to a white page. */}
      <ErrorBoundary>
      <StoreProvider>
        <BrowserRouter>
          <LiveActivityFeedProvider>
          <ScrollToTop />
          <Routes>
            {/* Public Route */}
            <Route path="/login" element={<Suspense fallback={null}><Login /></Suspense>} />
            
            {/* Protected Routes */}
            <Route
              path="/"
              element={
              <ProtectedRoute>
                <NotificationPermissionPrompt />
                {/* Branch list needs a session, so the provider sits inside the guard */}
                <BranchProvider>
                  <MainLayout />
                </BranchProvider>
              </ProtectedRoute>
            }
          >
            <Route index element={<Suspense fallback={<PageSkeleton />}><Dashboard /></Suspense>} />
            <Route path="virtual-factory" element={<PermissionRoute module="virtual-factory" operation="view"><Suspense fallback={<PageSkeleton />}><VirtualFactoryPage /></Suspense></PermissionRoute>} />
            {/* My Approvals — server-scoped to the current user, no module permission needed */}
            <Route path="approvals" element={<Suspense fallback={<PageSkeleton />}><MyApprovals /></Suspense>} />
            {/* Orders */}
            <Route path="orders/list" element={<PermissionRoute module="orders" operation="view"><Suspense fallback={<PageSkeleton />}><OrderList /></Suspense></PermissionRoute>} />
            <Route path="orders/new" element={<PermissionRoute module="orders" operation="add"><Suspense fallback={<PageSkeleton />}><OrderForm /></Suspense></PermissionRoute>} />
            <Route path="orders/edit/:id" element={<PermissionRoute module="orders" operation="update"><Suspense fallback={<PageSkeleton />}><OrderForm /></Suspense></PermissionRoute>} />
            {/* BOM */}
            <Route path="bom/list" element={<PermissionRoute module="bom" operation="view"><Suspense fallback={<PageSkeleton />}><BOMList /></Suspense></PermissionRoute>} />
            <Route path="bom/new" element={<PermissionRoute module="bom" operation="add"><Suspense fallback={<PageSkeleton />}><BOMForm /></Suspense></PermissionRoute>} />
            <Route path="bom/edit/:id" element={<PermissionRoute module="bom" operation="update"><Suspense fallback={<PageSkeleton />}><BOMForm /></Suspense></PermissionRoute>} />
            {/* BOM — Cut Panel / Garment Process Requirement (UI mock phase). :id opens the same screen, editable only in Draft */}
            <Route path="bom/cut-panel/list" element={<PermissionRoute module="cut-panel" operation="view"><Suspense fallback={<PageSkeleton />}><CutPanelList /></Suspense></PermissionRoute>} />
            <Route path="bom/cut-panel/new" element={<PermissionRoute module="cut-panel" operation="add"><Suspense fallback={<PageSkeleton />}><CutPanelForm /></Suspense></PermissionRoute>} />
            <Route path="bom/cut-panel/:id" element={<PermissionRoute module="cut-panel" operation="view"><Suspense fallback={<PageSkeleton />}><CutPanelForm /></Suspense></PermissionRoute>} />
            <Route path="bom/garment-process/list" element={<PermissionRoute module="garment-process" operation="view"><Suspense fallback={<PageSkeleton />}><GarmentProcessList /></Suspense></PermissionRoute>} />
            <Route path="bom/garment-process/new" element={<PermissionRoute module="garment-process" operation="add"><Suspense fallback={<PageSkeleton />}><GarmentProcessForm /></Suspense></PermissionRoute>} />
            <Route path="bom/garment-process/:id" element={<PermissionRoute module="garment-process" operation="view"><Suspense fallback={<PageSkeleton />}><GarmentProcessForm /></Suspense></PermissionRoute>} />
            {/* Sample Requests (R2) — SR / Dispatches / Customer Comments / Invoices, one RBAC module per screen */}
            <Route path="sample-requests/list" element={<PermissionRoute module="sample-requests" operation="view"><Suspense fallback={<PageSkeleton />}><SampleRequestList /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/new" element={<PermissionRoute module="sample-requests" operation="add"><Suspense fallback={<PageSkeleton />}><SampleRequestForm /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/edit/:id" element={<PermissionRoute module="sample-requests" operation="update"><Suspense fallback={<PageSkeleton />}><SampleRequestForm /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/dispatches/list" element={<PermissionRoute module="sample-dispatches" operation="view"><Suspense fallback={<PageSkeleton />}><DispatchList /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/dispatches/new" element={<PermissionRoute module="sample-dispatches" operation="add"><Suspense fallback={<PageSkeleton />}><DispatchForm /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/dispatches/edit/:id" element={<PermissionRoute module="sample-dispatches" operation="view"><Suspense fallback={<PageSkeleton />}><DispatchForm /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/comments" element={<PermissionRoute module="sample-comments" operation="view"><Suspense fallback={<PageSkeleton />}><CustomerCommentsPage /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/invoices/list" element={<PermissionRoute module="sample-invoices" operation="view"><Suspense fallback={<PageSkeleton />}><SampleInvoiceList /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/invoices/new" element={<PermissionRoute module="sample-invoices" operation="add"><Suspense fallback={<PageSkeleton />}><SampleInvoiceForm /></Suspense></PermissionRoute>} />
            <Route path="sample-requests/invoices/edit/:id" element={<PermissionRoute module="sample-invoices" operation="view"><Suspense fallback={<PageSkeleton />}><SampleInvoiceForm /></Suspense></PermissionRoute>} />
            {/* Supplier PO */}
            <Route path="purchase-orders/supplier-po/list" element={<PermissionRoute module="purchase-orders" operation="view"><Suspense fallback={<PageSkeleton />}><POList /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/supplier-po/new" element={<PermissionRoute module="purchase-orders" operation="add"><Suspense fallback={<PageSkeleton />}><POForm /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/supplier-po/edit/:id" element={<PermissionRoute module="purchase-orders" operation="update"><Suspense fallback={<PageSkeleton />}><POForm /></Suspense></PermissionRoute>} />
            {/* Legacy Supplier PO URLs → /supplier-po/* */}
            <Route path="purchase-orders/list" element={<LegacyPORedirect to="/purchase-orders/supplier-po/list" />} />
            <Route path="purchase-orders/new" element={<LegacyPORedirect to="/purchase-orders/supplier-po/new" />} />
            <Route path="purchase-orders/edit/:id" element={<LegacyPORedirect to="/purchase-orders/supplier-po/edit" />} />
            {/* Production POs — Cutting / Work Order / Finishing (grouped under Purchase Orders) */}
            <Route path="purchase-orders/cutting-po/list" element={<PermissionRoute module="cutting-po" operation="view"><Suspense fallback={<PageSkeleton />}><CuttingPoList /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/cutting-po/new" element={<PermissionRoute module="cutting-po" operation="add"><Suspense fallback={<PageSkeleton />}><CuttingPoForm /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/cutting-po/edit/:id" element={<PermissionRoute module="cutting-po" operation="update"><Suspense fallback={<PageSkeleton />}><CuttingPoForm /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/work-order/list" element={<PermissionRoute module="work-order" operation="view"><Suspense fallback={<PageSkeleton />}><WorkOrderList /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/work-order/new" element={<PermissionRoute module="work-order" operation="add"><Suspense fallback={<PageSkeleton />}><WorkOrderForm /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/work-order/edit/:id" element={<PermissionRoute module="work-order" operation="update"><Suspense fallback={<PageSkeleton />}><WorkOrderForm /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/work-order-docs/list" element={<PermissionRoute module="work-order-docs" operation="view"><Suspense fallback={<PageSkeleton />}><WoDocList /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/work-order-docs/work-order/:workOrderId" element={<PermissionRoute module="work-order-docs" operation="view"><Suspense fallback={<PageSkeleton />}><WoDocWorkspace /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/work-order-docs/settings" element={<PermissionRoute module="work-order-docs" operation="view"><Suspense fallback={<PageSkeleton />}><WoDocSettingsPage /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/finishing-po/list" element={<PermissionRoute module="finishing-po" operation="view"><Suspense fallback={<PageSkeleton />}><FinishingPoList /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/finishing-po/new" element={<PermissionRoute module="finishing-po" operation="add"><Suspense fallback={<PageSkeleton />}><FinishingPoGenerateWizard /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/finishing-po/edit/:id" element={<PermissionRoute module="finishing-po" operation="update"><Suspense fallback={<PageSkeleton />}><FinishingPoForm /></Suspense></PermissionRoute>} />
            {/* Cut Panel PO — its own key, cut-panel-po; :id needs view only, so approvers can open it */}
            <Route path="purchase-orders/cut-panel-po/list" element={<PermissionRoute module="cut-panel-po" operation="view"><Suspense fallback={<PageSkeleton />}><CutPanelPoList /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/cut-panel-po/new" element={<PermissionRoute module="cut-panel-po" operation="add"><Suspense fallback={<PageSkeleton />}><CutPanelPoForm /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/cut-panel-po/:id" element={<PermissionRoute module="cut-panel-po" operation="view"><Suspense fallback={<PageSkeleton />}><CutPanelPoForm /></Suspense></PermissionRoute>} />
            {/* Garment Process PO — its own key, garment-process-po; :id needs view only, so approvers can open it */}
            <Route path="purchase-orders/garment-process-po/list" element={<PermissionRoute module="garment-process-po" operation="view"><Suspense fallback={<PageSkeleton />}><GarmentProcessPoList /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/garment-process-po/new" element={<PermissionRoute module="garment-process-po" operation="add"><Suspense fallback={<PageSkeleton />}><GarmentProcessPoForm /></Suspense></PermissionRoute>} />
            <Route path="purchase-orders/garment-process-po/:id" element={<PermissionRoute module="garment-process-po" operation="view"><Suspense fallback={<PageSkeleton />}><GarmentProcessPoForm /></Suspense></PermissionRoute>} />
            {/* Production — Cutting (UI mock phase) */}
            {/* TNA (Time & Action) module */}
            <Route path="tna/control-tower" element={<PermissionRoute module="tna" operation="view"><Suspense fallback={<PageSkeleton />}><TnaControlTower /></Suspense></PermissionRoute>} />
            <Route path="tna/plan/:planId" element={<PermissionRoute module="tna" operation="view"><Suspense fallback={<PageSkeleton />}><TnaPlanPage /></Suspense></PermissionRoute>} />
            <Route path="tna/my-activities" element={<PermissionRoute module="tna" operation="view"><Suspense fallback={<PageSkeleton />}><TnaMyActivities /></Suspense></PermissionRoute>} />
            <Route path="tna/revisions" element={<PermissionRoute module="tna-replan-approval" operation="view"><Suspense fallback={<PageSkeleton />}><TnaRevisionsAudit /></Suspense></PermissionRoute>} />
            {/* CR-TNA-001 removed the re-plan approval queue (FR-5.8); old links land on Revisions & Audit */}
            <Route path="tna/replans" element={<Navigate to="/tna/revisions" replace />} />
            <Route path="tna/exceptions" element={<PermissionRoute module="tna" operation="view"><Suspense fallback={<PageSkeleton />}><TnaExceptionsConsole /></Suspense></PermissionRoute>} />
            <Route path="tna/masters" element={<PermissionRoute module="tna-masters" operation="view"><Suspense fallback={<PageSkeleton />}><TnaMastersPage /></Suspense></PermissionRoute>} />
            <Route path="tna/analytics" element={<PermissionRoute module="tna" operation="view"><Suspense fallback={<PageSkeleton />}><TnaAnalytics /></Suspense></PermissionRoute>} />
            <Route path="production/cutting" element={<PermissionRoute module="production-cutting" operation="view"><Suspense fallback={<PageSkeleton />}><CuttingWorkspace /></Suspense></PermissionRoute>} />
            <Route path="production/cutting/marker-plan/new" element={<PermissionRoute module="production-cutting" operation="add"><Suspense fallback={<PageSkeleton />}><MarkerPlanForm /></Suspense></PermissionRoute>} />
            <Route path="production/cutting/marker-plan/:id" element={<PermissionRoute module="production-cutting" operation="view"><Suspense fallback={<PageSkeleton />}><MarkerPlanForm /></Suspense></PermissionRoute>} />
            {/* CR-CUT-2026-001: Cut Order Plan merged into Marker Plan — old URLs redirect */}
            <Route path="production/cutting/cop/*" element={<Navigate to="/production/cutting?tab=planning" replace />} />
            <Route path="production/cutting/lay-audit/new" element={<PermissionRoute module="production-cutting" operation="add"><Suspense fallback={<PageSkeleton />}><LayAuditForm /></Suspense></PermissionRoute>} />
            <Route path="production/cutting/lay-audit/:id" element={<PermissionRoute module="production-cutting" operation="view"><Suspense fallback={<PageSkeleton />}><LayAuditForm /></Suspense></PermissionRoute>} />
            <Route path="production/cutting/tmb/new" element={<PermissionRoute module="production-cutting" operation="add"><Suspense fallback={<PageSkeleton />}><TmbCheckForm /></Suspense></PermissionRoute>} />
            <Route path="production/cutting/tmb/:id" element={<PermissionRoute module="production-cutting" operation="view"><Suspense fallback={<PageSkeleton />}><TmbCheckForm /></Suspense></PermissionRoute>} />
            <Route path="production/cutting/panel-check/new" element={<PermissionRoute module="production-cutting" operation="add"><Suspense fallback={<PageSkeleton />}><PanelCheckForm /></Suspense></PermissionRoute>} />
            <Route path="production/cutting/panel-check/:id" element={<PermissionRoute module="production-cutting" operation="view"><Suspense fallback={<PageSkeleton />}><PanelCheckForm /></Suspense></PermissionRoute>} />
            {/* Production — Sewing (UI mock phase) */}
            <Route path="production/sewing" element={<PermissionRoute module="production-sewing" operation="view"><Suspense fallback={<PageSkeleton />}><SewingWorkspace /></Suspense></PermissionRoute>} />
            <Route path="production/sewing/plan/new" element={<PermissionRoute module="production-sewing" operation="add"><Suspense fallback={<PageSkeleton />}><SewingPlanForm /></Suspense></PermissionRoute>} />
            <Route path="production/sewing/plan/:id" element={<PermissionRoute module="production-sewing" operation="view"><Suspense fallback={<PageSkeleton />}><SewingPlanForm /></Suspense></PermissionRoute>} />
            <Route path="production/sewing/measurement/new" element={<PermissionRoute module="production-sewing" operation="add"><Suspense fallback={<PageSkeleton />}><MeasurementReportForm /></Suspense></PermissionRoute>} />
            <Route path="production/sewing/measurement/:id" element={<PermissionRoute module="production-sewing" operation="view"><Suspense fallback={<PageSkeleton />}><MeasurementReportForm /></Suspense></PermissionRoute>} />
            <Route path="production/sewing/topse/new" element={<PermissionRoute module="production-sewing" operation="add"><Suspense fallback={<PageSkeleton />}><TopseForm /></Suspense></PermissionRoute>} />
            <Route path="production/sewing/topse/:id" element={<PermissionRoute module="production-sewing" operation="view"><Suspense fallback={<PageSkeleton />}><TopseForm /></Suspense></PermissionRoute>} />

            {/* Production — Finishing (UI mock phase) */}
            <Route path="production/finishing" element={<PermissionRoute module="production-finishing" operation="view"><Suspense fallback={<PageSkeleton />}><FinishingWorkspace /></Suspense></PermissionRoute>} />
            <Route path="production/masters" element={<PermissionRoute module="production-masters" operation="view"><Suspense fallback={<PageSkeleton />}><ProductionMastersPage /></Suspense></PermissionRoute>} />
            <Route path="production/finishing/checking/new" element={<PermissionRoute module="production-finishing" operation="add"><Suspense fallback={<PageSkeleton />}><CheckingForm /></Suspense></PermissionRoute>} />
            <Route path="production/finishing/checking/:id" element={<PermissionRoute module="production-finishing" operation="view"><Suspense fallback={<PageSkeleton />}><CheckingForm /></Suspense></PermissionRoute>} />
            <Route path="production/finishing/garment-check/new" element={<PermissionRoute module="production-finishing" operation="add"><Suspense fallback={<PageSkeleton />}><GarmentCheckForm /></Suspense></PermissionRoute>} />
            <Route path="production/finishing/garment-check/:id" element={<PermissionRoute module="production-finishing" operation="view"><Suspense fallback={<PageSkeleton />}><GarmentCheckForm /></Suspense></PermissionRoute>} />

            {/* Production — Packing (UI mock phase; shares the export-docs carton store) */}
            <Route path="production/packing/list" element={<PermissionRoute module="production-packing" operation="view"><Suspense fallback={<PageSkeleton />}><CartonPackingList /></Suspense></PermissionRoute>} />
            <Route path="production/packing/new" element={<PermissionRoute module="production-packing" operation="add"><Suspense fallback={<PageSkeleton />}><CartonPackingForm /></Suspense></PermissionRoute>} />
            <Route path="production/packing/edit/:id" element={<PermissionRoute module="production-packing" operation="view"><Suspense fallback={<PageSkeleton />}><CartonPackingForm /></Suspense></PermissionRoute>} />

            {/* Production — Job Work (UI mock round 1: in-browser demo data, no backend yet) */}
            <Route path="production/job-work" element={<PermissionRoute module="production-job-work" operation="view"><Suspense fallback={<PageSkeleton />}><JobWorkWorkspace /></Suspense></PermissionRoute>} />

            {/* Export Documentation (UI mock phase) — packing entry -> packing list -> stickers / invoice.
                One RBAC module per screen. Following the sample-requests precedent, edit/:id routes carry
                no `operation`: a viewer must be able to open them, and write actions are gated per button. */}
            <Route path="export-docs/shipments/list" element={<PermissionRoute module="export-shipments" operation="view"><Suspense fallback={<PageSkeleton />}><ShipmentList /></Suspense></PermissionRoute>} />
            <Route path="export-docs/shipments/new" element={<PermissionRoute module="export-shipments" operation="add"><Suspense fallback={<PageSkeleton />}><ShipmentForm /></Suspense></PermissionRoute>} />
            <Route path="export-docs/shipments/edit/:id" element={<PermissionRoute module="export-shipments" operation="view"><Suspense fallback={<PageSkeleton />}><ShipmentForm /></Suspense></PermissionRoute>} />
            {/* Carton Packing moved to /production/packing/* — old URLs stay alive for
                bookmarks and live-feed deep links already delivered. */}
            <Route path="export-docs/packing/list" element={<LegacyPORedirect to="/production/packing/list" />} />
            <Route path="export-docs/packing/new" element={<LegacyPORedirect to="/production/packing/new" />} />
            <Route path="export-docs/packing/edit/:id" element={<LegacyPORedirect to="/production/packing/edit" />} />
            <Route path="export-docs/packing-lists/list" element={<PermissionRoute module="export-packing-list" operation="view"><Suspense fallback={<PageSkeleton />}><PackingListList /></Suspense></PermissionRoute>} />
            <Route path="export-docs/packing-lists/edit/:id" element={<PermissionRoute module="export-packing-list" operation="view"><Suspense fallback={<PageSkeleton />}><PackingListWorkspace /></Suspense></PermissionRoute>} />
            <Route path="export-docs/stickers" element={<PermissionRoute module="export-stickers" operation="view"><Suspense fallback={<PageSkeleton />}><StickerConsole /></Suspense></PermissionRoute>} />
            <Route path="export-docs/stickers/:plId" element={<PermissionRoute module="export-stickers" operation="view"><Suspense fallback={<PageSkeleton />}><StickerWorkspace /></Suspense></PermissionRoute>} />
            <Route path="export-docs/invoices/list" element={<PermissionRoute module="export-invoice" operation="view"><Suspense fallback={<PageSkeleton />}><ExportInvoiceList /></Suspense></PermissionRoute>} />
            <Route path="export-docs/invoices/edit/:id" element={<PermissionRoute module="export-invoice" operation="view"><Suspense fallback={<PageSkeleton />}><ExportInvoiceForm /></Suspense></PermissionRoute>} />
            <Route path="export-docs/templates/list" element={<PermissionRoute module="export-templates" operation="view"><Suspense fallback={<PageSkeleton />}><BuyerTemplateList /></Suspense></PermissionRoute>} />
            <Route path="export-docs/templates/edit/:id" element={<PermissionRoute module="export-templates" operation="view"><Suspense fallback={<PageSkeleton />}><BuyerTemplateBuilder /></Suspense></PermissionRoute>} />
            <Route path="export-docs/templates/import" element={<PermissionRoute module="export-templates" operation="add"><Suspense fallback={<PageSkeleton />}><TemplateImportReview /></Suspense></PermissionRoute>} />
            <Route path="export-docs/reports" element={<PermissionRoute module="export-packing-list" operation="view"><Suspense fallback={<PageSkeleton />}><ExportDocReports /></Suspense></PermissionRoute>} />
            <Route path="export-docs/audit" element={<PermissionRoute module="export-packing-list" operation="view"><Suspense fallback={<PageSkeleton />}><ExportDocAudit /></Suspense></PermissionRoute>} />

            {/* Inventory */}
            <Route path="inventory/dashboard" element={<PermissionRoute module="inventory-dashboard" operation="view"><Suspense fallback={<PageSkeleton />}><InventoryDashboard /></Suspense></PermissionRoute>} />
            <Route path="inventory/grn/list" element={<PermissionRoute module="inventory" operation="view"><Suspense fallback={<PageSkeleton />}><GRNList /></Suspense></PermissionRoute>} />
            <Route path="inventory/grn/allowance" element={<PermissionRoute module="inventory" operation="view"><Suspense fallback={<PageSkeleton />}><AllowancePage /></Suspense></PermissionRoute>} />
            <Route path="inventory/grn/fabric/new" element={<PermissionRoute module="inventory" operation="add"><Suspense fallback={<PageSkeleton />}><FabricGRNForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/grn/fabric/edit/:id" element={<PermissionRoute module="inventory" operation="update"><Suspense fallback={<PageSkeleton />}><FabricGRNForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/grn/accessories/new" element={<PermissionRoute module="inventory" operation="add"><Suspense fallback={<PageSkeleton />}><AccessoriesGRNForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/grn/accessories/edit/:id" element={<PermissionRoute module="inventory" operation="update"><Suspense fallback={<PageSkeleton />}><AccessoriesGRNForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/qc" element={<PermissionRoute module="inventory-qc" operation="view"><Suspense fallback={<PageSkeleton />}><QualityControlPage /></Suspense></PermissionRoute>} />
            <Route path="inventory/qc/fabric/new" element={<PermissionRoute module="inventory-qc" operation="add"><Suspense fallback={<PageSkeleton />}><FabricQCInspection /></Suspense></PermissionRoute>} />
            <Route path="inventory/qc/fabric/:id" element={<PermissionRoute module="inventory-qc" operation="view"><Suspense fallback={<PageSkeleton />}><FabricQCInspection /></Suspense></PermissionRoute>} />
            <Route path="inventory/qc/trims/new" element={<PermissionRoute module="inventory-qc" operation="add"><Suspense fallback={<PageSkeleton />}><TrimsQCInspection /></Suspense></PermissionRoute>} />
            <Route path="inventory/qc/trims/:id" element={<PermissionRoute module="inventory-qc" operation="view"><Suspense fallback={<PageSkeleton />}><TrimsQCInspection /></Suspense></PermissionRoute>} />
            <Route path="inventory/stock" element={<PermissionRoute module="inventory-stock" operation="view"><Suspense fallback={<PageSkeleton />}><StockRegisterPage /></Suspense></PermissionRoute>} />
            <Route path="inventory/opening-stock" element={<PermissionRoute module="opening-stock" operation="view"><Suspense fallback={<PageSkeleton />}><OpeningStockDashboard /></Suspense></PermissionRoute>} />
            <Route path="inventory/opening-stock/fabric/new" element={<PermissionRoute module="opening-stock" operation="add"><Suspense fallback={<PageSkeleton />}><OpeningStockBatchForm batchType="FABRIC" /></Suspense></PermissionRoute>} />
            <Route path="inventory/opening-stock/fabric/:id" element={<PermissionRoute module="opening-stock" operation="view"><Suspense fallback={<PageSkeleton />}><OpeningStockBatchForm batchType="FABRIC" /></Suspense></PermissionRoute>} />
            <Route path="inventory/opening-stock/accessories/new" element={<PermissionRoute module="opening-stock" operation="add"><Suspense fallback={<PageSkeleton />}><OpeningStockBatchForm batchType="ACCESSORIES" /></Suspense></PermissionRoute>} />
            <Route path="inventory/opening-stock/accessories/:id" element={<PermissionRoute module="opening-stock" operation="view"><Suspense fallback={<PageSkeleton />}><OpeningStockBatchForm batchType="ACCESSORIES" /></Suspense></PermissionRoute>} />
            <Route path="inventory/issue" element={<PermissionRoute module="inventory-issue" operation="view"><Suspense fallback={<PageSkeleton />}><MaterialIssuePage /></Suspense></PermissionRoute>} />
            <Route path="inventory/issue/fabric/new" element={<PermissionRoute module="inventory-issue" operation="add"><Suspense fallback={<PageSkeleton />}><FabricIssueForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/issue/accessories/new" element={<PermissionRoute module="inventory-issue" operation="add"><Suspense fallback={<PageSkeleton />}><AccessoriesIssueForm /></Suspense></PermissionRoute>} />
            {/* Sample issues: fabric and trims are separate documents against one SR; the first of either is the only Submitted → In Production trigger */}
            <Route path="inventory/issue/sample/fabric/new" element={<PermissionRoute module="inventory-issue" operation="add"><Suspense fallback={<PageSkeleton />}><SampleFabricIssueForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/issue/sample/trims/new" element={<PermissionRoute module="inventory-issue" operation="add"><Suspense fallback={<PageSkeleton />}><SampleTrimsIssueForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/adjustment" element={<PermissionRoute module="inventory-adjustment" operation="view"><Suspense fallback={<PageSkeleton />}><StockAdjustmentList /></Suspense></PermissionRoute>} />
            <Route path="inventory/adjustment/new" element={<PermissionRoute module="inventory-adjustment" operation="add"><Suspense fallback={<PageSkeleton />}><StockAdjustmentForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/adjustment/:id" element={<PermissionRoute module="inventory-adjustment" operation="view"><Suspense fallback={<PageSkeleton />}><StockAdjustmentForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/return-to-supplier" element={<PermissionRoute module="inventory-return-supplier" operation="view"><Suspense fallback={<PageSkeleton />}><ReturnToSupplierPage /></Suspense></PermissionRoute>} />
            <Route path="inventory/transfer" element={<PermissionRoute module="inventory-transfer" operation="view"><Suspense fallback={<PageSkeleton />}><StockTransferList /></Suspense></PermissionRoute>} />
            <Route path="inventory/transfer/new" element={<PermissionRoute module="inventory-transfer" operation="add"><Suspense fallback={<PageSkeleton />}><StockTransferForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/transfer/:id" element={<PermissionRoute module="inventory-transfer" operation="view"><Suspense fallback={<PageSkeleton />}><StockTransferForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/bill-passing" element={<PermissionRoute module="inventory-bill-passing" operation="view"><Suspense fallback={<PageSkeleton />}><BillPassingList /></Suspense></PermissionRoute>} />
            <Route path="inventory/bill-passing/job-work/:id" element={<PermissionRoute module="inventory-bill-passing" operation="view"><Suspense fallback={<PageSkeleton />}><JobWorkBillForm /></Suspense></PermissionRoute>} />
            <Route path="inventory/bill-passing/:id" element={<PermissionRoute module="inventory-bill-passing" operation="view"><Suspense fallback={<PageSkeleton />}><BillPassingForm /></Suspense></PermissionRoute>} />
            {/* Costing */}
            <Route path="costing/list" element={<PermissionRoute module="costing" operation="view"><Suspense fallback={<PageSkeleton />}><CostingList /></Suspense></PermissionRoute>} />
            <Route path="costing/new" element={<PermissionRoute module="costing" operation="add"><Suspense fallback={<PageSkeleton />}><CostingSheetPage /></Suspense></PermissionRoute>} />
            <Route path="costing/edit/:id" element={<PermissionRoute module="costing" operation="update"><Suspense fallback={<PageSkeleton />}><CostingSheetPage /></Suspense></PermissionRoute>} />
            <Route path="costing/compare" element={<PermissionRoute module="costing" operation="view"><Suspense fallback={<PageSkeleton />}><CostComparison /></Suspense></PermissionRoute>} />
            <Route path="costing/:id" element={<PermissionRoute module="costing" operation="view"><Suspense fallback={<PageSkeleton />}><CostingView /></Suspense></PermissionRoute>} />
            {/* Admin — the sidebar hides these by module access, but without a route
                guard any user could still deep-link straight in (found by the RBAC
                regression suite). Gate them on the same module keys the menu uses. */}
            <Route path="admin/dashboard" element={<PermissionRoute module={['users', 'roles', 'approval-flows', 'company-profile']} operation="view"><Suspense fallback={<PageSkeleton />}><AdminDashboard /></Suspense></PermissionRoute>} />
            <Route path="admin/users" element={<PermissionRoute module="users" operation="view"><Suspense fallback={<PageSkeleton />}><UserManagement /></Suspense></PermissionRoute>} />
            <Route path="admin/roles" element={<PermissionRoute module="roles" operation="view"><Suspense fallback={<PageSkeleton />}><RoleAccess /></Suspense></PermissionRoute>} />
            <Route path="admin/roles/new" element={<PermissionRoute module="roles" operation="add"><Suspense fallback={<PageSkeleton />}><RoleForm /></Suspense></PermissionRoute>} />
            <Route path="admin/roles/edit/:id" element={<PermissionRoute module="roles" operation="update"><Suspense fallback={<PageSkeleton />}><RoleForm /></Suspense></PermissionRoute>} />
            <Route path="admin/approval-flows" element={<PermissionRoute module="approval-flows" operation="view"><Suspense fallback={<PageSkeleton />}><ApprovalFlowList /></Suspense></PermissionRoute>} />
            <Route path="admin/company-profile" element={<PermissionRoute module="company-profile" operation="view"><Suspense fallback={<PageSkeleton />}><CompanyProfile /></Suspense></PermissionRoute>} />
            {/* Master Data — one shell screen shared by every master key; opens if any of them grants access */}
            <Route path="master" element={<PermissionRoute module={['master-data', 'buyer-info', 'supplier-info', 'vendor-info', 'items', 'style-master', 'size-presets', 'payment-terms', 'terms-conditions', 'process-master', 'parts-master', 'overhead-master', 'couriers', 'branches', 'inventory-qc', 'inventory-bill-passing-masters']} operation="view"><Suspense fallback={<PageSkeleton />}><MasterDashboard /></Suspense></PermissionRoute>} />
            {/* Profile */}
            <Route path="profile" element={<Suspense fallback={<PageSkeleton />}><Profile /></Suspense>} />
            {/* HR & Payroll */}
            <Route path="hr/masters" element={<PermissionRoute module="hr-masters" operation="view"><Suspense fallback={<PageSkeleton />}><HrDashboard /></Suspense></PermissionRoute>} />
            <Route path="hr/employees" element={<PermissionRoute module="hr-employees" operation="view"><Suspense fallback={<PageSkeleton />}><EmployeeList /></Suspense></PermissionRoute>} />
            <Route path="hr/employees/new" element={<PermissionRoute module="hr-employees" operation="add"><Suspense fallback={<PageSkeleton />}><EmployeeForm /></Suspense></PermissionRoute>} />
            <Route path="hr/employees/edit/:id" element={<PermissionRoute module="hr-employees" operation="update"><Suspense fallback={<PageSkeleton />}><EmployeeForm /></Suspense></PermissionRoute>} />
            <Route path="hr/employees/:id" element={<PermissionRoute module="hr-employees" operation="view"><Suspense fallback={<PageSkeleton />}><EmployeeView /></Suspense></PermissionRoute>} />
            {/* Attendance */}
            <Route path="hr/attendance/calendar" element={<PermissionRoute module="hr-attendance" operation="view"><Suspense fallback={<PageSkeleton />}><AttendanceCalendar /></Suspense></PermissionRoute>} />
            {/* Marking by hand and importing a file are one screen now. Both old paths are
                kept as redirects: they are in menus people have bookmarked, and the Strength
                Report linked to one of them. */}
            <Route path="hr/attendance/bulk" element={<Navigate to="/hr/attendance/import" replace />} />
            <Route path="hr/attendance/entry" element={<Navigate to="/hr/attendance/import" replace />} />
            <Route path="hr/attendance/import" element={<PermissionRoute module="hr-attendance" operation="add"><Suspense fallback={<PageSkeleton />}><AttendanceImport /></Suspense></PermissionRoute>} />
            {/* The archive of monthly exports. Reached from the entry screen, not the menu: it is
                looked at when somebody wants a past month, not on the way in. */}
            <Route path="hr/attendance/reports" element={<PermissionRoute module="hr-attendance" operation="view"><Suspense fallback={<PageSkeleton />}><AttendanceReports /></Suspense></PermissionRoute>} />
            <Route path="hr/attendance/miss-punch" element={<PermissionRoute module="hr-attendance" operation="view"><Suspense fallback={<PageSkeleton />}><MissPunchList /></Suspense></PermissionRoute>} />
            <Route path="hr/attendance/gate-pass" element={<PermissionRoute module="hr-attendance" operation="view"><Suspense fallback={<PageSkeleton />}><GatePassList /></Suspense></PermissionRoute>} />
            <Route path="hr/attendance/permissions" element={<PermissionRoute module="hr-attendance" operation="view"><Suspense fallback={<PageSkeleton />}><PermissionList /></Suspense></PermissionRoute>} />
            <Route path="hr/attendance/strength" element={<PermissionRoute module="hr-attendance" operation="view"><Suspense fallback={<PageSkeleton />}><StrengthReport /></Suspense></PermissionRoute>} />
            {/* Leave */}
            <Route path="hr/leaves" element={<PermissionRoute module="hr-leave" operation="view"><Suspense fallback={<PageSkeleton />}><LeaveApplicationList /></Suspense></PermissionRoute>} />
            <Route path="hr/leaves/balances" element={<PermissionRoute module="hr-leave" operation="view"><Suspense fallback={<PageSkeleton />}><LeaveBalanceView /></Suspense></PermissionRoute>} />
            {/* Payroll */}
            <Route path="hr/payroll" element={<PermissionRoute module="hr-payroll" operation="view"><Suspense fallback={<PageSkeleton />}><PayrollList /></Suspense></PermissionRoute>} />
            <Route path="hr/payroll/new" element={<PermissionRoute module="hr-payroll" operation="add"><Suspense fallback={<PageSkeleton />}><PayrollWizard /></Suspense></PermissionRoute>} />
            <Route path="hr/payroll/register" element={<PermissionRoute module="hr-payroll" operation="view"><Suspense fallback={<PageSkeleton />}><SalaryRegister /></Suspense></PermissionRoute>} />
            <Route path="hr/payroll/slip/:id" element={<PermissionRoute module="hr-payroll" operation="view"><Suspense fallback={<PageSkeleton />}><SalarySlipView /></Suspense></PermissionRoute>} />
            <Route path="hr/payroll/:id" element={<PermissionRoute module="hr-payroll" operation="view"><Suspense fallback={<PageSkeleton />}><PayrollRunView /></Suspense></PermissionRoute>} />
            {/* Loans */}
            <Route path="hr/loans" element={<PermissionRoute module="hr-loans" operation="view"><Suspense fallback={<PageSkeleton />}><LoanList /></Suspense></PermissionRoute>} />
            <Route path="hr/loans/:id" element={<PermissionRoute module="hr-loans" operation="view"><Suspense fallback={<PageSkeleton />}><LoanView /></Suspense></PermissionRoute>} />
            <Route path="hr/advances" element={<PermissionRoute module="hr-loans" operation="view"><Suspense fallback={<PageSkeleton />}><AdvanceList /></Suspense></PermissionRoute>} />
            {/* Bonus */}
            <Route path="hr/bonus" element={<PermissionRoute module="hr-bonus" operation="view"><Suspense fallback={<PageSkeleton />}><BonusList /></Suspense></PermissionRoute>} />
            <Route path="hr/bonus/new" element={<PermissionRoute module="hr-bonus" operation="add"><Suspense fallback={<PageSkeleton />}><BonusWizard /></Suspense></PermissionRoute>} />
            <Route path="hr/bonus/:id" element={<PermissionRoute module="hr-bonus" operation="view"><Suspense fallback={<PageSkeleton />}><BonusRunView /></Suspense></PermissionRoute>} />
            {/* Statutory */}
            <Route path="hr/statutory/pt" element={<PermissionRoute module="hr-statutory" operation="view"><Suspense fallback={<PageSkeleton />}><PtReturnList /></Suspense></PermissionRoute>} />
            <Route path="hr/statutory/pt/:id" element={<PermissionRoute module="hr-statutory" operation="view"><Suspense fallback={<PageSkeleton />}><PtReturnView /></Suspense></PermissionRoute>} />
            <Route path="hr/statutory/lwf" element={<PermissionRoute module="hr-statutory" operation="view"><Suspense fallback={<PageSkeleton />}><LwfReturn /></Suspense></PermissionRoute>} />
            <Route path="hr/statutory/el" element={<PermissionRoute module="hr-statutory" operation="view"><Suspense fallback={<PageSkeleton />}><ElEncashmentList /></Suspense></PermissionRoute>} />
            <Route path="hr/statutory/el/:id" element={<PermissionRoute module="hr-statutory" operation="view"><Suspense fallback={<PageSkeleton />}><ElEncashmentRunView /></Suspense></PermissionRoute>} />
            <Route path="hr/statutory/pf" element={<PermissionRoute module="hr-statutory" operation="view"><Suspense fallback={<PageSkeleton />}><ContributionFiling scheme="PF" /></Suspense></PermissionRoute>} />
            <Route path="hr/statutory/esi" element={<PermissionRoute module="hr-statutory" operation="view"><Suspense fallback={<PageSkeleton />}><ContributionFiling scheme="ESI" /></Suspense></PermissionRoute>} />
            {/* F&F Settlement */}
            <Route path="hr/fnf" element={<PermissionRoute module="hr-fnf" operation="view"><Suspense fallback={<PageSkeleton />}><FnfList /></Suspense></PermissionRoute>} />
            <Route path="hr/fnf/new" element={<PermissionRoute module="hr-fnf" operation="add"><Suspense fallback={<PageSkeleton />}><FnfForm /></Suspense></PermissionRoute>} />
            <Route path="hr/fnf/edit/:id" element={<PermissionRoute module="hr-fnf" operation="update"><Suspense fallback={<PageSkeleton />}><FnfForm /></Suspense></PermissionRoute>} />
            <Route path="hr/fnf/:id" element={<PermissionRoute module="hr-fnf" operation="view"><Suspense fallback={<PageSkeleton />}><FnfView /></Suspense></PermissionRoute>} />
            {/* Asset Management */}
            <Route path="assets" element={<PermissionRoute module="assets" operation="view"><Suspense fallback={<PageSkeleton />}><AssetList /></Suspense></PermissionRoute>} />
            {/* Setup before :id, or "setup" is read as an asset id. */}
            <Route path="assets/setup" element={<PermissionRoute module="asset-setup" operation="view"><Suspense fallback={<PageSkeleton />}><AssetSetup /></Suspense></PermissionRoute>} />
            {/* Transfers before assets/:id, or "transfers" is read as an asset id. */}
            <Route path="assets/disposals" element={<PermissionRoute module="asset-disposals" operation="view"><Suspense fallback={<PageSkeleton />}><AssetDisposalList /></Suspense></PermissionRoute>} />
            <Route path="assets/verification" element={<PermissionRoute module="asset-verification" operation="view"><Suspense fallback={<PageSkeleton />}><AssetVerificationList /></Suspense></PermissionRoute>} />
            <Route path="assets/verification/:id" element={<PermissionRoute module="asset-verification" operation="view"><Suspense fallback={<PageSkeleton />}><AssetVerificationView /></Suspense></PermissionRoute>} />
            <Route path="assets/transfers" element={<PermissionRoute module="asset-transfers" operation="view"><Suspense fallback={<PageSkeleton />}><AssetTransferList /></Suspense></PermissionRoute>} />
            <Route path="assets/transfers/new" element={<PermissionRoute module="asset-transfers" operation="add"><Suspense fallback={<PageSkeleton />}><AssetTransferForm /></Suspense></PermissionRoute>} />
            <Route path="assets/transfers/:id/edit" element={<PermissionRoute module="asset-transfers" operation="update"><Suspense fallback={<PageSkeleton />}><AssetTransferForm /></Suspense></PermissionRoute>} />
            <Route path="assets/transfers/:id" element={<PermissionRoute module="asset-transfers" operation="view"><Suspense fallback={<PageSkeleton />}><AssetTransferView /></Suspense></PermissionRoute>} />
            <Route path="assets/reports" element={<PermissionRoute module="asset-reports" operation="view"><Suspense fallback={<PageSkeleton />}><AssetReports /></Suspense></PermissionRoute>} />
            <Route path="assets/dashboard" element={<PermissionRoute module="asset-dashboard" operation="view"><Suspense fallback={<PageSkeleton />}><AssetDashboard /></Suspense></PermissionRoute>} />
            {/* Where a scanned QR label lands: the sticker carries the printed asset ID, not the row id. */}
            <Route path="assets/code/:code" element={<PermissionRoute module="assets" operation="view"><Suspense fallback={<PageSkeleton />}><AssetByCode /></Suspense></PermissionRoute>} />
            <Route path="assets/new" element={<PermissionRoute module="assets" operation="add"><Suspense fallback={<PageSkeleton />}><AssetForm /></Suspense></PermissionRoute>} />
            <Route path="assets/:id/edit" element={<PermissionRoute module="assets" operation="update"><Suspense fallback={<PageSkeleton />}><AssetForm /></Suspense></PermissionRoute>} />
            <Route path="assets/:id" element={<PermissionRoute module="assets" operation="view"><Suspense fallback={<PageSkeleton />}><AssetView /></Suspense></PermissionRoute>} />
            {/* Reports (lazy-loaded) */}
            <Route path="reports/list" element={<PermissionRoute module="reports" operation="view"><Suspense fallback={<Spin />}><ReportListPage /></Suspense></PermissionRoute>} />
            <Route path="reports/builder/:id" element={<PermissionRoute module="reports" operation="view"><Suspense fallback={<Spin />}><ReportBuilderPage /></Suspense></PermissionRoute>} />
            <Route path="reports/saved" element={<PermissionRoute module="reports" operation="view"><Suspense fallback={<Spin />}><SavedReportsPage /></Suspense></PermissionRoute>} />
            {/* The report runs on the costing key (API ReportSourceAccess order_profitability) */}
            <Route path="reports/order-pnl" element={<PermissionRoute module="costing" operation="view"><Suspense fallback={<Spin />}><OrderPnlPage /></Suspense></PermissionRoute>} />
            <Route path="reports/ai-chat" element={<PermissionRoute module="ai-assistant" operation="view"><Suspense fallback={<Spin />}><AiChatPage /></Suspense></PermissionRoute>} />
          </Route>

          {/* Catch-all: redirect to root (ProtectedRoute will send to login if unauthenticated) */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </LiveActivityFeedProvider>
      </BrowserRouter>
    </StoreProvider>
      </ErrorBoundary>
      </AntdApp>
  </ConfigProvider>
  );
};

function App() {
  // The outermost catch, for an error in the theme or the AntD providers themselves.
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ThemedApp />
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
