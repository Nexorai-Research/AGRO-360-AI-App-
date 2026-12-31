// Copied from apps/web/src/credentials-model.js: the password rules as shown while typing (the server applies the same rules and has
// the last word), the generator and the words for the history. Nothing here stores a password.

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const COMMON = new Set(
  (
    'password123 password1234 welcome123 welcome1234 admin12345 qwerty12345 abcd123456 1234567890 0123456789 agro360123 ' +
    'letmein123 changeme123 iloveyou123 abc12345 abcd1234 password1 password12 passw0rd p@ssw0rd welcome1 qwerty123 qwerty12 ' +
    'admin1234 admin@123 12345678 123456789 1q2w3e4r 1qaz2wsx iloveyou1 test1234 pass1234 india123 india@123 agro1234 agro@123 ' +
    '12345678a a1234567 a12345678 abc123456 letmein1 11111111 00000000 12121212 123123123 987654321 qwertyuiop1'
  ).split(' '),
);

export interface Who {
  username?: string;
  fullName?: string;
  mobile?: string;
}
export type Problem =
  | 'required'
  | 'short'
  | 'long'
  | 'spaces'
  | 'letter'
  | 'digit'
  | 'repetitive'
  | 'common'
  | 'username'
  | 'mobile'
  | 'name';

export function passwordProblems(password: string, who: Who = {}): Problem[] {
  if (password.length === 0) return ['required'];
  const out = new Set<Problem>();
  if (password.length < PASSWORD_MIN) out.add('short');
  if (password.length > PASSWORD_MAX) out.add('long');
  if (password.trim() !== password) out.add('spaces');
  if (!/[A-Za-z]/.test(password)) out.add('letter');
  if (!/[0-9]/.test(password)) out.add('digit');
  if (new Set(password).size < 4) out.add('repetitive');
  const low = password.toLowerCase();
  if (COMMON.has(low)) out.add('common');
  const local = (who.username ?? '').toLowerCase().split('@')[0] ?? '';
  if (local.length >= 3 && low.includes(local)) out.add('username');
  if (who.mobile && who.mobile.length >= 6 && password.includes(who.mobile)) out.add('mobile');
  for (const part of (who.fullName ?? '').toLowerCase().split(/\s+/))
    if (part.length >= 4 && low.includes(part)) out.add('name');
  return [...out];
}

// no 0/O, 1/l/I: a password read out or copied by hand must not be misread
const SETS = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '#$%&*+-=?@'];

/** A strong password that passes the rules. `random(n)` must give n secure random bytes; the pick is unbiased. */
export function generatePassword(random: (n: number) => Uint8Array, who: Who = {}, length = 14): string {
  const below = (n: number) => {
    for (;;) {
      const b = random(1)[0] ?? 0;
      if (b < 256 - (256 % n)) return b % n;
    }
  };
  const pick = (set: string) => set.charAt(below(set.length));
  for (let attempt = 0; attempt < 50; attempt++) {
    const chars = SETS.map(pick);
    while (chars.length < length) chars.push(pick(SETS.join('')));
    for (let i = chars.length - 1; i > 0; i--) {
      const j = below(i + 1);
      [chars[i], chars[j]] = [chars[j]!, chars[i]!];
    }
    const pw = chars.join('');
    if (passwordProblems(pw, who).length === 0) return pw;
  }
  throw new Error('could not generate a password');
}

export const usernameOk = (v: string) => /^[A-Za-z0-9._@+-]{3,40}$/.test(v);

const ACTIONS: Record<string, string> = {
  'identity.user.create': 'userCreated',
  'identity.credential.create': 'created',
  'identity.credential.create_failed': 'createFailed',
  'identity.credential.password_reset': 'reset',
  'identity.credential.password_viewed': 'viewed',
  'identity.credential.username_change': 'renamed',
  'identity.user.deactivate': 'off',
  'identity.user.reactivate': 'on',
  'identity.impersonation.start': 'opened',
  'identity.impersonation.end': 'left',
  'identity.impersonation.refused': 'refused',
};
/** The translation key of a history row, or null for an action this app has no words for. */
export const actionKey = (action: string): string | null =>
  ACTIONS[action] ? `wp47.action.${ACTIONS[action]}` : null;

/** The short detail of a history row: the reason or what changed (the server never records anything secret). */
export function actionDetail(a: { detail: Record<string, unknown> | null }): string {
  const d = a.detail ?? {};
  if (typeof d.from === 'string' && typeof d.to === 'string') return `${d.from} → ${d.to}`;
  return typeof d.reason === 'string' ? d.reason : '';
}

/** An invited user whose password an admin has replaced since is not "Invitation" only. */
export const methodKey = (u: {
  method: string;
  lastPasswordResetAt?: string | null;
  lastPasswordResetBy?: string | null;
}) =>
  u.method === 'ADMIN_CREDENTIALS'
    ? 'wp47.method.admin'
    : (u.lastPasswordResetAt ?? u.lastPasswordResetBy)
      ? 'wp47.method.invitedReset'
      : 'wp47.method.invited';
