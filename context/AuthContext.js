import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut as fbSignOut, sendPasswordResetEmail,
} from 'firebase/auth';
import { getFirebase } from '../services/firebase';
import {
  fullSync, mergeGuestIntoUser, makeChangePusher, flushPendingPushes,
} from '../services/sync';
import {
  setStorageScope, setChangeListener, guestHasData, readGuestData,
} from '../data/storage';
import { emitDataSynced } from '../data/events';

// ─── Cuenta y sincronización ──────────────────────────────────────────────────
// status:
//   'loading'   → arrancando / comprobando sesión
//   'signedOut' → sin sesión y sin haber elegido "continuar sin cuenta"
//   'guest'     → usando la app sin cuenta (como siempre, datos solo aquí)
//   'signedIn'  → con cuenta; datos locales del usuario + nube
// dataKey cambia al entrar/salir: la app vuelve a montar los contextos de datos.

const GUEST_KEY = '@gymapp_guest_mode';
const SYNC_THROTTLE_MS = 30 * 1000;
const INITIAL_SYNC_TIMEOUT_MS = 10 * 1000;

const AuthContext = createContext(null);

const withTimeout = (promise, ms) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
]);

export function AuthProvider({ children }) {
  const fb = useMemo(() => getFirebase(), []);
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [dataKey, setDataKey] = useState('init');
  const [syncState, setSyncState] = useState({ syncing: false, lastSyncAt: null, error: null });
  const [syncVersion, setSyncVersion] = useState(0);
  const migrateOnLogin = useRef(false);
  const lastSyncRef = useRef(0);
  const syncingRef = useRef(false);
  const uidRef = useRef(null);

  const runSync = useCallback(async (uid, { force = false, timeout } = {}) => {
    if (!uid || syncingRef.current) return null;
    if (!force && Date.now() - lastSyncRef.current < SYNC_THROTTLE_MS) return null;
    syncingRef.current = true;
    setSyncState((s) => ({ ...s, syncing: true }));
    try {
      const p = fullSync(uid);
      const res = timeout ? await withTimeout(p, timeout) : await p;
      lastSyncRef.current = Date.now();
      setSyncState({ syncing: false, lastSyncAt: Date.now(), error: null });
      return res;
    } catch (e) {
      console.warn('Sync failed:', e?.code || e?.message || e);
      setSyncState((s) => ({ ...s, syncing: false, error: e?.code || e?.message || 'error' }));
      return null;
    } finally {
      syncingRef.current = false;
    }
  }, []);

  // Sesión de Firebase
  useEffect(() => {
    let unsub = () => {};
    let cancelled = false;
    const goGuestOrSignedOut = async () => {
      setStorageScope(null);
      setChangeListener(null);
      uidRef.current = null;
      setUser(null);
      const guest = await AsyncStorage.getItem(GUEST_KEY);
      if (cancelled) return;
      setDataKey(`guest#${Date.now()}`);
      setStatus(guest === '1' || !fb ? 'guest' : 'signedOut');
    };

    if (!fb) {
      // Sin Firebase (p. ej. sin red al cargar el SDK): la app sigue sin cuenta.
      goGuestOrSignedOut();
      return () => { cancelled = true; };
    }

    unsub = onAuthStateChanged(fb.auth, async (u) => {
      if (!u) { await goGuestOrSignedOut(); return; }
      setStatus('loading');
      setStorageScope(u.uid);
      uidRef.current = u.uid;
      setUser(u);
      try {
        if (migrateOnLogin.current && await guestHasData()) {
          await mergeGuestIntoUser(u.uid, await readGuestData());
        }
      } catch (e) {
        console.error('Migration failed:', e);
      } finally {
        migrateOnLogin.current = false;
      }
      setChangeListener(makeChangePusher(u.uid));
      await runSync(u.uid, { force: true, timeout: INITIAL_SYNC_TIMEOUT_MS });
      if (cancelled) return;
      await AsyncStorage.removeItem(GUEST_KEY);
      setDataKey(`${u.uid}#${Date.now()}`);
      setStatus('signedIn');
    });
    return () => { cancelled = true; unsub(); };
  }, [fb, runSync]);

  // Sincronizar al volver a la app (máx. cada 30 s)
  const syncNow = useCallback(async (force = true) => {
    const uid = uidRef.current;
    if (!uid) return;
    const res = await runSync(uid, { force });
    if (res?.changedLocal) {
      setSyncVersion((v) => v + 1);
      emitDataSynced();
    }
  }, [runSync]);

  useEffect(() => {
    const onActive = () => { if (uidRef.current) syncNow(false); };
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') onActive(); });
    let removeWeb = () => {};
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVis = () => { if (document.visibilityState === 'visible') onActive(); };
      document.addEventListener('visibilitychange', onVis);
      removeWeb = () => document.removeEventListener('visibilitychange', onVis);
    }
    return () => { sub.remove(); removeWeb(); };
  }, [syncNow]);

  // ── Acciones ──
  const signUp = useCallback(async (email, password) => {
    if (!fb) throw Object.assign(new Error('unavailable'), { code: 'app/unavailable' });
    // Al crear la cuenta, todo lo que hay en este dispositivo se lleva a ella.
    migrateOnLogin.current = true;
    try {
      await createUserWithEmailAndPassword(fb.auth, email.trim(), password);
    } catch (e) {
      migrateOnLogin.current = false;
      throw e;
    }
  }, [fb]);

  const signIn = useCallback(async (email, password, { importDeviceData = true } = {}) => {
    if (!fb) throw Object.assign(new Error('unavailable'), { code: 'app/unavailable' });
    migrateOnLogin.current = importDeviceData;
    try {
      await signInWithEmailAndPassword(fb.auth, email.trim(), password);
    } catch (e) {
      migrateOnLogin.current = false;
      throw e;
    }
  }, [fb]);

  const resetPassword = useCallback(async (email) => {
    if (!fb) throw Object.assign(new Error('unavailable'), { code: 'app/unavailable' });
    await sendPasswordResetEmail(fb.auth, email.trim());
  }, [fb]);

  const signOut = useCallback(async () => {
    if (!fb) return;
    flushPendingPushes();
    if (uidRef.current) await runSync(uidRef.current, { force: true, timeout: 8000 });
    await fbSignOut(fb.auth);
  }, [fb, runSync]);

  const continueAsGuest = useCallback(async () => {
    await AsyncStorage.setItem(GUEST_KEY, '1');
    setStatus('guest');
  }, []);

  const value = useMemo(() => ({
    status,
    user,
    cloudAvailable: !!fb,
    dataKey,
    syncVersion,
    syncState,
    hasGuestData: guestHasData,
    signUp,
    signIn,
    signOut,
    resetPassword,
    continueAsGuest,
    syncNow,
  }), [status, user, fb, dataKey, syncVersion, syncState, signUp, signIn, signOut, resetPassword, continueAsGuest, syncNow]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

// Para recargar datos en pantallas cuando la sincronización trae cambios.
export const useSyncVersion = () => useContext(AuthContext)?.syncVersion ?? 0;
