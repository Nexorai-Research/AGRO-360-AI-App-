/** The Menu tab: the same screens as the modules, grouped the way a shop owner looks for them. */
import { visibleModules, type Feature } from '@/features/home/modules';

export interface MenuRow {
  id: string;
  icon: string;
  /** Translation key of the row title. */
  title: string;
  features: Feature[];
}
export interface MenuSection {
  id: string;
  title: string;
  rows: MenuRow[];
}

const SALE = ['pos', 'offlineBills', 'invoices', 'billBooks', 'challans', 'outstanding', 'shifts', 'creditInterest', 'creditReminders', 'creditSettings', 'cheques'];
const PURCHASE = ['purchase', 'purchaseMoney', 'stkSup', 'stkGrn', 'stkBill', 'stkPay', 'purchaseBulk', 'supplierExtras'];

export function menuSections(roles: unknown[]): MenuSection[] {
  const mods = visibleModules(roles);
  const ops = mods.find((m) => m.id === 'ops')?.features ?? [];
  const pick = (keys: string[]) => ops.filter((f) => keys.includes(f.key));
  const stock = ops.filter((f) => !SALE.includes(f.key) && !PURCHASE.includes(f.key));
  const row = (id: string, icon: string): MenuRow[] =>
    mods.filter((m) => m.id === id).map((m) => ({ id, icon, title: `modules.${id}.title`, features: m.features }));
  return [
    {
      id: 'business',
      title: 'shell.business',
      rows: [
        { id: 'sale', icon: 'pricetag-outline', title: 'shell.saleGroup', features: pick(SALE) },
        { id: 'purchase', icon: 'cart-outline', title: 'shell.purchaseGroup', features: pick(PURCHASE) },
        { id: 'stock', icon: 'cube-outline', title: 'shell.stockGroup', features: stock },
        ...row('customers', 'people-outline'),
        ...row('reports', 'bar-chart-outline'),
      ],
    },
    { id: 'money', title: 'shell.money', rows: row('accounts', 'wallet-outline') },
    {
      id: 'utilities',
      title: 'shell.utilities',
      rows: [...row('ai', 'sparkles-outline'), ...row('staff', 'id-card-outline'), ...row('admin', 'shield-checkmark-outline')],
    },
    {
      id: 'others',
      title: 'shell.others',
      rows: [...row('setup', 'settings-outline'), ...row('account', 'person-circle-outline'), ...row('platform', 'globe-outline')],
    },
  ];
}
