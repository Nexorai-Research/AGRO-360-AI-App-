import { useState } from 'react';
import { Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';
import { Card, Chips, Line, Notice, kit, useFailureText } from '../hr/kit';
import { advisories, type LiveWeather as Weather } from './logic';

const fmt = (v: number | null | undefined, unit = '') =>
  typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v)}${unit}` : '-';
const TONE = { good: colors.ok, warn: colors.warn, bad: colors.danger };

/** The weather now, the next hours and days of one stored location, with farm tips; refreshed every ten minutes. */
export function LiveWeather({ locations }: { locations: { id: string; name: string }[] }) {
  const { t } = useTranslation();
  const { me, client } = useAuth();
  const failText = useFailureText();
  const [picked, setPicked] = useState('');
  const current = locations.find((l) => l.id === picked) ?? locations[0];
  const q = useQuery({
    queryKey: ['wp50', me?.userId ?? '', 'live-weather', current?.id ?? ''],
    queryFn: ({ signal }) => client!.get<Weather>('/ai/weather/live', { query: { location: current!.id }, signal }),
    enabled: client !== null && me !== null && !!current,
    refetchInterval: 10 * 60_000,
    retry: false,
  });
  if (!current) return null;
  const w = q.data;
  const c = w?.current;
  const cond = (x: string) => t(`wp50.wx.cond.${x}`, { defaultValue: x });
  return (
    <Card>
      <Text style={kit.name}>{t('wp50.wx.title')}</Text>
      {locations.length > 1 ? (
        <Chips
          label={t('wp50.wx.location')}
          options={locations.map((l) => ({ id: l.id, label: l.name }))}
          value={current.id}
          onChange={setPicked}
        />
      ) : null}
      {q.isError ? <Notice tone="error" text={failText(q.error)} /> : null}
      {w && c ? (
        <>
          <Text style={kit.title}>{`${fmt(c.tempC, '°C')} · ${cond(c.condition)}`}</Text>
          <Text style={kit.sub}>{`${current.name} · ${w.localNow.slice(11, 16)}`}</Text>
          <Line label={t('wp50.wx.feels')} value={fmt(c.feelsC, '°')} />
          <Line label={t('wp50.wx.humidity')} value={fmt(c.humidity, '%')} />
          <Line label={t('wp50.wx.wind')} value={fmt(c.windKmh, ' km/h')} />
          <Line label={t('wp50.wx.rain')} value={`${c.rainMmHour ?? 0} mm`} />
          <Text style={kit.name}>{t('wp50.wx.hours')}</Text>
          {w.hourly.map((h) => (
            <Line
              key={h.time}
              label={`${h.time.slice(11, 16)} · ${cond(h.condition)}`}
              value={`${fmt(h.tempC, '°')}${h.popPct === null ? '' : ` · ${t('wp50.wx.pop', { pop: h.popPct })}`}`}
            />
          ))}
          <Text style={kit.name}>{t('wp50.wx.days')}</Text>
          {w.daily.map((d) => (
            <Line
              key={d.date}
              label={`${d.date} · ${cond(d.condition)}`}
              value={`${fmt(d.minC, '°')} / ${fmt(d.maxC, '°')}${d.popPct === null ? '' : ` · ${t('wp50.wx.pop', { pop: d.popPct })}`}`}
            />
          ))}
          <Text style={kit.name}>{t('wp50.wx.tips')}</Text>
          {advisories(w).map((tip) => (
            <Text key={tip.key} style={[kit.sub, { color: TONE[tip.level] }]}>
              {`${t(`wp50.wx.tip.${tip.key}.title`)}. ${t(`wp50.wx.tip.${tip.key}.detail`, tip.params ?? {})}`}
            </Text>
          ))}
          <Text style={kit.sub}>{t('wp50.wx.source', { source: w.source })}</Text>
        </>
      ) : null}
      <Button kind="ghost" label={t('wp50.wx.refresh')} onPress={() => void q.refetch()} />
    </Card>
  );
}
