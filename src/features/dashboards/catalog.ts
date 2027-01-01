// Which dashboards there are and who sees each: the permission that opens the web's screen (main.js) and, where the tab has its own rule, that too.
import * as admin from './load-admin';
import * as cust from './load-cust';
import * as office from './load-office';
import * as ops from './load-ops';
import type { Ctx } from './ctx';
import type { Dash } from './types';

type Can = (p: string) => boolean;
export interface DashboardDef {
  id: string;
  can: (can: Can) => boolean;
  load: (c: Ctx) => Promise<Dash>;
}
const needs =
  (...all: string[]) =>
  (can: Can) =>
    all.every(can);

export const DASHBOARDS: DashboardDef[] = [
  { id: 'sales', can: needs('sales.view', 'reports.sales'), load: ops.sales },
  { id: 'purchase', can: needs('purchase.view'), load: ops.purchase },
  { id: 'inventory', can: needs('inventory.view'), load: ops.inventory },
  { id: 'products', can: needs('product.view'), load: ops.products },
  { id: 'customers', can: needs('customer.view'), load: cust.customers },
  { id: 'collections', can: needs('reports.receivables'), load: cust.collections },
  { id: 'finance', can: needs('finance.account.view'), load: office.finance },
  { id: 'staff', can: (can) => can('hr.employee.manage') || can('hr.attendance.view'), load: office.staff },
  { id: 'compliance', can: needs('compliance.dashboard.view'), load: office.compliance },
  { id: 'ai', can: needs('ai.assistant.use'), load: office.ai },
  { id: 'complaints', can: needs('crm.complaint.view'), load: cust.complaints },
  { id: 'territories', can: needs('territory.view'), load: cust.territories },
  { id: 'customerTools', can: needs('customer.tools.view'), load: cust.customerTools },
  { id: 'engagement', can: needs('crm.engagement.view'), load: cust.engagement },
  { id: 'users', can: needs('identity.user.manage'), load: admin.users },
  { id: 'roles', can: needs('identity.role.manage'), load: admin.roles },
  { id: 'security', can: needs('identity.security.manage'), load: admin.security },
  { id: 'audit', can: needs('identity.security.manage'), load: admin.audit },
  { id: 'imports', can: needs('product.import'), load: ops.imports },
  { id: 'settings', can: needs('org.config.view'), load: admin.settings },
  { id: 'configuration', can: needs('org.settings.manage'), load: admin.configuration },
  { id: 'account', can: () => true, load: admin.account },
];
