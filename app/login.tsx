import { type ComponentRef, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { config, isConfigured } from '@/config';
import { LanguagePicker } from '@/ui/LanguagePicker';

// The web sign-in page's layout (misty hero, big headline, pill button, white sheet) in the app's blue.
const ACCENT = '#2a6496';
const ON_ACCENT = '#ffffff';
const INK = '#0d1a12';
const INK2 = '#4c5a51';
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

export default function Login() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn, signInWithPassword } = useAuth();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const sheetY = useRef(0);
  // The keyboard shrinks the list: bring the sign-in sheet to the top so the fields stay in view.
  const listHeight = useRef(0);
  const showSheet = (height: number) => {
    if (height < listHeight.current) {
      // Wait a moment: Android first scrolls to the focused field by itself.
      setTimeout(() => scroll.current?.scrollTo({ y: sheetY.current - insets.top, animated: true }), 250);
    }
    listHeight.current = height;
  };
  const byPassword = config.passwordLogin;
  const ready = isConfigured() && !busy && (!byPassword || (name.trim() !== '' && password !== ''));

  const submit = async () => {
    if (!byPassword) {
      void signIn(name.trim() || undefined);
      return;
    }
    setBusy(true);
    setError('');
    const r = await signInWithPassword(name.trim(), password);
    setBusy(false);
    if (r !== 'ok') setError(t(`login.${r}`));
  };

  return (
    <KeyboardAvoidingView style={s.root} behavior="padding">
      <ScrollView
        ref={scroll}
        onLayout={(e) => showSheet(e.nativeEvent.layout.height)}
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.hero}>
          <View style={s.hillBack} />
          <View style={s.hillFront} />
          <View style={s.nav}>
            <Image
              source={require('../assets/brand/agro360-mark.png')}
              style={s.mark}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <Text style={s.brand}>{t('app.name')}</Text>
          </View>
          <View style={s.copy}>
            <Text style={s.tag}>{t('login.tag')}</Text>
            <Text style={s.h1} accessibilityRole="header">
              {t('login.headline')}
            </Text>
            <Text style={s.lead}>{t('login.lead')}</Text>
          </View>
        </View>

        <View
          style={[s.sheet, { paddingBottom: 24 + insets.bottom }]}
          onLayout={(e) => {
            sheetY.current = e.nativeEvent.layout.y;
          }}
        >
          <Text style={s.sheetTitle}>{t('login.title')}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={byPassword ? t('login.username') : t('login.hint')}
            placeholderTextColor={INK2}
            accessibilityLabel={byPassword ? t('login.username') : t('login.hint')}
            autoCapitalize="none"
            autoCorrect={false}
            style={s.input}
          />
          {byPassword && (
            <View style={[s.input, s.passwordBox]}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder={t('login.password')}
                placeholderTextColor={INK2}
                accessibilityLabel={t('login.password')}
                secureTextEntry={!show}
                autoCapitalize="none"
                autoCorrect={false}
                onSubmitEditing={() => ready && void submit()}
                style={s.passwordInput}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(show ? 'login.hide' : 'login.show')}
                hitSlop={12}
                onPress={() => setShow((v) => !v)}
              >
                <Text style={s.toggle}>{t(show ? 'login.hideShort' : 'login.showShort')}</Text>
              </Pressable>
            </View>
          )}
          {error !== '' && (
            <Text style={s.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
          {!isConfigured() && <Text style={s.error}>{t('login.notConfigured')}</Text>}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('login.button')}
            disabled={!ready}
            onPress={() => void submit()}
            style={[s.pill, !ready && s.pillOff]}
          >
            <Text style={s.pillTxt}>{busy ? t('login.signingIn') : t('login.title')}</Text>
            <View style={s.arrow}>
              <Text style={s.arrowTxt}>→</Text>
            </View>
          </Pressable>

          <Pressable accessibilityRole="button" onPress={() => router.push('/portal' as never)} hitSlop={8}>
            <Text style={s.farmer}>{t('wp63.farmer')}</Text>
          </Pressable>

          <LanguagePicker />
          <Image
            source={require('../assets/brand/medhavya-logo.jpg')}
            accessibilityLabel="Medhavya Systems"
            style={s.logo}
            resizeMode="contain"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#e3ecf5' },
  scroll: { flexGrow: 1 },
  hero: {
    backgroundColor: '#e3ecf5',
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 96,
    overflow: 'hidden',
  },
  hillBack: {
    position: 'absolute',
    left: -60,
    right: -60,
    bottom: -40,
    height: 170,
    borderRadius: 400,
    backgroundColor: '#b7c7d8',
    opacity: 0.55,
  },
  hillFront: {
    position: 'absolute',
    left: -100,
    right: -20,
    bottom: -90,
    height: 170,
    borderRadius: 400,
    backgroundColor: '#8fabc6',
    opacity: 0.6,
  },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 30, height: 52 },
  farmer: { textAlign: 'center', color: ACCENT, fontSize: 15, fontWeight: '700', paddingVertical: 8 },
  brand: { fontSize: 19, fontWeight: '700', color: INK, letterSpacing: -0.3 },
  copy: { marginTop: 36, gap: 14 },
  tag: {
    alignSelf: 'flex-start',
    fontFamily: MONO,
    fontSize: 11,
    letterSpacing: 1.2,
    color: ON_ACCENT,
    backgroundColor: ACCENT,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  h1: { fontSize: 36, lineHeight: 38, fontWeight: '700', color: '#0b150f', letterSpacing: -1.2 },
  lead: { fontSize: 15, lineHeight: 23, color: '#263445' },
  sheet: {
    flex: 1,
    backgroundColor: '#fff',
    marginTop: -32,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    gap: 14,
    elevation: 8,
  },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: INK, letterSpacing: -0.5 },
  input: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(13,26,18,0.16)',
    backgroundColor: '#f3f6f9',
    paddingHorizontal: 16,
    fontSize: 16,
    color: INK,
  },
  passwordBox: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  passwordInput: { flex: 1, alignSelf: 'stretch', padding: 0, fontSize: 16, color: INK },
  toggle: { color: '#2a6496', fontSize: 14, fontWeight: '700' },
  error: { color: '#b4232a', fontSize: 14 },
  pill: {
    minHeight: 54,
    borderRadius: 999,
    backgroundColor: ACCENT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 24,
    paddingRight: 6,
  },
  pillOff: { opacity: 0.5 },
  pillTxt: { fontSize: 16, fontWeight: '700', color: ON_ACCENT },
  arrow: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: ON_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowTxt: { color: ACCENT, fontSize: 20, fontWeight: '700' },
  logo: { width: '100%', height: 70, marginTop: 4 },
});
