import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/ui/Button';
import { Chips, Field, Gate, Notice, isNetwork, kit, useAction, useActionKey, useCan } from '../hr/kit';
import { StateView } from '../stock/StateView';
import { GAP_PERMS, WEEKDAYS, fetchHrSettings, saveHrSettings, type HrSettings } from './api';

const yesNo = (t: (k: string) => string) => [
  { id: 'yes' as const, label: t('wp62.yes') },
  { id: 'no' as const, label: t('wp62.no') },
];
const whole = (s: string, min: number, max: number) =>
  /^\d{1,5}$/.test(s) && Number(s) >= min && Number(s) <= max;

function Form({ s }: { s: HrSettings }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const can = useCan();
  const qc = useQueryClient();
  const keys = useActionKey();
  const act = useAction(keys);
  const [f, setF] = useState({
    netPayFloor: s.netPayFloor,
    unpaid: s.unpaidLeaveAllowed,
    geo: s.geoCaptureAllowed,
    fence: s.geoFenceMeters === null ? '' : String(s.geoFenceMeters),
    consent: s.geoConsentText ?? '',
    close: s.autoCloseTime,
    off: s.weeklyOff,
    half: String(s.halfDayMinutes),
    absent: String(s.absentMinutes),
  });
  const ok =
    /^\d{1,12}(\.\d{1,4})?$/.test(f.netPayFloor) &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(f.close) &&
    (f.fence === '' || whole(f.fence, 10, 5000)) &&
    whole(f.half, 0, 1440) &&
    whole(f.absent, 0, 1440);

  function save() {
    const body = {
      netPayFloor: f.netPayFloor,
      unpaidLeaveAllowed: f.unpaid,
      geoCaptureAllowed: f.geo,
      geoFenceMeters: f.fence === '' ? null : Number(f.fence),
      geoConsentText: f.consent.trim() || null,
      autoCloseTime: f.close,
      weeklyOff: f.off,
      halfDayMinutes: Number(f.half),
      absentMinutes: Number(f.absent),
    };
    void act.run(
      async () => {
        await saveHrSettings(client!, body, s.version, keys.keyFor(`${s.version}|${JSON.stringify(body)}`));
        await qc.invalidateQueries({ queryKey: ['webgap', me?.userId ?? '', 'hr-settings'] });
      },
      t('wp62.saved'),
    );
  }

  return (
    <>
      <Field label={t('wp62.hr.floor')} value={f.netPayFloor} keyboard="decimal-pad" onChange={(netPayFloor) => setF({ ...f, netPayFloor })} />
      <Chips label={t('wp62.hr.unpaid')} options={yesNo(t)} value={f.unpaid ? 'yes' : 'no'} onChange={(v) => setF({ ...f, unpaid: v === 'yes' })} />
      <Chips label={t('wp62.hr.geo')} options={yesNo(t)} value={f.geo ? 'yes' : 'no'} onChange={(v) => setF({ ...f, geo: v === 'yes' })} />
      <Field label={t('wp62.hr.fence')} value={f.fence} keyboard="number-pad" onChange={(fence) => setF({ ...f, fence })} />
      <Field label={t('wp62.hr.consent')} value={f.consent} onChange={(consent) => setF({ ...f, consent })} />
      <Field label={t('wp62.hr.close')} value={f.close} onChange={(close) => setF({ ...f, close })} />
      <Text style={kit.name}>{t('wp62.hr.weeklyOff')}</Text>
      <View style={kit.row}>
        {WEEKDAYS.map((d) => (
          <Button
            key={d}
            kind={f.off.includes(d) ? 'primary' : 'ghost'}
            label={t(`wp62.day.${d}`)}
            onPress={() => setF({ ...f, off: f.off.includes(d) ? f.off.filter((x) => x !== d) : [...f.off, d] })}
          />
        ))}
      </View>
      <Field label={t('wp62.hr.half')} value={f.half} keyboard="number-pad" onChange={(half) => setF({ ...f, half })} />
      <Field label={t('wp62.hr.absent')} value={f.absent} keyboard="number-pad" onChange={(absent) => setF({ ...f, absent })} />
      {!ok ? <Notice tone="warn" text={t('wp62.hr.check')} /> : null}
      {act.msg ? <Notice tone="ok" text={act.msg} /> : null}
      {act.failure ? <Notice tone="error" text={act.failure} /> : null}
      {can(GAP_PERMS.hrWrite) ? <Button label={t('wp62.save')} disabled={act.busy || !ok} onPress={save} /> : null}
    </>
  );
}

export default function HrSettingsScreen() {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const can = useCan();
  const allowed = can(GAP_PERMS.hrRead);
  const q = useQuery({
    queryKey: ['webgap', me?.userId ?? '', 'hr-settings'],
    queryFn: ({ signal }) => fetchHrSettings(client!, signal),
    enabled: client !== null && me !== null && allowed,
    retry: (n, e) => isNetwork(e) && n < 1,
  });
  if (!allowed) return <StateView state="denied" message={t('wp62.denied')} />;
  return (
    <ScrollView contentContainerStyle={kit.page} keyboardShouldPersistTaps="handled">
      <Text style={kit.title} accessibilityRole="header">
        {t('wp62.hr.title')}
      </Text>
      <Gate query={q} denied={false} deniedText={t('wp62.denied')} offlineText={t('wp62.offline')}>
        {q.data ? <Form key={q.data.version} s={q.data} /> : null}
      </Gate>
    </ScrollView>
  );
}
