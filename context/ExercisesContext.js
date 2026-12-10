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
} from '../data/storage';
import { onDataSynced } from '../data/events';

const ExercisesContext = createContext(null);

const newCustomId = () => `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function ExercisesProvider({ children }) {
  const [customExercises, setCustomExercises] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(() => loadCustomExercises().then((list) => {
    registerCustomExercises(list);
    setCustomExercises(list);
    setLoaded(true);
  }), []);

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
  }), [loaded, allExercises, customExercises, addCustomExercise, updateCustomExercise, deleteCustomExercise]);

  return <ExercisesContext.Provider value={value}>{children}</ExercisesContext.Provider>;
}

export const useExercises = () => useContext(ExercisesContext);
