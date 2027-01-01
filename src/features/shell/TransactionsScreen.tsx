import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '@/auth/AuthProvider';
import { errorMessage } from '@/api/errors';
import { searchCustomers } from '@/features/customers/api';
import type { CustomerSummary } from '@/features/customers/types';
import { fetchInvoices, key2, type InvoiceRow } from '@/features/pos/api-more';
import { printInvoice, shareInvoicePdf } from '@/features/pos/print';
import { formatINR } from '@/money';
import { colors, surface } from '@/ui/theme';

type Tab = 'bills' | 'parties';

const LINKS = [
  { key: 'newBill', icon: 'receipt-outline', href: '/pos', tint: colors.ctaSoft },
  { key: 'salesReport', icon: 'clipboard-outline', href: '/reports', tint: colors.brandSoft },
  { key: 'settings', icon: 'settings-outline', href: '/settings', tint: colors.brandSoft },
  { key: 'showAll', icon: 'chevron-forward-circle-outline', href: '/menu', tint: colors.brandSoft },
] as const;

/** The Home tab: latest bills or customers, shortcuts, and the button for a new sale. The server decides what may be read. */
export default function TransactionsScreen() {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const userId = me?.userId ?? '';
  const ready = client !== null && me !== null;
  const [tab, setTab] = useState<Tab>('bills');
  const [failed, setFailed] = useState<unknown>(null);

  const bills = useQuery({
    queryKey: key2(userId, 'invoices'),
    queryFn: ({ signal }) => fetchInvoices(client!, signal),
    enabled: ready && tab === 'bills',
    retry: false,
  });
  const parties = useQuery({
    queryKey: ['home', 'parties', userId],
    queryFn: ({ signal }) => searchCustomers(client!, { q: '', limit: 50, signal }),
    enabled: ready && tab === 'parties',
    retry: false,
  });
  const q = tab === 'bills' ? bills : parties;
  const error = failed ?? q.error;
  const err = error ? errorMessage(error) : null;

  const run = (job: Promise<unknown>) => {
    setFailed(null);
    job.catch(setFailed);
  };

  const tabButton = (id: Tab, label: string) => (
    <Pressable
      testID={`home-tab-${id}`}
      accessibilityRole="tab"
      accessibilityState={{ selected: tab === id }}
      onPress={() => {
        setFailed(null);
        setTab(id);
      }}
      style={[s.tab, tab === id && s.tabOn]}
    >
      <Text style={[s.tabTxt, tab === id && s.tabTxtOn]}>{label}</Text>
    </Pressable>
  );

  const iconButton = (name: 'print-outline' | 'arrow-redo-outline' | 'ellipsis-vertical', label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={s.iconBtn}>
      <Ionicons name={name} size={22} color={colors.muted} />
    </Pressable>
  );

  const bill = (i: InvoiceRow) => {
    const cancelled = i.status === 'CANCELLED';
    return (
      <View style={s.card}>
        <View style={s.between}>
          <Text style={s.name}>{i.customerName ?? t('invoices.walkIn')}</Text>
          <Text style={s.meta}>{i.number}</Text>
        </View>
        <View style={s.between}>
          <Text style={[s.tag, cancelled && s.tagOff]}>{t(cancelled ? 'shell.cancelled' : 'shell.sale')}</Text>
          <Text style={s.meta}>{i.invoiceDate}</Text>
        </View>
        <View style={s.between}>
          <View style={s.amount}>
            <Text style={s.meta}>{t('shell.total')}</Text>
            <Text style={s.money}>{formatINR(i.total)}</Text>
          </View>
          <View style={s.amount}>
            <Text style={s.meta}>{t('shell.onCredit')}</Text>
            <Text style={s.money}>{formatINR(i.creditAmount)}</Text>
          </View>
          {iconButton('print-outline', `${t('shell.print')} ${i.number}`, () => run(printInvoice(client!, i.id)))}
          {iconButton('arrow-redo-outline', `${t('shell.share')} ${i.number}`, () => run(shareInvoicePdf(client!, i.id)))}
          {iconButton('ellipsis-vertical', `${t('shell.more')} ${i.number}`, () => router.push('/invoices' as never))}
        </View>
      </View>
    );
  };

  const party = (c: CustomerSummary) => (
    <Pressable accessibilityRole="button" style={s.card} onPress={() => router.push(`/customers/${c.id}` as never)}>
      <Text style={s.name}>{c.name}</Text>
      <Text style={s.meta}>{[c.mobile, c.village].filter(Boolean).join(' · ')}</Text>
    </Pressable>
  );

  return (
    <View style={s.page}>
      <View style={s.tabs}>
        {tabButton('bills', t('shell.bills'))}
        {tabButton('parties', t('shell.parties'))}
      </View>
      <FlatList<InvoiceRow | CustomerSummary>
        data={q.data ?? []}
        keyExtractor={(x) => x.id}
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
        renderItem={({ item }) => ('number' in item ? bill(item) : party(item))}
        ListHeaderComponent={
          <View style={s.header}>
            <View style={s.card}>
              <Text style={s.name}>{t('shell.quick')}</Text>
              <View style={s.links}>
                {LINKS.map((l) => (
                  <Pressable
                    key={l.key}
                    testID={`quick-${l.key}`}
                    accessibilityRole="button"
                    accessibilityLabel={t(`shell.${l.key}`)}
                    onPress={() => router.push(l.href as never)}
                    style={s.link}
                  >
                    <View style={[s.linkIcon, { backgroundColor: l.tint }]}>
                      <Ionicons name={l.icon} size={24} color={colors.ink} />
                    </View>
                    <Text style={s.linkTxt}>{t(`shell.${l.key}`)}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            {err ? (
              <Text accessibilityRole="alert" style={s.error}>
                {t(err.key, { ...err.params, correlationId: err.params.correlationId ?? '-' })}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          q.isPending ? (
            <Text style={s.empty}>{t('common.loading')}</Text>
          ) : q.error ? (
            <View />
          ) : (
            <Text style={s.empty}>{t(tab === 'bills' ? 'shell.noBills' : 'shell.noParties')}</Text>
          )
        }
      />
      <Pressable
        testID="add-sale"
        accessibilityRole="button"
        accessibilityLabel={t('shell.addSale')}
        onPress={() => router.push('/pos' as never)}
        style={s.fab}
      >
        <Ionicons name="add-circle-outline" size={22} color="#fff" />
        <Text style={s.fabTxt}>{t('shell.addSale')}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  tabs: { flexDirection: 'row', gap: 16, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#fff' },
  tab: { flex: 1, minHeight: 44, borderRadius: 999, borderWidth: 1.5, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center' },
  tabOn: { borderColor: colors.cta, backgroundColor: colors.ctaSoft },
  tabTxt: { fontSize: 15, color: colors.muted },
  tabTxtOn: { color: colors.cta, fontWeight: '600' },
  content: { padding: 12, gap: 10, paddingBottom: 90 },
  header: { gap: 10 },
  card: { ...surface.card, padding: 16, gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 16, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  meta: { fontSize: 13, color: colors.muted },
  tag: { fontSize: 12, fontWeight: '700', color: colors.ok, backgroundColor: 'rgba(23,107,58,0.12)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  tagOff: { color: colors.danger, backgroundColor: colors.ctaSoft },
  amount: { flex: 1 },
  money: { fontSize: 15, color: colors.ink },
  iconBtn: { minWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  links: { flexDirection: 'row' },
  link: { flex: 1, alignItems: 'center', gap: 6 },
  linkIcon: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  linkTxt: { fontSize: 12, color: colors.ink, textAlign: 'center' },
  empty: { textAlign: 'center', color: colors.muted, padding: 24 },
  error: { color: colors.danger },
  fab: { position: 'absolute', bottom: 14, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingHorizontal: 26, borderRadius: 999, backgroundColor: colors.cta, elevation: 5 },
  fabTxt: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
