import { HUBS } from '@/features/compliance/cmp-tabs';
import { COMPLIANCE_PERMS } from '@/features/accounts/compliance-api';
import { PERM } from '@/features/inventory/api';
import { SPERM } from '@/features/collections/sal-api';

describe('web parity 40: the permission codes follow the web', () => {
  it('every compliance tab has its own code, none of the two old shared ones', () => {
    expect(Object.values(COMPLIANCE_PERMS)).toEqual([
      'compliance.gst_summary.view',
      'compliance.hsn.view',
      'compliance.itc.view',
    ]);
    const perms = Object.values(HUBS).flatMap((h) => h.tabs.map((x) => x.perm));
    expect(perms).not.toContain('compliance.gst.view');
    expect(perms).not.toContain('compliance.registers.view');
  });

  it('collections and stock screens ask for the new view codes', () => {
    expect([SPERM.chequeView, SPERM.writeoffView, SPERM.settlementView]).toEqual([
      'credit.cheque.view',
      'credit.writeoff.view',
      'credit.settlement.view',
    ]);
    expect([PERM.adjustView, PERM.transferView]).toEqual([
      'inventory.adjust.view',
      'inventory.transfer.view',
    ]);
  });
});
