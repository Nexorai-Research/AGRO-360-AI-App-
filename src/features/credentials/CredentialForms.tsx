import { useRef, useState } from 'react';
import { Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ApiClient } from '@/api/client';
import { Button } from '@/ui/Button';
import { CopyButton } from '@/ui/CopyButton';
import { Check, Field } from '@/ui/kit';
import { PERM, adminKey, fetchRoles } from '../admin/api';
import { fetchBranchList } from '../admin/usr-api';
import { Card, k, useAccess } from '../admin/kit';
import { normalizeMobile, toggleId, validEmail, validFullName, validMobile } from '../admin/usr-logic';
import { Result, useRunner } from '../admin/usr-run';
import { changeUsername, createWithPassword, resetPassword, type CredentialUser } from './api';
import { usernameOk } from './logic';
import { Missing, useFieldRules } from '../adm/fieldcfg';
import { PasswordFields, passwordReady } from './PasswordFields';

/** The username and password to hand over, shown once, each with a Copy button (web: credentialsReady). It is gone when the card is closed. */
export function Ready({ loginId, password, onDone }: { loginId: string; password: string; onDone: () => void }) {
  const { t } = useTranslation();
  return (
    <Card>
      <Text style={k.h2}>{t('wp47.ready')}</Text>
      <Text style={k.sub}>{t('wp47.username')}</Text>
      <Text style={k.name} selectable>
        {loginId}
      </Text>
      <CopyButton label={t('wp56.copy.username')} value={loginId} />
      <Text style={k.sub}>{t('wp47.password')}</Text>
      <Text style={k.name} selectable>
        {password}
      </Text>
      <CopyButton label={t('wp56.copy.password')} value={password} />
      <Text style={k.sub}>{t('wp47.readyHint')}</Text>
      <Button label={t('wp47.done')} onPress={onDone} />
    </Card>
  );
}

