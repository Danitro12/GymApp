import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  EXERCISE_CATALOG,
  registerCustomExercises,
  getExerciseById,
} from '../data/exercises';
import {
  loadCustomExercises,
  saveCustomExercises,
  removeExerciseFromRoutines,
  loadVariants,
  saveVariants,
} from '../data/storage';
import { newVariantId } from '../data/variants';
import { onDataSynced } from '../data/events';

const ExercisesContext = createContext(null);

const newCustomId = () => `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function ExercisesProvider({ children }) {
  const [customExercises, setCustomExercises] = useState([]);
  const [variants, setVariants] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const [list, vars] = await Promise.all([loadCustomExercises(), loadVariants()]);
    registerCustomExercises(list);
    setCustomExercises(list);
    setVariants(vars);
    setLoaded(true);
  }, []);

  useEffect(() => { reload(); }, [reload]);
  // Si la sincronización trae ejercicios de otro dispositivo, recargamos.
  useEffect(() => onDataSynced(reload), [reload]);

  const persist = useCallback(async (list, changed) => {
    registerCustomExercises(list);
    setCustomExercises(list);
    await saveCustomExercises(list, changed);
  }, []);

  const addCustomExercise = useCallback(async (data) => {
    const exercise = {
      ...data,
      id: newCustomId(),
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: Date.now(),
    };
    await persist([...customExercises, exercise], exercise);
    return exercise;
  }, [customExercises, persist]);

  const updateCustomExercise = useCallback(async (id, data) => {
    let changed = null;
    const list = customExercises.map((e) => {
      if (e.id !== id) return e;
      changed = { ...e, ...data, id, isCustom: true, updatedAt: Date.now() };
      return changed;
    });
    await persist(list, changed);
  }, [customExercises, persist]);

  // Borrado lógico: se oculta de las listas y se quita de las rutinas, pero se
  // conserva para que el historial y los récords sigan mostrando su nombre.
  const deleteCustomExercise = useCallback(async (id) => {
    let changed = null;
    const list = customExercises.map((e) => {
      if (e.id !== id) return e;
      changed = { ...e, deleted: true, imageUri: null, deletedAt: new Date().toISOString(), updatedAt: Date.now() };
      return changed;
    });
    await persist(list, changed);
    await removeExerciseFromRoutines(id);
  }, [customExercises, persist]);

  // ── Máquinas de cada ejercicio ──
  // Se leen siempre de storage antes de escribir para no pisar cambios hechos
  // desde otra pantalla.
  const writeVariant = useCallback(async (mutate) => {
    const current = await loadVariants();
    const { list, changed } = mutate(current);
    setVariants(list);
    await saveVariants(list, changed);
    return changed;
  }, []);

  const addVariant = useCallback((exerciseId, name) => writeVariant((list) => {
    const changed = {
      id: newVariantId(), exerciseId, name: name.trim(), createdAt: new Date().toISOString(), updatedAt: Date.now(),
    };
    return { list: [...list, changed], changed };
  }), [writeVariant]);

  const renameVariant = useCallback((id, name) => writeVariant((list) => {
    let changed = null;
    const next = list.map((v) => {
      if (v.id !== id) return v;
      changed = { ...v, name: name.trim(), updatedAt: Date.now() };
      return changed;
    });
    return { list: next, changed };
  }), [writeVariant]);

  // Borrado lógico: el historial sigue mostrando el nombre de la máquina.
  const deleteVariant = useCallback((id) => writeVariant((list) => {
    let changed = null;
    const next = list.map((v) => {
      if (v.id !== id) return v;
      changed = { ...v, deleted: true, updatedAt: Date.now() };
      return changed;
    });
    return { list: next, changed };
  }), [writeVariant]);

  const variantsFor = useCallback(
    (exerciseId) => variants.filter((v) => v.exerciseId === exerciseId && !v.deleted)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    [variants],
  );
  const getVariant = useCallback((id) => variants.find((v) => v.id === id) || null, [variants]);

  // Lista visible: catálogo + personalizados no borrados.
  const allExercises = useMemo(
    () => [...customExercises.filter((e) => !e.deleted), ...EXERCISE_CATALOG],
    [customExercises],
  );

  const value = useMemo(() => ({
    loaded,
    allExercises,
    customExercises: customExercises.filter((e) => !e.deleted),
    getExercise: getExerciseById,
    addCustomExercise,
    updateCustomExercise,
    deleteCustomExercise,
    variants,
    variantsFor,
    getVariant,
    addVariant,
    renameVariant,
    deleteVariant,
  }), [loaded, allExercises, customExercises, addCustomExercise, updateCustomExercise, deleteCustomExercise,
    variants, variantsFor, getVariant, addVariant, renameVariant, deleteVariant]);

  return <ExercisesContext.Provider value={value}>{children}</ExercisesContext.Provider>;
}

export const useExercises = () => useContext(ExercisesContext);
