import { hasPermission, hasModuleAccess } from '../utils/permissions';

/**
 * Permission Guard Component
 * Conditionally renders children based on user permissions
 * 
 * Usage:
 * <PermissionGuard module="purchase-orders" operation="add">
 *   <Button>Create PO</Button>
 * </PermissionGuard>
 */
const PermissionGuard = ({ 
  module, 
  operation, 
  fallback = null, 
  children 
}) => {
  // If only module is provided, check module access
  // If operation is also provided, check operation permission
  const hasAccess = operation 
    ? hasPermission(module, operation) 
    : hasModuleAccess(module);

  if (!hasAccess) {
    return fallback;
  }

  return children;
};

export default PermissionGuard;
