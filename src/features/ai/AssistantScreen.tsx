import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { currentLanguage, setLanguage } from '@/i18n';
import { Button } from '@/ui/Button';
import { colors, radius } from '@/ui/theme';
import type { ApiClient } from '@/api/client';
import { ApiError } from '@/api/errors';
import { newId } from '@/device';
import { Notice, k, useErrorText } from '../purchase/ui';
import { askAssistant, type Block, type ChatMessage } from './api';
import { classifyReply, makeTools, runToolUses } from './tools';
import { writeByProposal, type CardEnd, type ProposalAction, type WriteOutcome } from './proposals';

/** The server's proposal lifetime. The server's clock decides; this only ends the card. */
const MAX_CARD_LIFE = 10 * 60_000;

/** At most this many model calls for one question: a model that keeps asking for tools is stopped. */
export const MAX_STEPS = 8;

interface Line {
  id: number;
  who: 'me' | 'bot';
  text: string;
}
interface Ask {
  title: string;
  rows: [string, string][];
  yes: string;
  no: string;
  answer: (yes: boolean) => void;
}

const textOf = (content: Block[]) =>
  content
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => String(b.text).trim())
    .filter(Boolean)
    .join('\n');

/** India date today, YYYY-MM-DD (the server's day is India time). */
const indiaToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export default function AssistantScreen() {
  const { t } = useTranslation();
  const { me, client, signOut } = useAuth();
  const router = useRouter();
  const errText = useErrorText();
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const history = useRef<ChatMessage[]>([]);
  const lock = useRef(false);
  const seq = useRef(0);
  const [saving, setSaving] = useState(false);
  const gone = useRef(false);
  /** Set when a write of this request ended unknown: no further proposal is made in it. */
  const unsure = useRef(false);
  const endCard = useRef<((why: CardEnd) => void) | null>(null);
  // leaving the screen ends a waiting card, and its proposal is cancelled on the server
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      endCard.current?.('closed');
    };
  }, []);
  const can = (p: string) => me?.permissions === undefined || me.permissions.includes(p);

  const push = (who: Line['who'], text: string) => setLines((l) => [...l, { id: ++seq.current, who, text }]);

  /** A business write: the server's proposal, this screen's card with the server's rows, and only its button confirms. */
  async function propose(
    action: ProposalAction,
    args: Record<string, string>,
    card: { title: string; label: string },
  ): Promise<WriteOutcome> {
    if (unsure.current) return { status: 'unknown' };
    let confirmed = false;
    const out = await writeByProposal({
      client: client!,
      action,
      args,
      ended: () => (gone.current ? 'closed' : null),
      confirm: (rows, expiresAt) =>
        new Promise<true | CardEnd>((resolve) => {
          const done = (said: true | CardEnd) => {
            clearTimeout(timer);
            endCard.current = null;
            setHint(null);
            setAsk(null);
            if (said === true) {
              confirmed = true;
              setSaving(true);
            } else if (said === 'expired') push('bot', t('wp58.expired'));
            resolve(said);
          };
          // a time already past means this phone's clock is ahead: the server has only just made the proposal
          const left = Date.parse(expiresAt) - Date.now();
          const timer = setTimeout(
            () => done('expired'),
            left > 0 ? Math.min(left, MAX_CARD_LIFE) : MAX_CARD_LIFE,
          );
          endCard.current = done;
          setHint(null);
          setAsk({
            title: card.title,
            rows,
            yes: card.label,
            no: t('wp58.cancel'),
            answer: (y) => done(y ? true : 'cancelled'),
          });
        }),
    });
    setSaving(false);
    // said by the screen itself, not left to the model's wording: the model may fail or say something else
    const key = action === 'customer.create' ? 'customer' : 'payment';
    if (confirmed && out.status === 'done') push('bot', t(`wp58.saved.${key}`));
    if (confirmed && out.status === 'failed') push('bot', `${t(`wp58.failed.${key}`)} ${out.message}`);
    if (out.status === 'unknown') {
      unsure.current = true;
      push('bot', t(`wp58.unknown.${key}`));
    }
    return out;
  }
  /** The tools of one request: built when it is sent, so they carry the person's own words in it. */
  const toolsFor = (api: ApiClient, words: string) =>
    makeTools({
      client: api,
      can,
      confirm: (title, rows) =>
        new Promise<boolean>((resolve) => {
          setHint(null);
          setAsk({
            title,
            rows,
            yes: t('ai.yes'),
            no: t('ai.no'),
            answer: (y) => (setAsk(null), setHint(null), resolve(y)),
          });
        }),
      propose,
      words: () => words,
      go: (r) => router.push(r as never),
      openCustomer: (id) => router.push(`/customers/${id}` as never),
      setLang: (c) => void setLanguage(c),
      signOut: () => void signOut(),
    });

  async function submit() {
    const q = draft.trim();
    // web parity 19 (the web's confirmation control): while a change waits for the Yes button, words never confirm it.
    // Only an exact "no" / "nahi" / "cancel" cancels; anything else leaves it waiting and says to use the buttons.
    if (q && ask) {
      setDraft('');
      push('me', q);
      if (classifyReply(q) === 'negative') ask.answer(false);
      else setHint(t('wp19.useButtons'));
      return;
    }
    if (!q || lock.current || !client) return;
    const tools = toolsFor(client, q);
    lock.current = true;
    unsure.current = false;
    setBusy(true);
    setFailure(null);
    setDraft('');
    push('me', q);
    const base = history.current.length;
    history.current.push({ role: 'user', content: q });
    try {
      for (let step = 0; step < MAX_STEPS; step++) {
        // One key per model call: a retry after a lost answer is a new tap, so a new call and a new key.
        // web parity 23: the words show as they are written; the final answer replaces the preview
        const r = await askAssistant(
          client,
          { messages: [...history.current], today: indiaToday(), lang: currentLanguage() },
          newId,
          setLive,
        );
        setLive('');
        history.current.push({ role: 'assistant', content: r.content });
        const said = textOf(r.content);
        if (said) push('bot', said);
        if (!r.content.some((b) => b.type === 'tool_use')) return;
        const results = await runToolUses(tools, r.content);
        history.current.push({ role: 'user', content: results });
      }
      push('bot', t('ai.tooLong'));
    } catch (e) {
      // A conversation that stops halfway would be refused when sent again (a tool call without its result): drop this question.
      history.current.length = base;
      setFailure(e instanceof ApiError && e.code === 'NETWORK' ? t('ai.offline') : errText(e));
    } finally {
      lock.current = false;
      setLive('');
      setBusy(false);
    }
  }

  function clear() {
    history.current = [];
    setLines([]);
    setFailure(null);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={k.page} keyboardShouldPersistTaps="handled">
        <Text style={k.title}>{t('nav.assistant')}</Text>
        <Text style={k.sub}>{t('ai.intro')}</Text>
        {lines.length === 0 ? (
          <View style={k.card}>
            <Text style={k.name}>{t('ai.tryTitle')}</Text>
            {(['try1', 'try2', 'try3'] as const).map((x) => (
              <Text key={x} style={k.sub}>
                {t(`ai.${x}`)}
              </Text>
            ))}
          </View>
        ) : null}
        {lines.map((l) => (
          <View
            key={l.id}
            accessibilityLabel={`${l.who === 'me' ? t('ai.you') : t('ai.bot')}: ${l.text}`}
            style={[
              k.card,
              l.who === 'me'
                ? { alignSelf: 'flex-end', backgroundColor: colors.brandSoft }
                : { alignSelf: 'flex-start' },
              { maxWidth: '90%' },
            ]}
          >
            <Text style={k.sub}>{l.who === 'me' ? t('ai.you') : t('ai.bot')}</Text>
            <Text style={k.name}>{l.text}</Text>
          </View>
        ))}
        {busy && !ask && live ? (
          <View
            accessibilityLabel={`${t('ai.bot')}: ${live}`}
            style={[k.card, { alignSelf: 'flex-start', maxWidth: '90%' }]}
          >
            <Text style={k.sub}>{t('ai.bot')}</Text>
            <Text style={k.name}>{live}</Text>
          </View>
        ) : null}
        {busy && !ask && !live ? (
          <Text style={k.sub}>{t(saving ? 'wp58.saving' : 'ai.thinking')}</Text>
        ) : null}
        {ask ? (
          <View style={[k.card, { borderColor: colors.warn }]}>
            <Text style={k.name}>{ask.title}</Text>
            {ask.rows.map(([a, b]) => (
              <Text key={a} style={k.sub}>
                {a}: {b}
              </Text>
            ))}
            <View style={k.row}>
              <Button label={ask.yes} onPress={() => ask.answer(true)} />
              <Button kind="ghost" label={ask.no} onPress={() => ask.answer(false)} />
            </View>
            {hint ? <Text style={k.sub}>{hint}</Text> : null}
          </View>
        ) : null}
        {failure ? <Notice tone="error" text={failure} /> : null}
        <Text style={k.sub}>{t('ai.note')}</Text>
      </ScrollView>
      <View
        style={{
          padding: 12,
          gap: 8,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          backgroundColor: colors.card,
        }}
      >
        <TextInput
          value={draft}
          onChangeText={setDraft}
          accessibilityLabel={t('ai.input')}
          placeholder={t('ai.input')}
          editable={!busy || ask !== null}
          multiline
          style={[k.input, { maxHeight: 120, borderRadius: radius }]}
        />
        <View style={k.row}>
          <Button
            label={t('ai.send')}
            disabled={(busy && ask === null) || draft.trim() === ''}
            onPress={() => void submit()}
          />
          {lines.length > 0 ? (
            <Button kind="ghost" label={t('ai.clear')} disabled={busy} onPress={clear} />
          ) : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
