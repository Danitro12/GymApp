// ─── Sincronización con Firestore ─────────────────────────────────────────────
// Estructura en la nube (solo accesible por su dueño, ver reglas):
//   users/{uid}/routines/{routineId}
//   users/{uid}/customExercises/{exerciseId}
//   users/{uid}/history/{entryId}
//   users/{uid}/variants/{variantId}       (máquinas de cada ejercicio)
//   users/{uid}/state/records         { data, updatedAt }
//   users/{uid}/state/activeWorkout   { value, updatedAt }
// El dispositivo trabaja siempre con su copia local (funciona sin conexión) y:
//  - sube cada cambio en cuanto se hace, y
//  - al abrir la app / volver a ella hace una sincronización completa (fusión).
import {
  collection, doc, getDocs, getDoc, setDoc, writeBatch,
} from 'firebase/firestore';
import { getFirebase } from './firebase';
import { mergeData, sameData, ensureHistoryIds } from '../data/merge';
import { readScopeData, writeScopeData } from '../data/storage';

// Firestore no admite `undefined`: lo quitamos pasando por JSON.
const clean = (v) => JSON.parse(JSON.stringify(v ?? null));

const userRef = (db, uid) => doc(db, 'users', uid);

export const fetchCloud = async (uid) => {
  const { db } = getFirebase();
  const base = userRef(db, uid);
  const [routines, customExercises, history, records, active, variants] = await Promise.all([
    getDocs(collection(base, 'routines')),
    getDocs(collection(base, 'customExercises')),
    getDocs(collection(base, 'history')),
    getDoc(doc(base, 'state', 'records')),
    getDoc(doc(base, 'state', 'activeWorkout')),
    getDocs(collection(base, 'variants')),
  ]);
  return {
    routines: routines.docs.map((d) => d.data()),
    customExercises: customExercises.docs.map((d) => d.data()),
    history: history.docs.map((d) => d.data()),
    records: records.exists() ? (records.data().data || {}) : {},
    activeWorkout: active.exists() ? (active.data().value || null) : null,
    variants: variants.docs.map((d) => d.data()),
  };
};

const pushAll = async (uid, push, merged) => {
  const { db } = getFirebase();
  const base = userRef(db, uid);
  const ops = [];
  push.routines.forEach((r) => ops.push([doc(base, 'routines', r.id), r]));
  push.customExercises.forEach((e) => ops.push([doc(base, 'customExercises', e.id), e]));
  push.history.forEach((h) => ops.push([doc(base, 'history', h.id), h]));
  (push.variants || []).forEach((v) => ops.push([doc(base, 'variants', v.id), v]));
  if (push.records) ops.push([doc(base, 'state', 'records'), { data: merged.records, updatedAt: Date.now() }]);
  if (push.activeWorkout) {
    ops.push([doc(base, 'state', 'activeWorkout'), { value: merged.activeWorkout, updatedAt: merged.activeWorkout?.updatedAt || Date.now() }]);
  }
  // Un lote admite como mucho 500 escrituras.
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach(([ref, data]) => batch.set(ref, clean(data)));
    // eslint-disable-next-line no-await-in-loop
    await batch.commit();
  }
  await setDoc(base, { lastSyncAt: Date.now() }, { merge: true });
  return ops.length;
};

/**
 * Fusiona la copia local del usuario con la nube y sube lo que falte.
 * @returns {{ changedLocal: boolean, pushed: number }}
 */
export const fullSync = async (uid) => {
  const local = await readScopeData(uid);
  local.history = ensureHistoryIds(local.history);
  const cloud = await fetchCloud(uid);
  const { merged, push } = mergeData(local, cloud);
  const changedLocal = !sameData(
    {
      r: local.routines, c: local.customExercises, h: local.history, rec: local.records, a: local.activeWorkout, v: local.variants,
    },
    {
      r: merged.routines, c: merged.customExercises, h: merged.history, rec: merged.records, a: merged.activeWorkout, v: merged.variants,
    },
  );
  if (changedLocal) await writeScopeData(merged, uid);
  const pushed = await pushAll(uid, push, merged);
  return { changedLocal, pushed };
};

/**
 * Lleva los datos "sin cuenta" de este dispositivo a la copia local del usuario
 * (sin borrar los originales). La siguiente sincronización los sube.
 */
export const mergeGuestIntoUser = async (uid, guestData) => {
  const userLocal = await readScopeData(uid);
  const { merged } = mergeData(
    { ...guestData, history: ensureHistoryIds(guestData.history) },
    { ...userLocal, history: ensureHistoryIds(userLocal.history) },
  );
  await writeScopeData(merged, uid);
};

// ── Subida inmediata de cada cambio local ──
let activeTimer = null;
let activePending = null;

export const makeChangePusher = (uid) => (type, payload) => {
  const fb = getFirebase();
  if (!fb) return;
  const base = userRef(fb.db, uid);
  const fail = (e) => console.warn('Cloud push failed (se reintentará al sincronizar):', e?.code || e);
  switch (type) {
    case 'routine':
      setDoc(doc(base, 'routines', payload.id), clean(payload)).catch(fail);
      break;
    case 'customExercise':
      setDoc(doc(base, 'customExercises', payload.id), clean(payload)).catch(fail);
      break;
    case 'history':
      setDoc(doc(base, 'history', payload.id), clean(payload)).catch(fail);
      break;
    case 'variant':
      setDoc(doc(base, 'variants', payload.id), clean(payload)).catch(fail);
      break;
    case 'records':
      setDoc(doc(base, 'state', 'records'), clean({ data: payload, updatedAt: Date.now() })).catch(fail);
      break;
    case 'activeWorkout':
      // Durante el entreno hay muchos cambios seguidos: agrupamos (3 s), salvo
      // al terminar/descartar, que se sube al momento.
      activePending = payload;
      if (activeTimer) clearTimeout(activeTimer);
      activeTimer = setTimeout(() => {
        activeTimer = null;
        const value = activePending;
        setDoc(doc(base, 'state', 'activeWorkout'), clean({ value, updatedAt: value?.updatedAt || Date.now() })).catch(fail);
      }, payload?.cleared ? 0 : 3000);
      break;
    default:
  }
};

export const flushPendingPushes = () => {
  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = null;
    // La siguiente sincronización completa subirá el último estado.
  }
};
