import { ScrollView, Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { ReadBox } from '@/ui/ReadBox';
import { Card, Line, Notice, kit, useCan } from '../hr/kit';
import { istTime, messageKind, messageState, type SentMessage, type WhatsAppStatus } from './logic';

const SHOWN = 100; // the server sends up to 500; the phone draws the newest 100

/** What the platform allows this franchise on WhatsApp, today's use, and the messages the shop has sent. */
export default function WhatsAppScreen() {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const can = useCan();
  const status = useQuery({
    queryKey: ['wp50', me?.userId ?? '', 'wa-status'],
    queryFn: ({ signal }) => client!.get<WhatsAppStatus>('/whatsapp/status', { signal }),
    enabled: client !== null && me !== null,
    retry: false,
  });
  const s = status.data;
  return (
    <ScrollView contentContainerStyle={kit.page}>
      <Text style={kit.title} accessibilityRole="header">
        {t('wp50.wa.title')}
      </Text>
      {status.isError ? <Notice tone="error" text={t('wp50.wa.statusFailed')} /> : null}
      {s ? (
        <Card>
          <Text style={kit.name}>{t(s.on ? 'wp50.wa.on' : 'wp50.wa.off')}</Text>
          {s.on ? (
            <Text style={kit.sub}>
              {s.dailyLimit === null
                ? t('wp50.wa.usedNoLimit', { used: s.usedToday })
                : t('wp50.wa.usedOf', { used: s.usedToday, limit: s.dailyLimit })}
            </Text>
          ) : null}
        </Card>
      ) : null}
      {s?.on && can('crm.greeting.manage') ? <History /> : null}
      {s?.on && !can('crm.greeting.manage') ? <Text style={kit.sub}>{t('wp50.wa.noHistoryRight')}</Text> : null}
    </ScrollView>
  );
}

function History() {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  return (
    <ReadBox<{ items: SentMessage[] }>
      queryKey={['wp50', me?.userId ?? '', 'wa-history']}
      client={client}
      enabled={me !== null}
      load={(c, signal) => c.get('/crm/messages', { query: { channel: 'WHATSAPP', limit: 500 }, signal })}
      deniedText={t('wp50.denied')}
      offlineText={t('wp50.offline')}
    >
      {(d) => (
        <>
          <Text style={kit.name}>{t('wp50.wa.history')}</Text>
          {d.items.length === 0 ? <Text style={kit.sub}>{t('wp50.wa.none')}</Text> : null}
          {d.items.length > SHOWN ? (
            <Text style={kit.sub}>{t('wp50.wa.more', { shown: SHOWN, total: d.items.length })}</Text>
          ) : null}
          {d.items.slice(0, SHOWN).map((m) => {
            const state = messageState(m);
            const why = m.error ?? m.suppressReason;
            return (
              <Card key={m.id}>
                <Text style={kit.name}>{m.customerName ?? '-'}</Text>
                <Text style={kit.sub}>{`${istTime(m.createdAt)} · ${m.recipient ?? '-'}`}</Text>
                <Line
                  label={`${t(`wp50.wa.kind.${messageKind(m.templateKey)}`)}${m.billNo ? ` · ${m.billNo}` : ''}`}
                  value={state ? t(`wp50.wa.state.${state}`) : m.status}
                />
                {why ? <Text style={kit.sub}>{why}</Text> : null}
              </Card>
            );
          })}
        </>
      )}
    </ReadBox>
  );
}
