import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/Button';
import { Check } from '@/ui/kit';
import { k } from '../admin/kit';
import { generatePassword, passwordProblems, PASSWORD_MAX, type Who } from './logic';

/** True when the two boxes hold a password the rules accept. */
export const passwordReady = (password: string, confirm: string, who: Who) =>
  passwordProblems(password, who).length === 0 && password === confirm;

/** Password and confirm, "generate", "show", and a live note of what the rules still ask for. The values stay with the caller. */
export function PasswordFields({
  password,
  confirm,
  onChange,
  who,
}: {
  password: string;
  confirm: string;
  onChange: (password: string, confirm: string) => void;
  who: Who;
}) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const problems = [
    ...(password ? passwordProblems(password, who).map((p) => t(`wp47.problem.${p}`)) : []),
    ...(confirm && confirm !== password ? [t('wp47.problem.mismatch')] : []),
  ];
  const box = (label: string, value: string, set: (v: string) => void) => (
    <View style={s.gap}>
      <Text style={k.sub}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={set}
        accessibilityLabel={label}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        maxLength={PASSWORD_MAX}
        style={k.input}
      />
    </View>
  );
  return (
    <>
      {box(t('wp47.newPassword'), password, (v) => onChange(v, confirm))}
      {box(t('wp47.confirmPassword'), confirm, (v) => onChange(password, v))}
      <Button
        kind="ghost"
        label={t('wp47.generate')}
        onPress={() => {
          const g = generatePassword(Crypto.getRandomBytes, who);
          onChange(g, g);
          setShow(true);
        }}
      />
      <Check label={t('wp47.showTyped')} value={show} onChange={setShow} />
      {password ? (
        <Text style={problems.length ? k.error : k.sub}>
          {problems.length ? t('wp47.needs', { list: problems.join('; ') }) : t('wp47.good')}
        </Text>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({ gap: { gap: 4 } });
