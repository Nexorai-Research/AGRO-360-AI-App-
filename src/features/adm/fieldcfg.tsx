import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { colors } from '@/ui/theme';
import { admKey, fetchFieldCfg, type FieldCfg } from './api';

/**
 * The franchise's form configuration applied to an app form (web: apps/web/src/fieldconfig.js, applyFieldConfig).
 * It only shapes the form: the server enforces the same rules on what arrives (modules/org: enforceFieldConfig). When the
 * configuration cannot be read (offline, no access) the form shows as it is built.
 *  - hidden: not shown and not sent;
 *  - switched off (or locked on an Edit form): shown greyed out and not sent;
 *  - required: a star, and the form asks for it before sending.
 */
export interface FieldRules {
  shown: (field: string) => boolean;
  off: (field: string) => boolean;
  required: (field: string) => boolean;
  label: (field: string, fallback: string) => string;
  /** Draws one form field by the rules: nothing when hidden, greyed out when switched off or locked. */
  wrap: (field: string, fallback: string, draw: (label: string) => ReactNode) => ReactNode;
  /** Takes the hidden, switched-off and locked fields out of a request body. `keys` maps a field to its body key when they differ. */
  strip: <T extends object>(body: T, keys?: Record<string, string>) => T;
  /** The names of the fields that are required and still empty. Pass only the fields this form draws. */
  missing: (values: Record<string, unknown>, names: Record<string, string>) => string[];
}

const filled = (v: unknown): boolean =>
  v !== undefined &&
  v !== null &&
  v !== false &&
  !(Array.isArray(v) && v.length === 0) &&
  !(typeof v === 'string' && v.trim() === '');

export function buildRules(
  cfg: { mode?: 'add' | 'edit'; fields: FieldCfg[] } | undefined,
  screen: string,
  lang: string,
  lockedText: (switchedOff: boolean) => string,
): FieldRules {
  const by = new Map((cfg?.fields ?? []).map((f) => [f.field, f]));
  const edit = cfg?.mode === 'edit' || screen.endsWith('.edit');
  const rule = (field: string) => {
    const c = by.get(field);
    return c && !c.locked ? c : undefined;
  };
  const shown = (field: string) => rule(field)?.visible !== false;
  const off = (field: string) => {
    const c = rule(field);
    return c !== undefined && (c.enabled === false || (edit && c.editable === false));
  };
  const required = (field: string) => shown(field) && !off(field) && rule(field)?.required === true;
  const label = (field: string, fallback: string) => {
    const c = by.get(field);
    const own = c?.labels?.[lang] || c?.labels?.en || fallback;
    return required(field) ? `${own} *` : own;
  };
  return {
    shown,
    off,
    required,
    label,
    wrap: (field, fallback, draw) => {
      if (!shown(field)) return null;
      if (!off(field)) return draw(label(field, fallback));
      return (
        <View style={s.off}>
          <View pointerEvents="none">{draw(label(field, fallback))}</View>
          <Text style={s.why}>{lockedText(rule(field)?.enabled === false)}</Text>
        </View>
      );
    },
    strip: (body, keys = {}) => {
      const out = { ...body } as Record<string, unknown>;
      for (const f of by.keys()) if (!shown(f) || off(f)) delete out[keys[f] ?? f];
      return out as typeof body;
    },
    missing: (values, names) =>
      Object.keys(values)
        .filter((f) => required(f) && !filled(values[f]))
        .map((f) => by.get(f)?.labels?.[lang] || by.get(f)?.labels?.en || names[f] || f),
  };
}

/** `screen` null: a form the web does not configure (for example editing something that only has an Add form). */
export function useFieldRules(screen: string | null): FieldRules {
  const { t, i18n } = useTranslation();
  const { me, client } = useAuth();
  const cfg = useQuery({
    queryKey: admKey(me?.userId ?? '', 'cfg-fields', screen),
    queryFn: ({ signal }) => fetchFieldCfg(client!, screen!, signal),
    enabled: client !== null && me !== null && screen !== null,
    retry: false,
    staleTime: 5 * 60_000,
  });
  // An answer without a list (an old server, a proxy page) counts as "not configured".
  const data = Array.isArray(cfg.data?.fields) ? cfg.data : undefined;
  return buildRules(data, screen ?? '', i18n.language, (switchedOff) =>
    t(switchedOff ? 'wp51.cfg.switchedOff' : 'wp51.cfg.cannotChange'),
  );
}

/** "Fill in: …" for the required fields that are still empty. */
export function Missing({ names }: { names: string[] }) {
  const { t } = useTranslation();
  if (names.length === 0) return null;
  return (
    <Text style={s.miss} accessibilityRole="alert">
      {t('wp51.cfg.fill', { fields: names.join(', ') })}
    </Text>
  );
}

const s = StyleSheet.create({
  off: { opacity: 0.55, gap: 4 },
  why: { fontSize: 13, color: colors.muted },
  miss: { fontSize: 15, color: colors.warn },
});
