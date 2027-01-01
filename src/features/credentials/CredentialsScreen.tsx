import { useEffect, useState } from 'react';
import { AppState, ScrollView, Text } from 'react-native';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { useImpersonation } from '@/auth/impersonation';
import { Button } from '@/ui/Button';
import { CopyButton } from '@/ui/CopyButton';
import { ConfirmBox } from '@/ui/ConfirmBox';
import { Field } from '@/ui/kit';
import { StateView } from '../stock/StateView';
import { PERM, deactivateUser, reactivateUser } from '../admin/api';
import { Card, Chips, isNetwork, k, queryState, useAccess } from '../admin/kit';
import { fmtWhen, validReason } from '../admin/logic';
import { Result, useRunner } from '../admin/usr-run';
import {
  fetchActivity,
  fetchCredentialDetail,
  fetchCredentialUsers,
  fetchIssuedPassword,
  fetchLoginHistory,
  type Activity,
  type CredentialStatus,
  type CredentialUser,
} from './api';
import { actionDetail, actionKey, methodKey } from './logic';
import { EditCredentials, NewCredentials, Ready } from './CredentialForms';

type What = 'details' | 'edit' | 'impersonate' | 'deactivate';
const key = (userId: string, ...rest: string[]) => ['credentials', userId, ...rest];

