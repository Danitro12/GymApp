// Inicialización de Firebase en iOS/Android: la sesión se guarda en
// AsyncStorage para no tener que iniciar sesión cada vez que se abre la app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeApp, getApps } from 'firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence } from 'firebase/auth';
import { initializeFirestore, getFirestore } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';

let cached = null;

export const getFirebase = () => {
  if (cached) return cached;
  try {
    const existing = getApps()[0];
    const app = existing || initializeApp(firebaseConfig);
    let auth;
    try {
      auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
    } catch {
      auth = getAuth(app);
    }
    let db;
    try {
      db = initializeFirestore(app, { ignoreUndefinedProperties: true });
    } catch {
      db = getFirestore(app);
    }
    cached = { app, auth, db };
  } catch (e) {
    console.error('Firebase init failed:', e);
    cached = null;
  }
  return cached;
};
