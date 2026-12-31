import { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatINR } from '@/money';
import { Card, Chips, Field, Page, kit, useStk } from '../stk/kit';
import { calcGst, GST_RATES } from './calc';

/** The web's GST calculator. It works on the phone only: it reads and writes no business data. */
export default function GstCalculatorScreen() {
  const { t } = useTranslation();
  const { can } = useStk();
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('18');
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const r = amount.trim() === '' ? undefined : calcGst(amount, rate, mode);
  return (
    <Page title={t('wp46.gstTitle')} allowed={can('tax.gst_calculator.use')}>
      <Card>
        <Chips
          label={t('wp46.mode')}
          options={[
            { id: 'add', label: t('wp46.add') },
            { id: 'remove', label: t('wp46.remove') },
          ]}
          value={mode}
          onChange={(v) => setMode(v as 'add' | 'remove')}
        />
        <Field label={t('wp46.amount')} value={amount} onChange={setAmount} keyboard="decimal-pad" />
        <Chips
          label={t('wp46.rates')}
          options={GST_RATES.map((x) => ({ id: x, label: `${x}%` }))}
          value={rate}
          onChange={setRate}
        />
        <Field label={t('wp46.gstRate')} value={rate} onChange={setRate} keyboard="decimal-pad" />
        {r === null ? <Text style={kit.sub}>{t('wp46.badNumbers')}</Text> : null}
        {r ? (
          <>
            <Text style={kit.sub}>{t('wp46.net', { amount: formatINR(r.net) })}</Text>
            <Text style={kit.sub}>{t('wp46.gst', { amount: formatINR(r.gst) })}</Text>
            <Text style={kit.name}>{t('wp46.gross', { amount: formatINR(r.total) })}</Text>
          </>
        ) : null}
      </Card>
    </Page>
  );
}
