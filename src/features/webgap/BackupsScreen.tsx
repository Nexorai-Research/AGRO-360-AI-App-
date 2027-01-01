import { ScrollView, Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/ui/Button';
import { Card, Gate, Line, Notice, isNetwork, kit, useAction, useActionKey, useCan } from '../hr/kit';
import { shortDate } from '../hr/logic';
import { StateView } from '../stock/StateView';
import { GAP_PERMS, fetchBackups, runBackup } from './api';

export default function BackupsScreen() {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const can = useCan();
  const keys = useActionKey();
  const act = useAction(keys);
  const allowed = can(GAP_PERMS.backup);
  const q = useQuery({
    queryKey: ['webgap', me?.userId ?? '', 'backups'],
    queryFn: ({ signal }) => fetchBackups(client!, signal),
    enabled: client !== null && me !== null && allowed,
    retry: (n, e) => isNetwork(e) && n < 1,
  });
  if (!allowed) return <StateView state="denied" message={t('wp62.denied')} />;
  return (
    <ScrollView contentContainerStyle={kit.page}>
      <Text style={kit.title} accessibilityRole="header">
        {t('wp62.backup.title')}
      </Text>
      <Gate query={q} denied={false} deniedText={t('wp62.denied')} offlineText={t('wp62.offline')}>
        {q.data ? (
          <>
            {!q.data.configured ? <Notice tone="warn" text={t('wp62.backup.notSetUp')} /> : null}
            {act.msg ? <Notice tone="ok" text={act.msg} /> : null}
            {act.failure ? <Notice tone="error" text={act.failure} /> : null}
            <Button
              label={t('wp62.backup.run')}
              disabled={act.busy || !q.data.configured}
              onPress={() =>
                void act.run(
                  () => runBackup(client!, keys.keyFor('backup')),
                  t('wp62.backup.done'),
                  () => void q.refetch(),
                )
              }
            />
            {q.data.items.length === 0 ? <StateView state="empty" message={t('wp62.backup.none')} /> : null}
            {q.data.items.map((b) => (
              <Card key={b.id}>
                <Text style={kit.name}>{`${shortDate(b.startedAt.slice(0, 10))} · ${b.kind}`}</Text>
                <Line label={t('wp62.backup.status')} value={b.status} />
                <Line label={t('wp62.backup.records')} value={String(b.rowCount ?? '-')} />
                <Line label={t('wp62.backup.encrypted')} value={t(b.encrypted ? 'wp62.yes' : 'wp62.no')} />
                {b.error ? <Text style={kit.sub}>{b.error}</Text> : null}
              </Card>
            ))}
          </>
        ) : null}
      </Gate>
    </ScrollView>
  );
}
