import { hasPermission } from '../../../utils/permissions';

/** RBAC module ids of the Cutting and Sewing screens. */
export const CUTTING = 'production-cutting';
export const SEWING = 'production-sewing';

/**
 * One write right of a Cutting or Sewing screen, as a plain boolean. The server checks each call again — POST is
 * add, PUT / PATCH update, DELETE delete, and an action with its own operation (a sewing plan's approve) that one —
 * so a button is offered only where the call behind it would be allowed. A record a user may not change opens
 * read-only rather than not at all.
 */
export const can = (moduleId, operation) => hasPermission(moduleId, operation) === true;

/** Whether a form may be saved: add for a new record, update for one already saved. */
export const canSave = (moduleId, isNew) => can(moduleId, isNew ? 'add' : 'update');
