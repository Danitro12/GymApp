import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from '@expo/vector-icons/MaterialIcons';
import { COLORS } from '../data/theme';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import ScreenHeader from '../components/ScreenHeader';
import { notify } from '../utils/dialogs';

const errorKey = (code) => ({
  'auth/invalid-email': 'authErrInvalidEmail',
  'auth/missing-email': 'authErrInvalidEmail',
  'auth/user-not-found': 'authErrCredentials',
  'auth/wrong-password': 'authErrCredentials',
  'auth/invalid-credential': 'authErrCredentials',
  'auth/invalid-login-credentials': 'authErrCredentials',
  'auth/email-already-in-use': 'authErrEmailInUse',
  'auth/weak-password': 'authErrWeakPassword',
  'auth/too-many-requests': 'authErrTooMany',
  'auth/network-request-failed': 'authErrNetwork',
  'app/unavailable': 'authErrNetwork',
}[code] || 'authErrGeneric');

// Pantalla de cuenta. `gate`: se muestra al abrir la app sin sesión (con
// "Continuar sin cuenta"); si no, se abre desde Ajustes (con botón atrás).
export default function AuthScreen({ navigation, gate = false }) {
  const { t } = useLanguage();
  const {
    signIn, signUp, resetPassword, continueAsGuest, hasGuestData,
  } = useAuth();
  const [mode, setMode] = useState('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [importData, setImportData] = useState(true);
  const [deviceHasData, setDeviceHasData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { hasGuestData().then(setDeviceHasData); }, [hasGuestData]);
  useEffect(() => { setError(null); }, [mode]);

  const isSignup = mode === 'signup';

  const submit = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError(t.authErrInvalidEmail); return; }
    if (password.length < 6) { setError(t.authErrWeakPassword); return; }
    if (isSignup && password !== confirm) { setError(t.authErrMismatch); return; }
    setBusy(true);
    try {
      if (isSignup) await signUp(email, password);
      else await signIn(email, password, { importDeviceData: deviceHasData && importData });
      // Al iniciar sesión la app recarga sus datos y vuelve a Inicio sola.
    } catch (e) {
      setError(t[errorKey(e?.code)] || t.authErrGeneric);
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError(t.authErrResetNeedsEmail); return; }
    try {
      await resetPassword(email);
      notify(t.authResetSentTitle, t.authResetSent);
    } catch (e) {
      setError(t[errorKey(e?.code)] || t.authErrGeneric);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      {!gate && navigation && <ScreenHeader onBack={() => navigation.goBack()} title={t.account} />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <View style={styles.logo}><Icon name="fitness-center" size={34} color={COLORS.white} /></View>
            <Text style={styles.appName}>GymApp</Text>
            <Text style={styles.tagline}>{t.authTagline}</Text>
          </View>

          <View style={styles.segment}>
            {['signup', 'signin'].map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.segBtn, mode === m && styles.segBtnActive]}
                onPress={() => setMode(m)}
                activeOpacity={0.85}
              >
                <Text style={[styles.segText, mode === m && styles.segTextActive]}>
                  {m === 'signup' ? t.createAccount : t.signIn}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>{t.email}</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="tu@email.com"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="email-address"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            selectionColor={COLORS.orange}
          />

          <Text style={styles.label}>{t.password}</Text>
          <View style={styles.passRow}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              value={password}
              onChangeText={setPassword}
              placeholder={isSignup ? t.passwordMin : '••••••••'}
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              textContentType={isSignup ? 'newPassword' : 'password'}
              selectionColor={COLORS.orange}
              onSubmitEditing={isSignup ? undefined : submit}
            />
            <TouchableOpacity onPress={() => setShowPassword((v) => !v)} style={styles.eye} accessibilityLabel={t.showPassword}>
              <Icon name={showPassword ? 'visibility-off' : 'visibility'} size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          {isSignup && (
            <>
              <Text style={[styles.label, { marginTop: 14 }]}>{t.confirmPassword}</Text>
              <TextInput
                style={styles.input}
                value={confirm}
                onChangeText={setConfirm}
                placeholder="••••••••"
                placeholderTextColor={COLORS.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                textContentType="newPassword"
                selectionColor={COLORS.orange}
                onSubmitEditing={submit}
              />
            </>
          )}

          {deviceHasData && isSignup && (
            <View style={styles.infoBox}>
              <Icon name="cloud-upload" size={20} color={COLORS.green} />
              <Text style={styles.infoText}>{t.authKeepDataSignup}</Text>
            </View>
          )}
          {deviceHasData && !isSignup && (
            <TouchableOpacity style={styles.checkRow} onPress={() => setImportData((v) => !v)} activeOpacity={0.8}>
              <View style={[styles.checkbox, importData && styles.checkboxOn]}>
                {importData && <Icon name="check" size={16} color={COLORS.white} />}
              </View>
              <Text style={styles.checkText}>{t.authImportDeviceData}</Text>
            </TouchableOpacity>
          )}

          {!!error && (
            <View style={styles.errorBox}>
              <Icon name="error-outline" size={18} color="#fca5a5" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <TouchableOpacity style={[styles.primary, busy && { opacity: 0.7 }]} onPress={submit} disabled={busy} activeOpacity={0.85}>
            {busy ? <ActivityIndicator color={COLORS.white} /> : (
              <Text style={styles.primaryText}>{isSignup ? t.createAccount : t.signIn}</Text>
            )}
          </TouchableOpacity>

          {!isSignup && (
            <TouchableOpacity onPress={forgot} style={styles.linkBtn}>
              <Text style={styles.link}>{t.forgotPassword}</Text>
            </TouchableOpacity>
          )}

          {gate && (
            <View style={styles.guestBox}>
              <TouchableOpacity onPress={continueAsGuest} style={styles.linkBtn} disabled={busy}>
                <Text style={styles.guestLink}>{t.continueWithoutAccount}</Text>
              </TouchableOpacity>
              <Text style={styles.guestNote}>{t.continueWithoutAccountNote}</Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 24, paddingTop: 20, maxWidth: 480, width: '100%', alignSelf: 'center' },
  brand: { alignItems: 'center', marginBottom: 24 },
  logo: { width: 68, height: 68, borderRadius: 20, backgroundColor: COLORS.orange, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  appName: { color: COLORS.white, fontSize: 28, fontWeight: '800' },
  tagline: { color: COLORS.textSecondary, fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  segment: { flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 12, padding: 4, marginBottom: 20 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  segBtnActive: { backgroundColor: COLORS.orange },
  segText: { color: COLORS.textSecondary, fontWeight: '700', fontSize: 14 },
  segTextActive: { color: COLORS.white },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  input: {
    backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.white, fontSize: 16, paddingHorizontal: 14, paddingVertical: 13, marginBottom: 14,
  },
  passRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eye: { width: 46, height: 48, borderRadius: 12, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border },
  infoBox: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: COLORS.green + '1a', borderRadius: 12, padding: 12, marginTop: 16 },
  infoText: { color: COLORS.white, fontSize: 13, flex: 1, lineHeight: 19 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { backgroundColor: COLORS.orange, borderColor: COLORS.orange },
  checkText: { color: COLORS.white, fontSize: 14, flex: 1 },
  errorBox: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#ef444418', borderRadius: 12, padding: 12, marginTop: 16 },
  errorText: { color: '#fca5a5', fontSize: 13, flex: 1 },
  primary: { backgroundColor: COLORS.orange, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 20, minHeight: 54, justifyContent: 'center' },
  primaryText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  linkBtn: { alignSelf: 'center', paddingVertical: 12 },
  link: { color: COLORS.orange, fontSize: 14, fontWeight: '600' },
  guestBox: { marginTop: 18, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border, alignItems: 'center' },
  guestLink: { color: COLORS.textSecondary, fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
  guestNote: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center', marginTop: -4 },
});
