import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Ámbito de los datos ──────────────────────────────────────────────────────
// Sin cuenta ("guest") los datos se guardan con las claves de siempre, así que
// lo que ya tenías en el móvil sigue intacto. Con cuenta, cada usuario tiene sus
// propias claves locales (@gymapp_u_<uid>_...) que se sincronizan con la nube.

const GUEST = 'guest';
let scope = GUEST;
let changeListener = null;

const BASE = {
  ROUTINES: 'routines',
  HISTORY: 'history',
  RECORDS: 'records',
  CUSTOM_EXERCISES: 'custom_exercises',
  ACTIVE_WORKOUT: 'active_workout',
  VARIANTS: 'variants',
};

const keyFor = (name, s = scope) => (s === GUEST ? `@gymapp_${name}` : `@gymapp_u_${s}_${name}`);
const allKeys = (s = scope) => Object.values(BASE).map((n) => keyFor(n, s));

export const setStorageScope = (uid) => { scope = uid || GUEST; };
export const getStorageScope = () => scope;
export const isGuestScope = () => scope === GUEST;

// La capa de sincronización se apunta aquí para enterarse de cada cambio local.
export const setChangeListener = (fn) => { changeListener = fn; };
const notify = (type, payload) => {
  if (scope === GUEST || !changeListener) return;
  try { changeListener(type, payload); } catch (e) { console.error('sync listener', e); }
};

const readJSON = async (key, fallback) => {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.error(`Error reading ${key}:`, e);
    return fallback;
  }
};

const writeJSON = async (key, value) => {
  await AsyncStorage.setItem(key, JSON.stringify(value));
  return value;
};

// ─── Acceso "en bruto" para sincronizar / migrar ──────────────────────────────
// Incluye los borrados (tombstones) y el estado del entreno activo tal cual.
export const readScopeData = async (s = scope) => ({
  routines: await readJSON(keyFor(BASE.ROUTINES, s), []),
  history: await readJSON(keyFor(BASE.HISTORY, s), []),
  records: await readJSON(keyFor(BASE.RECORDS, s), {}),
  customExercises: await readJSON(keyFor(BASE.CUSTOM_EXERCISES, s), []),
  activeWorkout: await readJSON(keyFor(BASE.ACTIVE_WORKOUT, s), null),
  variants: await readJSON(keyFor(BASE.VARIANTS, s), []),
});

export const writeScopeData = async (data, s = scope) => {
  const pairs = [];
  if (data.routines) pairs.push([keyFor(BASE.ROUTINES, s), JSON.stringify(data.routines)]);
  if (data.history) pairs.push([keyFor(BASE.HISTORY, s), JSON.stringify(data.history)]);
  if (data.records) pairs.push([keyFor(BASE.RECORDS, s), JSON.stringify(data.records)]);
  if (data.customExercises) pairs.push([keyFor(BASE.CUSTOM_EXERCISES, s), JSON.stringify(data.customExercises)]);
  if ('activeWorkout' in data) pairs.push([keyFor(BASE.ACTIVE_WORKOUT, s), JSON.stringify(data.activeWorkout)]);
  if (data.variants) pairs.push([keyFor(BASE.VARIANTS, s), JSON.stringify(data.variants)]);
  if (pairs.length) await AsyncStorage.multiSet(pairs);
};

// ¿Hay algo guardado sin cuenta en este dispositivo?
export const guestHasData = async () => {
  const d = await readScopeData(GUEST);
  return (d.routines || []).some((r) => !r.deleted)
    || (d.history || []).length > 0
    || (d.customExercises || []).some((e) => !e.deleted)
    || !!d.activeWorkout?.routine;
};
export const readGuestData = () => readScopeData(GUEST);

// ─── EJERCICIOS PERSONALIZADOS ────────────────────────────────────────────────
// Misma forma que los del catálogo (muscles con ratios que suman 1), más
// `isCustom`, `imageUri` (data URI), `updatedAt` y `deleted` (borrado lógico,
// para que el historial antiguo siga mostrando el nombre).

export const loadCustomExercises = () => readJSON(keyFor(BASE.CUSTOM_EXERCISES), []);

export const saveCustomExercises = async (list, changed) => {
  await writeJSON(keyFor(BASE.CUSTOM_EXERCISES), list);
  if (changed) notify('customExercise', changed);
  return list;
};

// ─── MÁQUINAS (variantes de un ejercicio) ─────────────────────────────────────
export const loadVariants = () => readJSON(keyFor(BASE.VARIANTS), []);

export const saveVariants = async (list, changed) => {
  await writeJSON(keyFor(BASE.VARIANTS), list);
  if (changed) notify('variant', changed);
  return list;
};

// ─── RUTINAS ──────────────────────────────────────────────────────────────────
// Las rutinas borradas se guardan como { id, deleted: true, updatedAt } para que
// el borrado también llegue a los demás dispositivos.

const loadRoutinesRaw = () => readJSON(keyFor(BASE.ROUTINES), []);

export const loadRoutines = async () => (await loadRoutinesRaw()).filter((r) => !r.deleted);

export const saveRoutine = async (routine) => {
  try {
    const raw = await loadRoutinesRaw();
    const stamped = { ...routine, updatedAt: Date.now() };
    await writeJSON(keyFor(BASE.ROUTINES), [...raw.filter((r) => r.id !== stamped.id), stamped]);
    notify('routine', stamped);
    return loadRoutines();
  } catch (e) {
    console.error('Error saving routine:', e);
  }
};