function History({ items }: { items: Activity[] }) {
  const { t } = useTranslation();
  if (items.length === 0) return <Text style={k.sub}>{t('wp47.nothing')}</Text>;
  return (
    <>
      {items.map((a) => {
        const words = actionKey(a.action);
        return (
          <Text key={a.id} style={k.sub}>
            {[
              fmtWhen(a.at),
              words ? t(words) : a.action,
              a.outcome === 'DENIED' ? t('wp47.denied') : a.outcome === 'FAILED' ? t('wp47.failed') : '',
              a.targetName ?? '',
              a.actorName ? t('wp47.by', { name: a.actorName }) : '',
              actionDetail(a),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        );
      })}
    </>
  );
}

function Details({ id }: { id: string }) {
  const { t } = useTranslation();
  const { client, userId } = useAccess();
  const d = useQuery({
    queryKey: key(userId, 'detail', id),
    queryFn: ({ signal }) => fetchCredentialDetail(client!, id, signal),
    retry: false,
  });
  const history = useQuery({
    queryKey: key(userId, 'logins', id),
    queryFn: ({ signal }) => fetchLoginHistory(client!, id, signal),
    retry: false,
  });
  const act = useQuery({
    queryKey: key(userId, 'activity', id),
    queryFn: ({ signal }) => fetchActivity(client!, { userId: id, limit: 20 }, signal),
    retry: false,
  });
  const early = queryState(d, t, t('wp47.offline'));
  if (early) return early;
  const x = d.data!;
  return (
    <>
      <Text style={k.sub}>
        {t('wp47.passwordSet', {
          value: x.passwordSetAt
            ? fmtWhen(x.passwordSetAt)
            : x.hasSignIn
              ? t('wp47.notSet')
              : t('wp47.noAccount'),
        })}
      </Text>
      <Text style={k.sub}>
        {t('wp47.replaced', {
          value: x.lastPasswordResetAt
            ? `${fmtWhen(x.lastPasswordResetAt)}${x.lastPasswordResetBy ? ` · ${x.lastPasswordResetBy}` : ''}`
            : t('wp47.never'),
        })}
      </Text>
      <Text style={k.sub}>{t('wp47.sessions', { count: x.sessions?.length ?? 0 })}</Text>
      <Text style={k.h2}>{t('wp47.signIns')}</Text>
      {history.data && !history.data.available ? <Text style={k.sub}>{t('wp47.noHistory')}</Text> : null}
      {history.data?.available && history.data.items.length === 0 ? (
        <Text style={k.sub}>{t('wp47.noSignIns')}</Text>
      ) : null}
      {history.data?.items.map((e, i) => (
        <Text key={`${e.at}-${i}`} style={k.sub}>
          {fmtWhen(e.at)} · {t(`wp47.event.${e.type === 'LOGIN' || e.type === 'LOGOUT' ? e.type : 'FAILED'}`)}
          {e.ip ? ` · ${e.ip}` : ''}
        </Text>
      ))}
      <Text style={k.h2}>{t('wp47.adminActivity')}</Text>
      <History items={act.data?.items ?? []} />
    </>
  );
}

export default function CredentialsScreen() {
  const { t } = useTranslation();
  const { client, can, userId } = useAccess();
  const { impersonate } = useAuth();
  const inside = useImpersonation() !== null; // passwords and other accounts are out of reach from inside an account
  const qc = useQueryClient();
  const allowed = can(PERM.users);
  const ready = client !== null && userId !== '' && allowed;

  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | CredentialStatus>('');
  const [open, setOpen] = useState<{ id: string; what: What } | null>(null);
  const [adding, setAdding] = useState(false);
  const [reason, setReason] = useState('');
  // passwords live here only: never the query cache, never a file
  const [shown, setShown] = useState<Record<string, string>>({});
  const [handOver, setHandOver] = useState<{ loginId: string; password: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const r = useRunner();

  useEffect(() => {
    // hide every password when the app leaves the screen (recent apps, another app on top)
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') {
        setShown({});
        setHandOver(null);
      }
    });
    return () => sub?.remove();
  }, []);

  const users = useQuery({
    queryKey: key(userId, 'users', q, status),
    queryFn: ({ signal }) => fetchCredentialUsers(client!, { q, status }, signal),
    enabled: ready,
    placeholderData: keepPreviousData,
    retry: (n, e) => isNetwork(e) && n < 1,
  });
  const activity = useQuery({
    queryKey: key(userId, 'activity'),
    queryFn: ({ signal }) => fetchActivity(client!, { limit: 40 }, signal),
    enabled: ready,
    retry: false,
  });

  if (!allowed) return <StateView state="denied" message={t('wp47.deniedScreen')} />;
  const early = queryState(users, t, t('wp47.offline'));
  if (early) return early;
  const rows = users.data?.items ?? [];

  const refresh = () => {
    setShown({});
    void qc.invalidateQueries({ queryKey: key(userId) });
  };
  const toggle = (id: string, what: What) => {
    setOpen((o) => (o?.id === id && o.what === what ? null : { id, what }));
    setAdding(false);
    setReason('');
    setNote(null);
    r.clear();
  };

  /** Each first look is written to the server's audit trail. */
  const reveal = async (list: CredentialUser[]) => {
    setNote(null);
    await r.run(async () => {
      for (const u of list) {
        const res = await fetchIssuedPassword(client!, u.id);
        if (res.available && res.password !== null) {
          const password = res.password;
          setShown((v) => ({ ...v, [u.id]: password }));
        } else setNote(t('wp47.noSaved', { name: u.fullName }));
      }
    }, '');
    void qc.invalidateQueries({ queryKey: key(userId, 'activity') });
  };
  const canSee = (u: CredentialUser) =>
    !inside && u.hasSignIn && u.passwordViewable && u.status === 'ACTIVE';
  const viewable = rows.filter(canSee);

  const passwordText = (u: CredentialUser) => {
    if (!u.hasSignIn || u.passwordSet === false) return t('wp47.notSet');
    if (!u.passwordViewable)
      return u.method === 'ADMIN_CREDENTIALS' || u.lastPasswordResetAt
        ? t('wp47.noCopyOld')
        : t('wp47.noCopyOwn');
    return shown[u.id] ?? '••••••••';
  };

  return (
    <ScrollView contentContainerStyle={k.page} keyboardShouldPersistTaps="handled">
      <Text style={k.title}>{t('wp47.title')}</Text>
      {inside ? <Text style={k.error}>{t('wp47.inside')}</Text> : null}
      <Result msg={r.msg || null} failure={r.failure} />
      {note ? <Text style={k.error}>{note}</Text> : null}
      {handOver ? (
        <Ready loginId={handOver.loginId} password={handOver.password} onDone={() => setHandOver(null)} />
      ) : null}
      {adding ? (
        <NewCredentials
          client={client!}
          onCancel={() => setAdding(false)}
          onSaved={(res) => {
            setAdding(false);
            setHandOver(res);
            refresh();
          }}
        />
      ) : !inside ? (
        <Button
          label={t('wp47.addUser')}
          onPress={() => (setAdding(true), setOpen(null), setHandOver(null), r.clear())}
        />
      ) : null}
      <Field label={t('wp47.search')} value={text} onChange={setText} />
      <Button kind="ghost" label={t('wp47.searchNow')} onPress={() => (setQ(text), setShown({}))} />
      <Chips
        label={t('wp47.statusFilter')}
        value={status}
        onChange={(v) => (setStatus(v), setShown({}))}
        options={[
          ['', t('wp47.all')],
          ['ACTIVE', t('wp47.status.ACTIVE')],
          ['PENDING_INVITE', t('wp47.status.PENDING_INVITE')],
          ['DEACTIVATED', t('wp47.status.DEACTIVATED')],
        ]}
      />
      {Object.keys(shown).length ? (
        <Button kind="ghost" label={t('wp47.hideAll')} onPress={() => setShown({})} />
      ) : viewable.length ? (
        <Button
          kind="ghost"
          label={t('wp47.showAll')}
          disabled={r.busy}
          onPress={() => void reveal(viewable)}
        />
      ) : null}
      {rows.length === 0 ? <StateView state="empty" message={t('wp47.empty')} /> : null}
      {rows.map((u) => {
        const is = (what: What) => open?.id === u.id && open.what === what;
        const canEdit =
          !inside && ((u.status === 'ACTIVE' && u.hasSignIn) || u.status === 'PENDING_INVITE');
        const canOpen =
          !inside &&
          can(PERM.roles) &&
          u.status === 'ACTIVE' &&
          u.hasSignIn &&
          u.passwordSet !== false &&
          u.id !== userId;
        return (
          <Card key={u.id}>
            <Text style={k.name}>{u.fullName}</Text>
            <Text style={k.sub}>
              {u.mobile} · {t(`wp47.status.${u.status}`)}
            </Text>
            <Text style={k.name} selectable>
              {u.loginId}
            </Text>
            <Text style={k.sub} selectable={shown[u.id] !== undefined}>
              {t('wp47.passwordLine', { value: passwordText(u) })}
            </Text>
            <Text style={k.sub}>{t(methodKey(u))}</Text>
            {canSee(u) ? (
              shown[u.id] === undefined ? (
                <Button
                  kind="ghost"
                  label={t('wp47.show')}
                  disabled={r.busy}
                  onPress={() => void reveal([u])}
                />
              ) : (
                <>
                  <CopyButton label={t('wp56.copy.password')} value={shown[u.id]!} />
                  <Button
                    kind="ghost"
                    label={t('wp47.hide')}
                    onPress={() =>
                      setShown((v) => Object.fromEntries(Object.entries(v).filter(([id]) => id !== u.id)))
                    }
                  />
                </>
              )
            ) : null}
            <Button kind="ghost" label={t('wp47.details')} onPress={() => toggle(u.id, 'details')} />
            {is('details') ? <Details id={u.id} /> : null}
            {canEdit ? (
              <Button kind="ghost" label={t('wp47.edit')} onPress={() => toggle(u.id, 'edit')} />
            ) : null}
            {canEdit && is('edit') ? (
              <EditCredentials
                client={client!}
                user={u}
                onCancel={() => setOpen(null)}
                onSaved={(res) => {
                  setOpen(null);
                  if (res.password !== null)
                    setHandOver({ loginId: res.loginId, password: res.password });
                  else setNote(t('wp47.newLogin', { loginId: res.loginId }));
                  refresh();
                }}
              />
            ) : null}
            {canOpen ? (
              <Button kind="ghost" label={t('wp47.open')} onPress={() => toggle(u.id, 'impersonate')} />
            ) : null}
            {canOpen && is('impersonate') ? (
              <ConfirmBox
                title={t('wp47.openTitle')}
                text={t('wp47.openText', { name: u.fullName })}
                confirm={t('wp47.openYes')}
                cancel={t('wp47.cancel')}
                busy={r.busy}
                onCancel={() => setOpen(null)}
                onConfirm={() => {
                  setShown({});
                  setHandOver(null);
                  void r.run(() => impersonate(u.id, r.idem.keyFor(`imp|${u.id}`)), '');
                }}
              />
            ) : null}
            {u.status === 'DEACTIVATED' ? (
              <Button
                kind="ghost"
                label={t('wp47.reactivate')}
                disabled={r.busy}
                onPress={() =>
                  void r
                    .run(
                      () => reactivateUser(client!, u.id, r.idem.keyFor(`react|${u.id}`)),
                      t('wp47.reactivated'),
                    )
                    .then((ok) => ok && refresh())
                }
              />
            ) : u.id !== userId ? (
              <Button
                kind="ghost"
                label={t('wp47.deactivate')}
                onPress={() => toggle(u.id, 'deactivate')}
              />
            ) : null}
            {is('deactivate') && u.status !== 'DEACTIVATED' ? (
              <>
                <Field label={t('wp47.reason')} value={reason} onChange={setReason} />
                <Button
                  label={t('wp47.deactivateYes')}
                  disabled={r.busy || !validReason(reason)}
                  onPress={() =>
                    void r
                      .run(
                        () =>
                          deactivateUser(
                            client!,
                            u.id,
                            reason,
                            r.idem.keyFor(`deact|${u.id}|${reason.trim()}`),
                          ),
                        t('wp47.deactivated'),
                      )
                      .then((ok) => {
                        if (!ok) return;
                        setOpen(null);
                        refresh();
                      })
                  }
                />
              </>
            ) : null}
          </Card>
        );
      })}
      <Text style={k.h2}>{t('wp47.activity')}</Text>
      <History items={activity.data?.items ?? []} />
    </ScrollView>
  );
}
