// Web parity phase 54: the state of a franchise is picked from the GST state list, as on the web (apps/web/src/gst-states.js).
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { Chips, Field, Notice, kit } from '../hr/kit';
import { stateName, stateOptions } from './franchise-login';

export function StatePicker({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  const needle = find.trim().toLowerCase();
  const shown = stateOptions.filter((o) => o.label.toLowerCase().includes(needle));
  const name = value.trim() ? stateName(value.trim()) : t('wp54.state.none');
  return (
    <View style={{ gap: 6 }}>
      <Button
        kind="ghost"
        label={t('wp54.state.pick', { name })}
        onPress={() => {
          setFind('');
          setOpen(!open);
        }}
      />
      {open ? (
        <>
          <Field label={t('wp54.state.search')} value={find} onChange={setFind} />
          <Chips
            label={label}
            options={shown}
            value={value}
            onChange={(code) => {
              onChange(code);
              setOpen(false);
            }}
          />
        </>
      ) : null}
      {error ? <Notice tone="error" text={error} /> : null}
    </View>
  );
}
