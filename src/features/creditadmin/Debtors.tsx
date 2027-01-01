import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { formatINR } from '@/money';
import { Chips, Field, k, Notice, useActionKey } from '../purchase/ui';
import { useSal } from '../collections/sal-hook';
import { fetchDebtors, sendReminders } from '../collections/promise-api';

const MAX = 100; // the server takes at most this many in one send

/** Everyone who owes: tick customers and send each one message with their total. */
export function Debtors() {
  const { t } = useTranslation();
  const s = useSal();
  const key = useActionKey();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [channel, setChannel] = useState<'WHATSAPP' | 'SMS'>('WHATSAPP');
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['followup', s.userId, 'debtors'],
    queryFn: ({ signal }) => fetchDebtors(s.client!, signal),
    enabled: open && s.ready,
    retry: false,
  });
  const word = term.trim().toLowerCase();
  const rows = (q.data ?? []).filter((d) => `${d.name} ${d.mobile ?? ''}`.toLowerCase().includes(word));
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX ? [...p, id] : p));

  function send() {
    setNote(null);
    void s.act(
      '',
      async () => {
        const r = await sendReminders(s.client!, picked, channel, key.keyFor(`${channel}|${picked.join()}`));
        setNote(
          [
            t('wp44.queued', { count: r.queued }),
            r.delivery?.sent ? t('wp44.sentNow', { count: r.delivery.sent }) : '',
            r.delivery?.failed ? t('wp44.failed', { count: r.delivery.failed }) : '',
            r.suppressed ? t('wp44.held', { count: r.suppressed }) : '',
            r.skipped ? t('wp44.none', { count: r.skipped }) : '',
            r.providerConfigured === false ? t('wp44.noProvider') : '',
          ]
            .filter(Boolean)
            .join(' '),
        );
      },
      () => (key.reset(), setPicked([])),
    );
  }

  return (
    <View style={k.card}>
      <Button kind="ghost" label={t('wp44.debtors')} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <>
          {note ? <Notice tone="ok" text={note} /> : null}
          {s.failure ? <Notice tone="error" text={s.failure} /> : null}
          <Field label={t('wp44.search')} value={term} onChange={setTerm} />
          <Chips
            options={[
              { value: 'WHATSAPP', label: 'WhatsApp' },
              { value: 'SMS', label: 'SMS' },
            ]}
            value={channel}
            onChange={(v) => setChannel(v as 'WHATSAPP' | 'SMS')}
          />
          {q.isError ? <Notice tone="error" text={t('wp44.listFailed')} /> : null}
          {q.data && rows.length === 0 ? <Text style={k.sub}>{t('wp44.noDebtors')}</Text> : null}
          {rows.map((d) => (
            <Button
              key={d.customerId}
              kind="ghost"
              label={`${picked.includes(d.customerId) ? '☑' : '☐'} ${d.name} · ${formatINR(d.amount)}`}
              onPress={() => toggle(d.customerId)}
            />
          ))}
          <Button
            label={t('wp44.send', { count: picked.length })}
            disabled={s.busy || picked.length === 0}
            onPress={send}
          />
        </>
      ) : null}
    </View>
  );
}
