/**
 * The same groups as the web menu (apps/web main.js): each module holds the app screens that belong to it.
 * The app only organises and hides; the server still decides what a user may open (a denied screen shows its own message).
 */
export interface Feature {
  /** Key of `nav.<key>` (title) and `featureDesc.<key>` (one line). */
  key: string;
  href: string;
  icon: string;
}

export interface AppModule {
  id: string;
  icon: string;
  /** Strong colour of the module; soft tints are made from it. */
  color: string;
  features: Feature[];
  /** Shown only to a user holding one of these roles (the web's platform console). */
  roles?: string[];
}

export const MODULES: AppModule[] = [
  {
    id: 'ops',
    icon: '📦',
    color: '#0b7a75',
    features: [
      { key: 'pos', href: '/pos', icon: '🧾' },
      { key: 'offlineBills', href: '/offline-bills', icon: '📴' },
      { key: 'invoices', href: '/invoices', icon: '📄' },
      { key: 'billBooks', href: '/bill-books', icon: '📚' },
      { key: 'challans', href: '/challans', icon: '🚛' },
      { key: 'outstanding', href: '/outstanding', icon: '🏘️' },
      { key: 'shifts', href: '/shifts', icon: '⏱️' },
      { key: 'products', href: '/products', icon: '🏷️' },
      { key: 'stock', href: '/stock', icon: '📦' },
      { key: 'adjustments', href: '/adjustments', icon: '⚖️' },
      { key: 'transfers', href: '/transfers', icon: '🚚' },
      { key: 'batches', href: '/batches', icon: '🧪' },
      { key: 'stockMake', href: '/stock-make', icon: '🏗️' },
      { key: 'stockReports', href: '/stock-reports', icon: '📈' },
      { key: 'purchase', href: '/purchase', icon: '🛒' },
      { key: 'purchaseMoney', href: '/purchase-money', icon: '💸' },
      { key: 'cheques', href: '/cheques', icon: '🧾' },
      { key: 'creditInterest', href: '/credit-interest', icon: '📈' },
      { key: 'creditReminders', href: '/credit-reminders', icon: '🔔' },
      { key: 'creditSettings', href: '/credit-settings', icon: '⚙️' },
      { key: 'safety', href: '/recalls-safety', icon: '⚠️' },
      { key: 'stkCounts', href: '/inventory-counts', icon: '🧮' },
      { key: 'stkLedger', href: '/inventory-ledger', icon: '📒' },
      { key: 'stkOpening', href: '/inventory-opening', icon: '📥' },
      { key: 'stkExpiry', href: '/inventory-expiry', icon: '⏳' },
      { key: 'stkReorder', href: '/inventory-reorder', icon: '🔔' },
      { key: 'stkWriteOff', href: '/inventory-write-off', icon: '🗑️' },
      { key: 'stkSup', href: '/purchase-suppliers', icon: '🏭' },
      { key: 'stkGrn', href: '/purchase-receipts', icon: '📦' },
      { key: 'stkBill', href: '/purchase-bills', icon: '🧾' },
      { key: 'stkPay', href: '/pay-supplier', icon: '💸' },
      { key: 'purchaseBulk', href: '/purchase-bulk', icon: '📑' },
      { key: 'supplierExtras', href: '/supplier-extras', icon: '📨' },
    ],
  },
  {
    id: 'customers',
    icon: '🌾',
    color: '#1565a8',
    features: [
      { key: 'customers', href: '/customers', icon: '👨‍🌾' },
      { key: 'collections', href: '/collections', icon: '💰' },
      { key: 'followup', href: '/collections/follow-up', icon: '📞' },
      { key: 'complaints', href: '/complaints', icon: '💬' },
      { key: 'credit', href: '/customer-credit', icon: '💳' },
      { key: 'desk', href: '/collections/desk', icon: '📞' },
      { key: 'crmTools', href: '/crm/tools', icon: '🧰' },
      { key: 'crmVillages', href: '/crm/villages', icon: '🗺️' },
      { key: 'crmEngagement', href: '/crm/engagement', icon: '💬' },
      { key: 'complaintInsights', href: '/complaints/insights', icon: '📊' },
      { key: 'whatsappLog', href: '/whatsapp', icon: '🟢' },
    ],
  },
  {
    id: 'accounts',
    icon: '💳',
    color: '#7b3fa0',
    features: [
      { key: 'accounts', href: '/accounts', icon: '📒' },
      { key: 'statements', href: '/statements', icon: '📑' },
      { key: 'compliance', href: '/compliance', icon: '✅' },
      { key: 'receipts', href: '/receipts', icon: '💵' },
      { key: 'taxRecords', href: '/tax-records', icon: '🧮' },
      { key: 'finVouchers', href: '/finance-vouchers', icon: '🧾' },
      { key: 'finChart', href: '/finance-chart', icon: '📒' },
      { key: 'finExpenses', href: '/finance-expenses', icon: '💸' },
      { key: 'finBank', href: '/finance-bank', icon: '🏦' },
      { key: 'finPetty', href: '/finance-petty', icon: '👛' },
      { key: 'finControl', href: '/finance-control', icon: '🔒' },
      { key: 'finSettings', href: '/fin-settings', icon: '⚙️' },
      { key: 'finOpening', href: '/fin-opening', icon: '🚪' },
      { key: 'finYearEnd', href: '/fin-year-end', icon: '📆' },
      { key: 'finExport', href: '/fin-export', icon: '📤' },
      { key: 'finInter', href: '/fin-inter', icon: '🔁' },
      { key: 'finTemplates', href: '/fin-templates', icon: '🗓️' },
    ],
  },
  {
    id: 'reports',
    icon: '📊',
    color: '#0e8f7a',
    features: [
      { key: 'reports', href: '/reports', icon: '📊' },
      { key: 'reportsMore', href: '/reports-more', icon: '📑' },
      { key: 'reportsBooks', href: '/reports-books', icon: '📚' },
      { key: 'dashboards', href: '/dashboards', icon: '📉' },
      { key: 'gstr1', href: '/gstr1', icon: '🧾' },
      { key: 'gstCalc', href: '/gst-calculator', icon: '🧮' },
      { key: 'dailyTx', href: '/daily-transactions', icon: '🗒️' },
      { key: 'ownerDaily', href: '/owner-daily', icon: '📨' },
      { key: 'agriRegisters', href: '/agri-registers', icon: '🌱' },
      { key: 'stkValuation', href: '/inventory-valuation', icon: '💰' },
      { key: 'stkRep', href: '/purchase-reports', icon: '📊' },
    ],
  },
  {
    id: 'ai',
    icon: '🤖',
    color: '#4f46b8',
    features: [
      { key: 'assistant', href: '/assistant', icon: '💬' },
      { key: 'aiDigest', href: '/ai-digest', icon: '🔔' },
      { key: 'aiRecs', href: '/ai-recommendations', icon: '✅' },
      { key: 'aiReorder', href: '/ai-reorder', icon: '🛒' },
      { key: 'aiForecast', href: '/ai-forecast', icon: '📈' },
      { key: 'aiSeason', href: '/ai-season', icon: '🌾' },
      { key: 'aiExpiry', href: '/ai-expiry', icon: '⏳' },
      { key: 'aiSupplierPrices', href: '/ai-supplier-prices', icon: '🏭' },
      { key: 'aiScenario', href: '/ai-scenario', icon: '🧮' },
      { key: 'aiAccuracy', href: '/ai-accuracy', icon: '🎯' },
      { key: 'aiProductCheck', href: '/ai-product-check', icon: '🔎' },
      { key: 'aiCustomers', href: '/ai-customers', icon: '👥' },
      { key: 'aiCash', href: '/ai-cashflow', icon: '💵' },
      { key: 'aiPricing', href: '/ai-pricing', icon: '🏷️' },
      { key: 'aiMarketing', href: '/ai-marketing', icon: '✉️' },
      { key: 'aiCropDoctor', href: '/ai-crop-doctor', icon: '🌱' },
      { key: 'aiAdvisory', href: '/ai-advisory', icon: '📋' },
      { key: 'aiWeather', href: '/ai-weather', icon: '⛅' },
    ],
  },
  {
    id: 'staff',
    icon: '👥',
    color: '#b8860b',
    features: [
      { key: 'attendance', href: '/attendance', icon: '📍' },
      { key: 'leave', href: '/leave', icon: '🏖️' },
      { key: 'payslips', href: '/payslips', icon: '💵' },
      { key: 'visits', href: '/visits', icon: '🗺️' },
      { key: 'advances', href: '/advances', icon: '🏦' },
      { key: 'staff', href: '/staff', icon: '👥' },
      { key: 'attendanceRegister', href: '/attendance-register', icon: '🗓️' },
      { key: 'payroll', href: '/payroll', icon: '🧮' },
      { key: 'salarySetup', href: '/salary-setup', icon: '💼' },
      { key: 'advanceDesk', href: '/advance-desk', icon: '🏧' },
      { key: 'fieldReview', href: '/field-review', icon: '🚜' },
      { key: 'incentives', href: '/incentives', icon: '🎯' },
      { key: 'hrSettings', href: '/hr-settings', icon: '⚙️' },
    ],
  },
  {
    id: 'admin',
    icon: '🛡️',
    color: '#073b4c',
    features: [
      { key: 'users', href: '/users', icon: '🧑‍💼' },
      { key: 'roles', href: '/roles', icon: '🔑' },
      { key: 'userAccess', href: '/user-access', icon: '🎚️' },
      { key: 'audit', href: '/audit', icon: '🔍' },
      { key: 'documents', href: '/documents', icon: '📁' },
      { key: 'security', href: '/security', icon: '🛡️' },
      { key: 'userSecurity', href: '/user-security', icon: '🔓' },
      { key: 'userCredentials', href: '/user-credentials', icon: '🔐' },
      { key: 'observability', href: '/observability', icon: '📡' },
      { key: 'syncDesk', href: '/sync-desk', icon: '🔄' },
      { key: 'backups', href: '/backups', icon: '💾' },
    ],
  },
  {
    id: 'platform',
    icon: '🌐',
    color: '#5b2a86',
    roles: ['platform_admin', 'platform_support'],
    features: [
      { key: 'platformDashboard', href: '/platform-dashboard', icon: '📊' },
      { key: 'platformFranchises', href: '/platform-franchises', icon: '🏪' },
      { key: 'platformPlans', href: '/platform-plans', icon: '📦' },
      { key: 'franchiseAccess', href: '/franchise-access', icon: '🎚️' },
      { key: 'platformAudit', href: '/platform-audit', icon: '🔍' },
      { key: 'platformObservability', href: '/platform-observability', icon: '📡' },
      { key: 'platformWhatsapp', href: '/platform-whatsapp', icon: '🟢' },
    ],
  },
  {
    id: 'setup',
    icon: '⚙️',
    color: '#3d6b73',
    features: [
      { key: 'shopSetup', href: '/shop-setup', icon: '🏪' },
      { key: 'setupBranches', href: '/setup-branches', icon: '🏬' },
      { key: 'setupWarehouses', href: '/setup-warehouses', icon: '🏭' },
      { key: 'setupYears', href: '/setup-years', icon: '📅' },
      { key: 'setupTax', href: '/setup-tax', icon: '🧾' },
      { key: 'setupNumbering', href: '/setup-numbering', icon: '🔢' },
      { key: 'setupPrint', href: '/setup-print', icon: '🖨️' },
      { key: 'settings', href: '/settings', icon: '⚙️' },
      { key: 'importHistory', href: '/import-history', icon: '📥' },
      { key: 'configuration', href: '/configuration', icon: '🧩' },
      { key: 'settingsEdit', href: '/settings-edit', icon: '⚙️' },
      { key: 'licences', href: '/licences', icon: '📜' },
      { key: 'stkCat', href: '/catalogue-categories', icon: '🗂️' },
      { key: 'stkBrand', href: '/catalogue-brands', icon: '🏷️' },
      { key: 'stkUnits', href: '/catalogue-units', icon: '⚖️' },
      { key: 'stkPrice', href: '/price-lists', icon: '💲' },
      { key: 'stkHsn', href: '/catalogue-hsn', icon: '🧾' },
    ],
  },
  {
    id: 'account',
    icon: '👤',
    color: '#8a3f8f',
    features: [
      { key: 'account', href: '/account', icon: '👤' },
      { key: 'devices', href: '/devices', icon: '📱' },
    ],
  },
];

export const findModule = (id: string | undefined) => MODULES.find((m) => m.id === id);

/** The modules a user with these roles sees: a module tied to roles (the platform console) only for those roles. */
export const visibleModules = (roles: unknown[]) =>
  MODULES.filter((m) => !m.roles || m.roles.some((r) => roles.includes(r)));

/** Where a tap on a module card goes: a module with one screen opens it directly (like the web menu), others open their feature list. */
export const moduleTarget = (m: AppModule): string => {
  const [only] = m.features;
  return only && m.features.length === 1 ? only.href : `/module/${m.id}`;
};

/** A soft background made from the module colour (hex + alpha). */
export const tint = (hex: string, alpha = '1A') => `${hex}${alpha}`;
