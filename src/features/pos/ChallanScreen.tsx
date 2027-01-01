import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import * as Print from 'expo-print';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { StateView } from '../stock/StateView';
import { Gate, retryNetworkOnce } from '../purchase/Gate';
import { Chips, Field, Notice, k, useActionKey } from '../purchase/ui';
import { useSal } from '../collections/sal-hook';
import {
  canDeliver,
  canReturn,
  challanBody,
  fetchChallans,
  fetchFinalBills,
  fetchGatePassHtml,
  reasonOk,
  type NewChallan,
} from './challans';
import { Missing, useFieldRules } from '../adm/fieldcfg';

const empty: NewChallan = { sourceId: '', vehicleNo: '', driverName: '', transporter: '', note: '' };

/** Gate passes (delivery challans), like the web's Sales tab: make one from a bill, mark it delivered, returned or cancelled, print it. */
export default function ChallanScreen() {
  const { t } = useTranslation();
  const s = useSal();
  const key = useActionKey();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<NewChallan>(empty);
  const [open, setOpen] = useState<{ id: string; what: 'deliver' | 'return' | 'cancel' } | null>(null);
  const [text, setText] = useState('');
  const work = s.can('sales.pos.use');
  const fc = useFieldRules(adding ? 'gate_passes.create' : null);
  const missing = fc.missing(
    { driverName: form.driverName, transporter: form.transporter, note: form.note },
    { driverName: t('wp52.challan.driver'), transporter: t('wp52.challan.transporter'), note: t('wp52.challan.note') },
  );

  const list = useQuery({
    queryKey: ['sal', s.userId, 'challans'],
    queryFn: ({ signal }) => fetchChallans(s.client!, signal),
    enabled: s.ready && s.can('sales.view'),
    retry: retryNetworkOnce,
  });
  const bills = useQuery({
    queryKey: ['sal', s.userId, 'challan-bills'],
    queryFn: ({ signal }) => fetchFinalBills(s.client!, signal),
    enabled: s.ready && adding && work,
    retry: retryNetworkOnce,
  });

  if (!s.can('sales.view')) return <StateView state="denied" message={t('wp52.challan.denied')} />;

  function send(done: string, path: string, body: Record<string, string>) {
    void s.act(
      done,
      () => s.client!.post(path, { body, idempotencyKey: key.keyFor(path + JSON.stringify(body)) }),
      () => (key.reset(), setOpen(null), setText(''), setAdding(false), setForm(empty)),
    );
  }
  function pick(id: string, what: 'deliver' | 'return' | 'cancel') {
    setText('');
    setOpen({ id, what });
  }
  const made = challanBody(form);
  const body = made ? fc.strip(made) : made;
  const set = (f: keyof NewChallan) => (v: string) => setForm((x) => ({ ...x, [f]: v }));

  return (
    <ScrollView contentContainerStyle={k.page} keyboardShouldPersistTaps="handled">
      <Text style={k.title}>{t('wp52.challan.title')}</Text>
      {s.msg ? <Notice tone="ok" text={s.msg} /> : null}
      {s.failure ? <Notice tone="error" text={s.failure} /> : null}
      {work ? <Button label={t('wp52.challan.new')} onPress={() => setAdding((v) => !v)} /> : null}
      {adding ? (
        <View style={k.card}>
          <Text style={k.sub}>{t('wp52.challan.intro')}</Text>
          <Gate q={bills} ns="wp52.challan" emptyKey="wp52.challan.noBills" isEmpty={bills.data?.length === 0}>
            <Chips
              options={(bills.data ?? []).map((b) => ({
                value: b.id,
                label: `${b.number} - ${b.customerName ?? t('wp52.walkIn')}`,
              }))}
              value={form.sourceId}
              onChange={set('sourceId')}
            />
          </Gate>
          <Field label={t('wp52.challan.vehicle')} value={form.vehicleNo} onChange={set('vehicleNo')} />
          {fc.wrap('driverName', t('wp52.challan.driver'), (label) => (
            <Field label={label} value={form.driverName} onChange={set('driverName')} />
          ))}
          {fc.wrap('transporter', t('wp52.challan.transporter'), (label) => (
            <Field label={label} value={form.transporter} onChange={set('transporter')} />
          ))}
          {fc.wrap('note', t('wp52.challan.note'), (label) => (
            <Field label={label} value={form.note} onChange={set('note')} />
          ))}
          <Missing names={missing} />
          <Button
            label={t('wp52.challan.make')}
            disabled={s.busy || !body || missing.length > 0}
            onPress={() => send(t('wp52.challan.made'), '/sales/challans', body!)}
          />
        </View>
      ) : null}
      <Gate q={list} ns="wp52.challan" emptyKey="wp52.challan.empty" isEmpty={list.data?.length === 0}>
        {(list.data ?? []).map((c) => (
          <View key={c.id} style={k.card}>
            <Text style={k.name}>
              {c.number} · {t(`wp52.challan.status.${c.status}`)}
            </Text>
            <Text style={k.sub}>
              {[c.dispatchedAt.slice(0, 10), c.vehicleNo, c.driverName, c.transporter].filter(Boolean).join(' · ')}
            </Text>
            <Button
              kind="ghost"
              label={t('wp52.challan.print', { number: c.number })}
              disabled={s.busy}
              onPress={() =>
                void s.act('', async () => Print.printAsync({ html: await fetchGatePassHtml(s.client!, c.id) }))
              }
            />
            {work && canDeliver(c) ? (
              <>
                <Button
                  kind="ghost"
                  label={t('wp52.challan.deliver', { number: c.number })}
                  onPress={() => pick(c.id, 'deliver')}
                />
                <Button
                  kind="ghost"
                  label={t('wp52.challan.cancel', { number: c.number })}
                  onPress={() => pick(c.id, 'cancel')}
                />
              </>
            ) : null}
            {work && canReturn(c) ? (
              <Button
                kind="ghost"
                label={t('wp52.challan.return', { number: c.number })}
                onPress={() => pick(c.id, 'return')}
              />
            ) : null}
            {open?.id === c.id && open.what === 'deliver' ? (
              <>
                <Field label={t('wp52.challan.receivedBy')} value={text} onChange={setText} />
                <Button
                  label={t('wp52.challan.saveDelivered')}
                  disabled={s.busy || !text.trim()}
                  onPress={() =>
                    send(t('wp52.challan.delivered'), `/sales/challans/${c.id}/deliver`, {
                      receivedByName: text.trim(),
                    })
                  }
                />
              </>
            ) : null}
            {open?.id === c.id && open.what === 'return' ? (
              <>
                <Field label={t('wp52.challan.reason')} value={text} onChange={setText} />
                <Button
                  label={t('wp52.challan.saveReturned')}
                  disabled={s.busy || !reasonOk(text)}
                  onPress={() =>
                    send(t('wp52.challan.returned'), `/sales/challans/${c.id}/return`, { reason: text.trim() })
                  }
                />
              </>
            ) : null}
            {open?.id === c.id && open.what === 'cancel' ? (
              <>
                <Text style={k.warn}>{t('wp52.challan.cancelAsk')}</Text>
                <Button
                  label={t('wp52.challan.confirmCancel')}
                  disabled={s.busy}
                  onPress={() => send(t('wp52.challan.cancelled'), `/sales/challans/${c.id}/cancel`, {})}
                />
              </>
            ) : null}
          </View>
        ))}
      </Gate>
    </ScrollView>
  );
}
