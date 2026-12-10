// Inicialización de Firebase (web). En móvil nativo se usa firebase.native.js.
import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, getFirestore } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';

let cached = null;

// Devuelve { app, auth, db } o null si Firebase no se puede iniciar. La app
// sigue funcionando sin cuenta si algo falla aquí.
export const getFirebase = () => {
  if (cached) return cached;
  try {
    const app = getApps()[0] || initializeApp(firebaseConfig);
    const auth = getAuth(app);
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
