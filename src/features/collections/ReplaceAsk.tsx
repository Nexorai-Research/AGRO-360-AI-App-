import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatINR } from '@/money';
import { Button } from '@/ui/Button';
import { colors } from '@/ui/theme';
import { k } from '../purchase/ui';
import { receivedSoFar, type PendingPromise } from './promise-flow';

/** The question before pending promises are replaced. `confirmReplace` resolves true only for its "Replace it" button. */
export function useReplaceAsk() {
  const { t } = useTranslation();
  const [items, setItems] = useState<PendingPromise[] | null>(null);
  const resolver = useRef<((yes: boolean) => void) | null>(null);
  const answer = (yes: boolean) => {
    const done = resolver.current;
    resolver.current = null;
    setItems(null);
    done?.(yes);
  };
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      resolver.current?.(false); // left the screen: nothing is replaced
      resolver.current = null;
    };
  }, []);
  const confirmReplace = (list: PendingPromise[]) =>
    new Promise<boolean>((resolve) => {
      if (gone.current) return resolve(false);
      resolver.current = resolve;
      setItems(list);
    });

  const box = items ? (
    <View style={[k.card, { borderColor: colors.warn }]} accessibilityRole="alert">
      <Text style={k.name}>{t('wp58.replace.title')}</Text>
      <Text style={k.sub}>{t('wp58.replace.lead', { count: items.length })}</Text>
      {items.map((x) => {
        const got = receivedSoFar(x);
        return (
          <Text key={x.id} style={k.sub}>
            {x.installmentNo ? `${t('wp53.instalment', { no: x.installmentNo, of: x.installmentOf })}: ` : ''}
            {t('wp58.replace.line', { amount: formatINR(x.promisedAmount), date: x.promiseDate })}
            {got ? ` ${t('wp58.replace.received', { amount: formatINR(got) })}` : ''}
          </Text>
        );
      })}
      <Text style={k.sub}>{t('wp58.replace.foot')}</Text>
      <View style={k.row}>
        <Button label={t('wp58.replace.yes')} onPress={() => answer(true)} />
        <Button kind="ghost" label={t('wp58.replace.no')} onPress={() => answer(false)} />
      </View>
    </View>
  ) : null;

  return { confirmReplace, box, asking: items !== null };
}
