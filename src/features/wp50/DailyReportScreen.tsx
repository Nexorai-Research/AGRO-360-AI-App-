import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/ui/Button';
import { StateView } from '../stock/StateView';
import { todayIST } from '../collections/receipt';
import { Card, Field, Notice, kit, useAction, useActionKey, useCan, useFailureText } from '../hr/kit';
import { validDay } from '../stk/kit';
import type { WhatsAppStatus } from './logic';

interface Sent {
  message: { status: string; duplicate?: boolean; reason?: string | null };
  providerConfigured: boolean;
  delivery: { sent?: number } | null;
}
interface Person {
  id: string;
  name: string;
  mobile?: string | null;
}

/** The day's figures exactly as the WhatsApp message carries them, and a send to one customer record. */
export default function DailyReportScreen() {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const can = useCan();
  const failText = useFailureText();
  const userId = me?.userId ?? '';
  const [day, setDay] = useState(todayIST());
  const [shown, setShown] = useState<string | null>(null);
  const allowed = can('reports.financial');
  const ready = client !== null && me !== null && allowed;
  const report = useQuery({
    queryKey: ['wp50', userId, 'owner-daily', shown],
    queryFn: ({ signal }) => client!.get<{ text: string }>('/reports/owner-daily', { query: { date: shown! }, signal }),
    enabled: ready && shown !== null,
    retry: false,
  });
  const wa = useQuery({
    queryKey: ['wp50', userId, 'wa-status'],
    queryFn: ({ signal }) => client!.get<WhatsAppStatus>('/whatsapp/status', { signal }),
    enabled: ready,
    retry: false,
  });
  if (!allowed) return <StateView state="denied" message={t('wp50.denied')} />;
  const good = validDay(day);
  return (
    <ScrollView contentContainerStyle={kit.page} keyboardShouldPersistTaps="handled">
      <Text style={kit.title} accessibilityRole="header">
        {t('wp50.daily.title')}
      </Text>
      <Field
        label={t('wp50.date')}
        value={day}
        onChange={(v) => {
          setDay(v);
          setShown(null);
        }}
        placeholder="YYYY-MM-DD"
      />
      <Button label={t('wp50.daily.show')} disabled={!good} onPress={() => setShown(day.trim())} />
      {report.isError ? <Notice tone="error" text={failText(report.error)} /> : null}
      {shown && report.data ? (
        <Card>
          <Text style={kit.name}>{report.data.text}</Text>
        </Card>
      ) : null}
      {wa.data?.on ? <Send key={day} day={day.trim()} valid={good} /> : null}
    </ScrollView>
  );
}

function Send({ day, valid }: { day: string; valid: boolean }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const key = useActionKey();
  const a = useAction(key);
  const [term, setTerm] = useState('');
  const [to, setTo] = useState<Person | null>(null);
  const [note, setNote] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null);
  const q = useQuery({
    queryKey: ['wp50', me?.userId ?? '', 'recipients', term.trim()],
    queryFn: ({ signal }) =>
      client!.get<{ items: Person[] }>('/customers', {
        query: { status: 'ACTIVE', q: term.trim(), limit: 10 },
        signal,
      }),
    enabled: client !== null && term.trim().length >= 2,
    retry: false,
  });
  const send = () => {
    setNote(null);
    void a.run(async () => {
      const r = await client!.post<Sent>('/reports/owner-daily/send', {
        body: { customerId: to!.id, date: day },
        idempotencyKey: key.keyFor(`${to!.id}|${day}`),
      });
      const m = r.message;
      if (m.duplicate) setNote({ tone: 'warn', text: t('wp50.daily.already') });
      else if (m.status !== 'QUEUED')
        setNote({
          tone: 'error',
          text: t('wp50.daily.notSent', { why: (m.reason ?? m.status).replace(/_/g, ' ').toLowerCase() }),
        });
      else {
        const k = !r.providerConfigured ? 'noProvider' : r.delivery?.sent ? 'sent' : 'queued';
        setNote({ tone: 'ok', text: t(`wp50.daily.${k}`) });
      }
    }, '');
  };
  return (
    <Card>
      <Text style={kit.name}>{t('wp50.daily.sendTitle')}</Text>
      <Text style={kit.sub}>{t('wp50.daily.sendHint')}</Text>
      <Field label={t('wp50.daily.search')} value={term} onChange={setTerm} />
      {q.isError ? <Notice tone="error" text={t('wp50.daily.listFailed')} /> : null}
      {q.data?.items.length === 0 ? <Text style={kit.sub}>{t('wp50.daily.noCustomer')}</Text> : null}
      {q.data?.items.map((c) => (
        <Button
          key={c.id}
          kind="ghost"
          label={`${to?.id === c.id ? '☑' : '☐'} ${c.name} · ${c.mobile ?? '-'}`}
          onPress={() => {
            setNote(null);
            setTo(c);
          }}
        />
      ))}
      {to ? <Text style={kit.sub}>{t('wp50.daily.to', { name: to.name })}</Text> : null}
      {note ? <Notice tone={note.tone} text={note.text} /> : null}
      {a.failure ? <Notice tone="error" text={a.failure} /> : null}
      <Button label={t('wp50.daily.send')} disabled={a.busy || !to || !valid} onPress={send} />
    </Card>
  );
}
