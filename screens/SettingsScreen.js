import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../data/theme';
import { useLanguage } from '../context/LanguageContext';
import Icon from '@expo/vector-icons/MaterialIcons';
import { clearAllData } from '../data/storage';
import { useAuth } from '../context/AuthContext';
import { confirmAsync } from '../utils/dialogs';
import { fmt } from '../utils/text';

const LANGUAGES = [
  { code: 'en', flag: 'US', name: 'English', native: 'English' },
  { code: 'es', flag: 'ES', name: 'Español', native: 'Spanish' },
];
const DEBUG = __DEV__;

const agoText = (ts, t) => {
  if (!ts) return '';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return t.justNow;
  if (mins < 60) return fmt(t.minutesAgo, { n: mins });
  return fmt(t.hoursAgo, { n: Math.floor(mins / 60) });
};

// Tarjeta "Cuenta": estado de la sesión y de la sincronización.
function AccountCard({ navigation }) {
  const { t } = useLanguage();
  const {
    status, user, cloudAvailable, syncState, syncNow, signOut,
  } = useAuth();
  if (!cloudAvailable) return null;

  if (status !== 'signedIn') {
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.iconWrap}><Icon name="cloud-off" size={22} color={COLORS.orange} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t.account}</Text>
            <Text style={styles.cardSub}>{t.guestAccountDesc}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.accountBtn} onPress={() => navigation.navigate('Auth')} activeOpacity={0.85}>
          <Icon name="login" size={18} color={COLORS.white} />
          <Text style={styles.accountBtnText}>{t.signInOrCreate}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const statusLine = syncState.syncing
    ? t.syncing
    : syncState.error && !syncState.lastSyncAt
      ? t.syncPending
      : fmt(t.syncedAgo, { ago: agoText(syncState.lastSyncAt, t) });

  const handleSignOut = async () => {
    const ok = await confirmAsync(t.signOutQ, t.signOutMsg, { confirmText: t.signOut, cancelText: t.cancel });
    if (ok) await signOut();
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconWrap, styles.avatar]}>
          <Text style={styles.avatarText}>{(user?.email || '?')[0].toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>{user?.email}</Text>
          <View style={styles.syncRow}>
            <Icon
              name={syncState.syncing ? 'sync' : (syncState.error ? 'cloud-off' : 'cloud-done')}
              size={14}
              color={syncState.error ? COLORS.orange : COLORS.green}
            />
            <Text style={styles.cardSub}>{statusLine}</Text>
          </View>
        </View>
      </View>
      <View style={styles.accountActions}>
        <TouchableOpacity style={[styles.accountBtn, styles.accountBtnGhost]} onPress={() => syncNow(true)} disabled={syncState.syncing} activeOpacity={0.85}>
          <Icon name="sync" size={18} color={COLORS.white} />
          <Text style={styles.accountBtnText}>{t.syncNow}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.accountBtn, styles.accountBtnGhost]} onPress={handleSignOut} activeOpacity={0.85}>
          <Icon name="logout" size={18} color="#f87171" />
          <Text style={[styles.accountBtnText, { color: '#f87171' }]}>{t.signOut}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
export default function SettingsScreen({ navigation }) {
  const { language, setLanguage, t } = useLanguage();
  const [shouldClear, setShouldClear] = useState(false);

  useEffect(() => {
    if (shouldClear) {
      clearAllData();
      console.log('✅ Datos borrados completamente');
      setShouldClear(false);
    }
  }, [shouldClear]);
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <Text style={styles.title}>{t.settingsTitle}</Text>
        <Text style={styles.sub}>{t.settingsSubtitle}</Text>

        <AccountCard navigation={navigation} />
        <View style={{ height: 15 }} />

        {/* Language card */}
        <View style={styles.card}>
          {/* Card header */}
          <View style={styles.cardHeader}>
            <View style={styles.iconWrap}>
              <Text style={styles.iconEmoji}>🌐</Text>
            </View>
            <View>
              <Text style={styles.cardTitle}>{t.language}</Text>
              <Text style={styles.cardSub}>{t.chooseLanguage}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Language options */}
          {LANGUAGES.map((lang) => {
            const selected = language === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langRow, selected && styles.langRowSelected]}
                onPress={() => setLanguage(lang.code)}
                activeOpacity={0.75}
              >
                {/* Flag badge */}
                <View style={[styles.flagBadge, selected && styles.flagBadgeSelected]}>
                  <Text style={styles.flagText}>{lang.flag}</Text>
                </View>

                {/* Name */}
                <View style={styles.langInfo}>
                  <Text style={[styles.langName, selected && styles.langNameSelected]}>
                    {lang.name}
                  </Text>
                  <Text style={styles.langNative}>{lang.native}</Text>
                </View>

                {/* Check */}
                {selected && (
                  <View style={styles.checkCircle}>
                    <Text style={styles.checkMark}>✓</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}



        </View>

        {/* Datos: importar / exportar */}
        <View style={{ height: 15 }} />
        <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Data')} activeOpacity={0.85}>
          <View style={[styles.cardHeader, { marginBottom: 0 }]}>
            <View style={styles.iconWrap}>
              <Icon name="import-export" size={22} color={COLORS.orange} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{t.dataMenu}</Text>
              <Text style={styles.cardSub}>{t.dataMenuSub}</Text>
            </View>
            <Icon name="chevron-right" size={24} color={COLORS.textSecondary} />
          </View>
        </TouchableOpacity>

        {DEBUG && (
          <>
            <View style={{ height: 15 }} />
            <View style={styles.card}>
              <TouchableOpacity
                key={123}
                style={[styles.langRow]}
                activeOpacity={0.75}
                onPress={() => setShouldClear(true)}
              >
                <View style={styles.langInfo}>
                  <Text style={[styles.langName]}>
                    🗑️ Clean Data (DEBUG)
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { padding: 20, paddingTop: 24 },

  title: { color: COLORS.white, fontSize: 28, fontWeight: '800', marginBottom: 4 },
  sub: { color: COLORS.textSecondary, fontSize: 14, marginBottom: 28 },

  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.orange + '22', // naranja con transparencia
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconEmoji: { fontSize: 20 },
  avatar: { backgroundColor: COLORS.orange },
  avatarText: { color: COLORS.white, fontSize: 18, fontWeight: '800' },
  syncRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  accountActions: { flexDirection: 'row', gap: 10 },
  accountBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: COLORS.orange, borderRadius: 12, paddingVertical: 12,
  },
  accountBtnGhost: { backgroundColor: COLORS.cardDark, borderWidth: 1, borderColor: COLORS.border },
  accountBtnText: { color: COLORS.white, fontSize: 14, fontWeight: '700' },
  cardTitle: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },

  divider: { height: 1, backgroundColor: COLORS.border, marginBottom: 12 },

  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardDark,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 12,
  },
  langRowSelected: {
    borderColor: COLORS.orange,
    backgroundColor: COLORS.orange + '15',
  },

  flagBadge: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flagBadgeSelected: {
    backgroundColor: COLORS.orange,
  },
  flagText: { color: COLORS.white, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },

  langInfo: { flex: 1 },
  langName: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  langNameSelected: { color: COLORS.orange },
  langNative: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },

  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { color: COLORS.white, fontSize: 14, fontWeight: '800' },
});
