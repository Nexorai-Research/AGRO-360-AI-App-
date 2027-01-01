import { useState } from 'react';
import { View } from 'react-native';
import * as Print from 'expo-print';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { saveTextAndShare } from '../admin/usr-files';
import { Field, Notice, useActionKey } from '../purchase/ui';
import { useSal } from '../collections/sal-hook';
import {
  cleanRefs,
  ewayErrors,
  ewayQuery,
  fetchEinvoice,
  fetchEway,
  fetchGstRefs,
  fetchMemoHtml,
  REF_FIELDS,
  refErrors,
  safeName,
  saveGstRefs,
  type EwayForm,
  type RefForm,
} from './invoice-docs-api';

const noEway: EwayForm = { distanceKm: '', vehicleNo: '', transporterId: '', transporterName: '' };
const noRefs: RefForm = { irn: '', ackNo: '', ackDate: '', ewbNo: '', ewbDate: '', ewbValidUpto: '' };
const EWAY_FIELDS = ['distanceKm', 'vehicleNo', 'transporterId', 'transporterName'] as const;

/** A finalized bill's other papers, like the web: pesticide sale memo, the GST portal files and the numbers the portals gave back. */
export function InvoiceDocs({ id, number }: { id: string; number: string }) {
  const { t } = useTranslation();
  const s = useSal();
  const key = useActionKey();
  const [open, setOpen] = useState<'' | 'eway' | 'refs'>('');
  const [eway, setEway] = useState<EwayForm>(noEway);
  const [refs, setRefs] = useState<RefForm>(noRefs);
  const [tried, setTried] = useState(false);

  async function shareJson(name: string, body: unknown) {
    if (!(await saveTextAndShare(name, 'application/json', JSON.stringify(body, null, 2))))
      throw new Error('noSharing');
  }
  function show(what: 'eway' | 'refs') {
    setTried(false);
    setOpen(open === what ? '' : what);
  }
  function openRefs() {
    if (open === 'refs') return setOpen('');
    void s.act(
      '',
      async () => {
        const cur = await fetchGstRefs(s.client!, id);
        const next = { ...noRefs };
        for (const f of REF_FIELDS) next[f] = cur?.[f] ?? '';
        setRefs(next);
      },
      () => show('refs'),
    );
  }
  function downloadEway() {
    setTried(true);
    if (ewayErrors(eway).length > 0) return;
    void s.act('', async () =>
      shareJson(`eway-${safeName(number)}.json`, await fetchEway(s.client!, id, ewayQuery(eway))),
    );
  }
  function saveRefs() {
    setTried(true);
    if (refErrors(refs).length > 0) return;
    const body = cleanRefs(refs);
    void s.act(
      t('wp41.refsSaved'),
      () => saveGstRefs(s.client!, id, body, key.keyFor(JSON.stringify(body))),
      () => (key.reset(), setOpen('')),
    );
  }
  const ewayBad = tried ? ewayErrors(eway) : [];
  const refBad = tried ? refErrors(refs) : [];

  return (
    <View>
      {s.msg ? <Notice tone="ok" text={s.msg} /> : null}
      {s.failure ? <Notice tone="error" text={s.failure} /> : null}
      <Button
        kind="ghost"
        label={t('wp41.memo')}
        disabled={s.busy}
        onPress={() =>
          void s.act('', async () => Print.printAsync({ html: await fetchMemoHtml(s.client!, id) }))
        }
      />
      <Button
        kind="ghost"
        label={t('wp41.einvoice')}
        disabled={s.busy}
        onPress={() =>
          void s.act('', async () =>
            shareJson(`einvoice-${safeName(number)}.json`, await fetchEinvoice(s.client!, id)),
          )
        }
      />
      <Button kind="ghost" label={t('wp41.eway')} onPress={() => show('eway')} />
      <Button kind="ghost" label={t('wp41.refs')} disabled={s.busy} onPress={openRefs} />
      {open === 'eway' ? (
        <View>
          {EWAY_FIELDS.map((f) => (
            <Field
              key={f}
              label={t(`wp41.${f}`)}
              value={eway[f]}
              onChange={(v) => setEway({ ...eway, [f]: v })}
              error={ewayBad.includes(f) ? t(`wp41.bad.${f}`) : null}
            />
          ))}
          <Button label={t('wp41.download')} disabled={s.busy} onPress={downloadEway} />
        </View>
      ) : null}
      {open === 'refs' ? (
        <View>
          {REF_FIELDS.map((f) => (
            <Field
              key={f}
              label={t(`wp41.${f}`)}
              value={refs[f]}
              onChange={(v) => setRefs({ ...refs, [f]: v })}
              error={refBad.includes(f) ? t(`wp41.bad.${f}`) : null}
            />
          ))}
          <Button label={t('wp41.saveRefs')} disabled={s.busy} onPress={saveRefs} />
        </View>
      ) : null}
    </View>
  );
}
