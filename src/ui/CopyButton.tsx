import { useState } from 'react';
import { Text } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { kit } from './kit';

/** Copies a value and says so, or says it could not (web: "Copy" next to a login). The phone keeps it until something else is copied. */
export function CopyButton({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const [done, setDone] = useState<'ok' | 'fail' | null>(null);
  const copy = async () => {
    try {
      setDone((await Clipboard.setStringAsync(value)) ? 'ok' : 'fail');
    } catch {
      setDone('fail');
    }
  };
  return (
    <>
      <Button kind="ghost" label={label} onPress={() => void copy()} />
      {done ? (
        <Text style={kit.sub} accessibilityRole="alert">
          {t(done === 'ok' ? 'wp56.copy.done' : 'wp56.copy.failed')}
        </Text>
      ) : null}
    </>
  );
}