export const updateRoutine = async (routine) => {
  try {
    const raw = await loadRoutinesRaw();
    const stamped = { ...routine, updatedAt: Date.now() };
    await writeJSON(keyFor(BASE.ROUTINES), raw.map((r) => (r.id === stamped.id ? stamped : r)));
    notify('routine', stamped);
    return loadRoutines();
  } catch (e) {
    console.error('Error updating routine:', e);
  }
};

export const deleteRoutine = async (routineId) => {
  try {
    const raw = await loadRoutinesRaw();
    const tombstone = { id: routineId, deleted: true, updatedAt: Date.now() };
    await writeJSON(keyFor(BASE.ROUTINES), raw.map((r) => (r.id === routineId ? tombstone : r)));
    notify('routine', tombstone);
    return loadRoutines();
  } catch (e) {
    console.error('Error deleting routine:', e);
  }
};

// Quita un ejercicio de todas las rutinas que lo usan. Devuelve cuántas cambió.
export const removeExerciseFromRoutines = async (exerciseId) => {
  const raw = await loadRoutinesRaw();
  const changedList = [];
  const updated = raw.map((r) => {
    if (r.deleted) return r;
    const exercises = (r.exercises || []).filter((ex) => ex.exerciseId !== exerciseId);
    if (exercises.length === (r.exercises || []).length) return r;
    const next = { ...r, exercises, updatedAt: Date.now() };
    changedList.push(next);
    return next;
  });
  if (changedList.length) {
    await writeJSON(keyFor(BASE.ROUTINES), updated);
    changedList.forEach((r) => notify('routine', r));
  }
  return changedList.length;
};

export const countRoutinesUsingExercise = async (exerciseId) => {
  const routines = await loadRoutines();
  return routines.filter((r) => (r.exercises || []).some((ex) => ex.exerciseId === exerciseId)).length;
};

// ─── ENTRENAMIENTO ACTIVO ─────────────────────────────────────────────────────
// Se guarda en cada cambio para sobrevivir a recargas. Al terminar o descartar
// se guarda { cleared: true, updatedAt } (y no se borra) para que los demás
// dispositivos sepan que ya no hay entreno en curso.

export const loadActiveWorkout = async () => {
  const v = await readJSON(keyFor(BASE.ACTIVE_WORKOUT), null);
  return v?.routine ? v : null;
};

export const saveActiveWorkout = async (session) => {
  try {
    await writeJSON(keyFor(BASE.ACTIVE_WORKOUT), session);
    notify('activeWorkout', session);
  } catch (e) {
    console.error('Error saving active workout:', e);
  }
};

export const clearActiveWorkout = async () => {
  try {
    const cleared = { cleared: true, updatedAt: Date.now() };
    await writeJSON(keyFor(BASE.ACTIVE_WORKOUT), cleared);
    notify('activeWorkout', cleared);
  } catch (e) {
    console.error('Error clearing active workout:', e);
  }
};

// ─── HISTORIAL ────────────────────────────────────────────────────────────────

export const loadHistory = () => readJSON(keyFor(BASE.HISTORY), []);

export const saveWorkoutToHistory = async (entry) => {
  try {
    const existing = await loadHistory();
    const updated = [entry, ...existing]; // más reciente primero
    await writeJSON(keyFor(BASE.HISTORY), updated);
    notify('history', entry);
    return updated;
  } catch (e) {
    console.error('Error saving history entry:', e);
  }
};

// ─── RÉCORDS ──────────────────────────────────────────────────────────────────
// { [routineId]: { [exerciseId]: { [setIndex]: { maxWeight, maxRepsAtMaxWeight } } } }

export const loadRecords = () => readJSON(keyFor(BASE.RECORDS), {});

export const loadRoutineRecords = async (routineId) => {
  const all = await loadRecords();
  return all[routineId] || {};
};

// ¿El récord b supera al a? (más peso, o mismo peso con más reps)
export const isBetterRecord = (a, b) => {
  if (!a) return !!b;
  if (!b) return false;
  return b.maxWeight > a.maxWeight || (b.maxWeight === a.maxWeight && b.maxRepsAtMaxWeight > a.maxRepsAtMaxWeight);
};

export const updateRoutineRecords = async (routineId, exerciseSets) => {
  try {
    const existing = await loadRecords();
    const updatedRoutine = { ...(existing[routineId] || {}) };

    exerciseSets.forEach((exercise) => {
      const exId = exercise.exerciseId;
      const exRecords = updatedRoutine[exId] ? { ...updatedRoutine[exId] } : {};
      exercise.sets.forEach((set, setIndex) => {
        const weight = Number(set.weight) || 0;
        const reps = Number(set.reps) || 0;
        if (weight === 0 && reps === 0) return;
        const candidate = { maxWeight: weight, maxRepsAtMaxWeight: reps };
        if (isBetterRecord(exRecords[setIndex], candidate)) exRecords[setIndex] = candidate;
      });
      if (Object.keys(exRecords).length > 0) updatedRoutine[exId] = exRecords;
    });

    const updated = { ...existing, [routineId]: updatedRoutine };
    await writeJSON(keyFor(BASE.RECORDS), updated);
    notify('records', updated);
    return updated;
  } catch (e) {
    console.error('Error updating routine records:', e);
  }
};

// ─── DEBUG: borrar los datos locales del ámbito actual ────────────────────────
export const clearAllData = async () => {
  try {
    await AsyncStorage.multiRemove(allKeys());
  } catch (e) {
    console.error('Error clearing all data:', e);
  }
};
