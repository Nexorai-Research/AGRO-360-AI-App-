import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@/api/errors';
import { dec, formatINR } from '@/money';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';
import { Card, Field, Line, Notice, kit, useActionKey, useFailureText } from '../hr/kit';
import { shortDate } from '../hr/logic';
import { clearSession, fetchHome, loadSession, portalCall, saveSession, type PortalHome } from './api';

export default function PortalScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keys = useActionKey();
  const failText = useFailureText();
  const [token, setToken] = useState<string | null>(null);
  const [home, setHome] = useState<PortalHome | null>(null);
  const [shop, setShop] = useState('');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const say = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.code === 'PORTAL_AUTH_FAILED') return t('wp63.wrongCode');
      if (e instanceof ApiError && e.code === 'UPI_NOT_AVAILABLE') return t('wp63.noUpi');
      return failText(e);
    },
    // failText is a new function on every draw; the language is what changes its answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t],
  );

  const open = useCallback(
    async (session: string) => {
      setBusy(true);
      setFailure(null);
      try {
        setHome(await fetchHome(session));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          await clearSession();
          setToken(null);
          setSent(false);
          setFailure(t('wp63.signInAgain'));
        } else setFailure(say(e));
      } finally {
        setBusy(false);
      }
    },
    [say, t],
  );

  useEffect(() => {
    void loadSession().then((s) => {
      if (!s) return;
      setToken(s);
      void open(s);
    });
  }, [open]);

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    setNote(null);
    try {
      await fn();
    } catch (e) {
      setFailure(say(e));
    } finally {
      setBusy(false);
    }
  }

  const who = { franchiseCode: shop.trim(), mobile: mobile.trim() };
  const askCode = () =>
    run(async () => {
      await portalCall('POST', '/portal/auth/otp', {
        body: who,
        idempotencyKey: keys.keyFor(`otp|${who.franchiseCode}|${who.mobile}`),
      });
      keys.reset();
      setSent(true);
      setNote(t('wp63.codeSent'));
    });
  const signIn = () =>
    run(async () => {
      const r = await portalCall<{ token: string }>('POST', '/portal/auth/verify', {
        body: { ...who, code: code.trim() },
        idempotencyKey: keys.keyFor(`verify|${who.franchiseCode}|${who.mobile}|${code.trim()}`),
      });
      keys.reset();
      await saveSession(r.token);
      setToken(r.token);
      setCode('');
      setHome(await fetchHome(r.token));
    });
  const pay = () =>
    run(async () => {
      const r = await portalCall<{ link: string }>('GET', '/portal/me/pay-link', { token });
      // only a UPI link may be opened from here
      if (!r.link.startsWith('upi://pay?')) throw new ApiError(0, { title: 'UPI_NOT_AVAILABLE' });
      await Linking.openURL(r.link).catch(() => setNote(t('wp63.noUpiApp')));
    });
  async function signOut() {
    const session = token;
    setToken(null);
    setHome(null);
    setSent(false);
    await clearSession();
    if (session) {
      await portalCall('POST', '/portal/auth/logout', {
        token: session,
        idempotencyKey: keys.keyFor('logout'),
      }).catch(() => undefined);
    }
    keys.reset();
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[kit.page, { flexGrow: 1, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={kit.title} accessibilityRole="header">
        {t('wp63.title')}
      </Text>
      {failure ? <Notice tone="error" text={failure} /> : null}
      {note ? <Notice tone="ok" text={note} /> : null}

      {!token ? (
        <>
          <Text style={kit.sub}>{t('wp63.intro')}</Text>
          <Field label={t('wp63.shop')} value={shop} onChange={(v) => (setShop(v), setSent(false))} />
          <Field
            label={t('wp63.mobile')}
            value={mobile}
            keyboard="number-pad"
            onChange={(v) => (setMobile(v), setSent(false))}
          />
          {sent ? <Field label={t('wp63.code')} value={code} keyboard="number-pad" onChange={setCode} /> : null}
          <Button
            label={t(sent ? 'wp63.signIn' : 'wp63.send')}
            disabled={
              busy || !shop.trim() || !/^\d{10}$/.test(mobile.trim()) || (sent && !/^\d{6}$/.test(code.trim()))
            }
            onPress={() => void (sent ? signIn() : askCode())}
          />
          <Button kind="ghost" label={t('wp63.staff')} onPress={() => router.replace('/login')} />
        </>
      ) : (
        <>
          {home ? (
            <>
              <Card>
                <Text style={kit.name}>{home.me.name}</Text>
                <Text style={kit.sub}>{[home.me.code, home.me.shop].filter(Boolean).join(' · ')}</Text>
              </Card>
              <Card>
                <Line label={t('wp63.dues')} value={formatINR(home.due.outstanding)} strong />
                {dec(home.due.outstanding).gt(0) ? (
                  <Button label={t('wp63.pay')} disabled={busy} onPress={() => void pay()} />
                ) : null}
              </Card>
              <Card>
                <Line label={t('wp63.points')} value={String(home.loyalty.points)} />
                {home.loyalty.tier ? <Line label={t('wp63.tier')} value={home.loyalty.tier.name} /> : null}
              </Card>
              <Text style={kit.name}>{t('wp63.crops')}</Text>
              {home.crops.items.length === 0 ? <Text style={kit.sub}>{t('wp63.noCrops')}</Text> : null}
              {home.crops.items.map((c, i) => (
                <Card key={`${c.cropName}-${i}`}>
                  <Text style={kit.name}>{c.cropName}</Text>
                  <Text style={kit.sub}>
                    {[c.stage, c.expectedHarvestDate ? shortDate(c.expectedHarvestDate) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </Card>
              ))}
              <Text style={kit.name}>{t('wp63.purchases')}</Text>
              {home.invoices.items.length === 0 ? <Text style={kit.sub}>{t('wp63.noPurchases')}</Text> : null}
              {home.invoices.items.map((r, i) => (
                <Card key={`${r.number}-${i}`}>
                  <Text style={kit.name}>{r.sku_name}</Text>
                  <Text style={kit.sub}>{[r.number, shortDate(r.d)].join(' · ')}</Text>
                  <Line label={t('wp63.amount')} value={formatINR(r.line_total)} />
                </Card>
              ))}
            </>
          ) : (
            <Button label={t('wp63.retry')} disabled={busy} onPress={() => void open(token)} />
          )}
          <Button kind="ghost" label={t('wp63.signOut')} onPress={() => void signOut()} />
        </>
      )}
    </ScrollView>
  );
}
