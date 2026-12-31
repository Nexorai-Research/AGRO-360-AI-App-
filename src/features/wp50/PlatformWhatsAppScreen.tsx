import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/ui/Button';
import { colors, lineStrong, radius } from '@/ui/theme';
import { StateView } from '../stock/StateView';
import { Card, Chips, Field, Gate, Line, Notice, kit, useAction, useActionKey } from '../hr/kit';
import { parseLimit, validNumber, validSecret, type WhatsAppStatus } from './logic';

interface Franchise extends WhatsAppStatus {
  id: string;
  name: string;
}
interface Setup {
  configured: boolean;
  enabled: boolean;
  integratedNumber: string;
  secretLast4: string | null;
  serverReady: boolean;
  franchises: Franchise[];
}
interface Template {
  id: string;
  logicalKey: string;
  language: string;
  providerTemplateName: string;
  approvalStatus: string;
}

/** The platform's one MSG91 setting and the switch per franchise. Only the platform administrator; the server decides. */
export default function PlatformWhatsAppScreen() {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const allowed = !!me?.roles?.includes('platform_admin');
  const userId = me?.userId ?? '';
  const enabled = client !== null && me !== null && allowed;
  const setup = useQuery({
    queryKey: ['wp50', userId, 'platform-wa'],
    queryFn: ({ signal }) => client!.get<Setup>('/platform/comms/whatsapp', { signal }),
    enabled,
    retry: false,
  });
  const templates = useQuery({
    queryKey: ['wp50', userId, 'platform-wa-templates'],
    queryFn: ({ signal }) => client!.get<{ items: Template[] }>('/platform/comms/provider-templates', { signal }),
    enabled,
    retry: false,
  });
  if (!allowed) return <StateView state="denied" message={t('wp50.denied')} />;
  const c = setup.data;
  return (
    <ScrollView contentContainerStyle={kit.page} keyboardShouldPersistTaps="handled">
      <Text style={kit.title} accessibilityRole="header">
        {t('wp50.pwa.title')}
      </Text>
      <Text style={kit.sub}>{t('wp50.pwa.hint')}</Text>
      <Gate query={setup} denied={false} deniedText={t('wp50.denied')} offlineText={t('wp50.offline')}>
        {c ? (
          <>
            {c.serverReady ? null : <Notice tone="warn" text={t('wp50.pwa.serverOff')} />}
            <Account setup={c} onSaved={() => void setup.refetch()} />
            <Text style={kit.name}>{t('wp50.pwa.franchises')}</Text>
            {c.franchises.length === 0 ? <Text style={kit.sub}>{t('wp50.pwa.noFranchise')}</Text> : null}
            {c.franchises.map((f) => (
              <Access key={f.id} franchise={f} onSaved={() => void setup.refetch()} />
            ))}
          </>
        ) : null}
      </Gate>
      <Text style={kit.name}>{t('wp50.pwa.templates')}</Text>
      {templates.isError ? <Notice tone="error" text={t('wp50.pwa.templatesFailed')} /> : null}
      {templates.data?.items.length === 0 ? <Text style={kit.sub}>{t('wp50.pwa.noTemplates')}</Text> : null}
      {templates.data?.items.map((m) => (
        <Card key={m.id}>
          <Text style={kit.name}>{m.providerTemplateName}</Text>
          <Text style={kit.sub}>{`${m.logicalKey} · ${m.language} · ${m.approvalStatus}`}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

function Account({ setup, onSaved }: { setup: Setup; onSaved: () => void }) {
  const { t } = useTranslation();
  const { client } = useAuth();
  const key = useActionKey();
  const a = useAction(key);
  // The authkey is write-only: typed here, sent once, cleared. The server only ever returns its last four characters.
  const [secret, setSecret] = useState('');
  const [number, setNumber] = useState(setup.integratedNumber);
  const [on, setOn] = useState(setup.enabled || !setup.configured);
  const ok = validNumber(number) && validSecret(secret);
  const save = () =>
    void a.run(
      () =>
        client!.put('/platform/comms/whatsapp', {
          body: { enabled: on, integratedNumber: number.trim(), ...(secret.trim() ? { secret: secret.trim() } : {}) },
          // the fingerprint leaves the key out; typing a new one resets the action key instead
          idempotencyKey: key.keyFor(`wa|${on}|${number.trim()}`),
        }),
      t('wp50.pwa.saved'),
      () => {
        setSecret('');
        onSaved();
      },
    );
  return (
    <Card>
      <Text style={kit.name}>{t('wp50.pwa.account')}</Text>
      <Text style={kit.sub}>{t('wp50.pwa.authkey')}</Text>
      <TextInput
        value={secret}
        onChangeText={(v) => {
          key.reset();
          setSecret(v);
        }}
        accessibilityLabel={t('wp50.pwa.authkey')}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        style={s.input}
      />
      <Text style={kit.sub}>
        {setup.secretLast4 ? t('wp50.pwa.keySaved', { last4: setup.secretLast4 }) : t('wp50.pwa.keyNew')}
      </Text>
      <Field label={t('wp50.pwa.number')} value={number} onChange={setNumber} keyboard="number-pad" />
      <Chips
        label={t('wp50.pwa.send')}
        options={[
          { id: 'on', label: t('wp50.pwa.on') },
          { id: 'off', label: t('wp50.pwa.off') },
        ]}
        value={on ? 'on' : 'off'}
        onChange={(v) => setOn(v === 'on')}
      />
      {a.msg ? <Notice tone="ok" text={a.msg} /> : null}
      {a.failure ? <Notice tone="error" text={a.failure} /> : null}
      <Button label={t('wp50.pwa.save')} disabled={a.busy || !ok} onPress={save} />
    </Card>
  );
}

function Access({ franchise: f, onSaved }: { franchise: Franchise; onSaved: () => void }) {
  const { t } = useTranslation();
  const { client } = useAuth();
  const key = useActionKey();
  const a = useAction(key);
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(f.on);
  const [limit, setLimit] = useState(f.dailyLimit === null ? '' : String(f.dailyLimit));
  const [notSending, setNotSending] = useState<string | null>(null);
  const parsed = parseLimit(limit);
  const save = () => {
    setNotSending(null);
    const body = { on, dailyLimit: parsed! };
    void a.run(
      async () => {
        const r = await client!.put<{ notSending: string | null }>(`/platform/comms/whatsapp/franchises/${f.id}`, {
          body,
          idempotencyKey: key.keyFor(`${f.id}|${JSON.stringify(body)}`),
        });
        setNotSending(r.notSending);
      },
      t('wp50.pwa.savedFor', { name: f.name }),
      () => {
        setOpen(false);
        onSaved();
      },
    );
  };
  return (
    <Card>
      <Text style={kit.name}>{f.name}</Text>
      <Line label={t('wp50.pwa.whatsapp')} value={t(f.on ? 'wp50.pwa.on' : 'wp50.pwa.off')} />
      <Line label={t('wp50.pwa.limit')} value={f.dailyLimit === null ? t('wp50.pwa.noLimit') : String(f.dailyLimit)} />
      <Line label={t('wp50.pwa.used')} value={String(f.usedToday)} />
      {a.msg ? <Notice tone="ok" text={a.msg} /> : null}
      {notSending ? <Notice tone="warn" text={t('wp50.pwa.notSending', { why: notSending })} /> : null}
      {a.failure ? <Notice tone="error" text={a.failure} /> : null}
      <Button kind="ghost" label={t('wp50.pwa.change', { name: f.name })} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <>
          <Chips
            label={t('wp50.pwa.whatsapp')}
            options={[
              { id: 'on', label: t('wp50.pwa.on') },
              { id: 'off', label: t('wp50.pwa.off') },
            ]}
            value={on ? 'on' : 'off'}
            onChange={(v) => setOn(v === 'on')}
          />
          <Field
            label={t('wp50.pwa.perDay')}
            value={limit}
            onChange={setLimit}
            keyboard="number-pad"
            error={parsed === undefined ? t('wp50.pwa.badLimit') : null}
          />
          <Button label={t('wp50.pwa.save')} disabled={a.busy || parsed === undefined} onPress={save} />
        </>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: lineStrong,
    borderRadius: radius,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    color: colors.ink,
  },
});