/** One form for the username and the password: leave a box as it is to keep that part. `password` is null when it was kept. */
export function EditCredentials({
  client,
  user,
  onSaved,
  onCancel,
}: {
  client: ApiClient;
  user: CredentialUser;
  onSaved: (r: { loginId: string; password: string | null }) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const r = useRunner();
  const [username, setUsername] = useState(user.username);
  const [pw, setPw] = useState({ password: '', confirm: '' });
  // the key of a password change must not be made from the password itself: a counter says "the text changed"
  const [revision, setRevision] = useState(0);
  // set once the server has taken the new username, so a retry after a failed password change does not rename again
  const [renamed, setRenamed] = useState<{ username: string; loginId: string } | null>(null);

  const name = username.trim();
  const who = { username: name || user.username, fullName: user.fullName, mobile: user.mobile };
  const rename = name !== (renamed?.username ?? user.username);
  const newPassword = user.hasSignIn && pw.password !== '';
  const bad =
    (rename && !usernameOk(name)) || (newPassword && !passwordReady(pw.password, pw.confirm, who));

  const save = async () => {
    let loginId = renamed?.loginId ?? user.loginId;
    const ok = await r.run(async () => {
      if (rename) {
        const res = await changeUsername(client, user.id, name, r.idem.keyFor(`name|${user.id}|${name}`));
        setRenamed({ username: name, loginId: res.loginId });
        loginId = res.loginId;
      }
      if (newPassword)
        await resetPassword(client, user.id, pw.password, r.idem.keyFor(`pw|${user.id}|${revision}`));
    }, t('wp47.changed'));
    if (ok) onSaved({ loginId, password: newPassword ? pw.password : null });
  };

  return (
    <Card>
      <Text style={k.h2}>{t('wp47.editTitle', { name: user.fullName })}</Text>
      <Text style={k.sub}>{t('wp47.signsOut')}</Text>
      <Result msg={r.msg} failure={r.failure} />
      {r.failure && renamed ? (
        <Text style={k.error}>{t('wp47.renamedOnly', { loginId: renamed.loginId })}</Text>
      ) : null}
      <Field
        label={t('wp47.username')}
        value={username}
        onChange={setUsername}
        error={rename && !usernameOk(name) ? t('wp47.badUsername') : null}
      />
      {user.hasSignIn ? (
        <>
          <Text style={k.sub}>{t('wp47.keepPassword')}</Text>
          <PasswordFields
            password={pw.password}
            confirm={pw.confirm}
            who={who}
            onChange={(password, confirm) => {
              setRevision((n) => n + 1);
              setPw({ password, confirm });
            }}
          />
        </>
      ) : null}
      <Button
        label={t('wp47.save')}
        disabled={r.busy || bad || (!rename && !newPassword)}
        onPress={() => void save()}
      />
      <Button kind="ghost" label={t('wp47.cancel')} onPress={onCancel} />
    </Card>
  );
}

/** "Add user" with a username and password chosen by the admin (the invitation way is on the Users screen). */
export function NewCredentials({
  client,
  onSaved,
  onCancel,
}: {
  client: ApiClient;
  onSaved: (r: { loginId: string; password: string }) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { can, userId } = useAccess();
  const r = useRunner();
  const roles = useQuery({
    queryKey: adminKey(userId, 'roles'),
    queryFn: ({ signal }) => fetchRoles(client, signal),
    enabled: can(PERM.roles),
  });
  const branches = useQuery({
    queryKey: adminKey(userId, 'branches'),
    queryFn: ({ signal }) => fetchBranchList(client, signal),
    retry: false,
  });
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [allBranches, setAllBranches] = useState(false);
  const [branchIds, setBranchIds] = useState<string[]>([]);
  const [pw, setPw] = useState({ password: '', confirm: '' });
  const revision = useRef(0);

  const who = { username: username.trim(), fullName: fullName.trim(), mobile: normalizeMobile(mobile) };
  const fc = useFieldRules('users.create');
  const pickBranches = fc.shown('branchIds') && !fc.off('branchIds');
  const missing = fc.missing(
    { email, allBranches, ...(allBranches ? {} : { branchIds }) },
    { email: t('wp47.email'), allBranches: t('wp47.allBranches'), branchIds: t('wp47.allBranches') },
  );
  const ok =
    missing.length === 0 &&
    validFullName(fullName) &&
    usernameOk(username.trim()) &&
    validMobile(mobile) &&
    validEmail(email) &&
    roleIds.length > 0 &&
    (!pickBranches || allBranches || branchIds.length > 0) &&
    passwordReady(pw.password, pw.confirm, who);

  const save = async () => {
    const body = {
      fullName: fullName.trim(),
      username: username.trim(),
      mobile: normalizeMobile(mobile),
      email: email.trim() || null,
      roleIds,
      allBranches,
      branchIds: allBranches ? [] : branchIds,
    };
    const sent = fc.strip(body);
    const key = r.idem.keyFor(`new|${JSON.stringify(body)}|${revision.current}`);
    let loginId = '';
    const done = await r.run(async () => {
      loginId = (await createWithPassword(client, { ...sent, password: pw.password }, key)).loginId;
    }, t('wp47.userCreated'));
    if (done) onSaved({ loginId, password: pw.password });
  };

  return (
    <Card>
      <Text style={k.h2}>{t('wp47.newTitle')}</Text>
      <Result msg={r.msg} failure={r.failure} />
      {!can(PERM.roles) ? <Text style={k.error}>{t('wp47.needRoles')}</Text> : null}
      <Field label={t('wp47.fullName')} value={fullName} onChange={setFullName} />
      <Field label={t('wp47.username')} value={username} onChange={setUsername} />
      <Field label={t('wp47.mobile')} value={mobile} onChange={setMobile} keyboard="phone-pad" />
      {fc.wrap('email', t('wp47.email'), (label) => (
        <Field label={label} value={email} onChange={setEmail} keyboard="email-address" />
      ))}
      <Text style={k.sub}>{t('wp47.roles')}</Text>
      {(roles.data?.items ?? []).map((role) => (
        <Check
          key={role.id}
          label={role.name}
          value={roleIds.includes(role.id)}
          onChange={() => setRoleIds((v) => toggleId(v, role.id))}
        />
      ))}
      {fc.wrap('allBranches', t('wp47.allBranches'), (label) => (
        <Check label={label} value={allBranches} onChange={setAllBranches} />
      ))}
      {!allBranches
        ? fc.wrap('branchIds', '', () => (
            <>
              {(branches.data?.items ?? [])
                .filter((b) => b.status === 'ACTIVE')
                .map((b) => (
                  <Check
                    key={b.id}
                    label={b.name}
                    value={branchIds.includes(b.id)}
                    onChange={() => setBranchIds((v) => toggleId(v, b.id))}
                  />
                ))}
            </>
          ))
        : null}
      <Missing names={missing} />
      <PasswordFields
        password={pw.password}
        confirm={pw.confirm}
        who={who}
        onChange={(password, confirm) => {
          revision.current += 1;
          setPw({ password, confirm });
        }}
      />
      <Button label={t('wp47.create')} disabled={r.busy || !ok} onPress={() => void save()} />
      <Button kind="ghost" label={t('wp47.cancel')} onPress={onCancel} />
    </Card>
  );
}
