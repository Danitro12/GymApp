import { useCallback } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useWorkout } from '../context/WorkoutContext';
import { confirmAsync, notify } from '../utils/dialogs';
import { fmt } from '../utils/text';
import { loadHistory, loadVariants } from '../data/storage';
import { lastVariantFor } from '../data/variants';

// Para cada ejercicio, la máquina usada la última vez (si sigue existiendo).
const variantDefaults = async (routine) => {
  const [history, variants] = await Promise.all([loadHistory(), loadVariants()]);
  const live = variants.filter((v) => !v.deleted);
  const byId = new Map(live.map((v) => [v.id, v]));
  const out = {};
  (routine.exercises || []).forEach((ex) => {
    const own = new Set(live.filter((v) => v.exerciseId === ex.exerciseId).map((v) => v.id));
    const id = lastVariantFor(history, ex.exerciseId, own);
    if (id) out[ex.exerciseId] = { id, name: byId.get(id).name };
  });
  return out;
};

// Empieza una rutina. Si ya hay un entreno en curso:
//  - de la misma rutina → simplemente vuelve a él;
//  - de otra → pregunta antes de descartarlo.
export default function useStartWorkout(navigation) {
  const { t } = useLanguage();
  const { session, startWorkout, discardWorkout } = useWorkout();

  return useCallback(async (routine) => {
    if (!routine?.exercises?.length) {
      notify(routine?.name || t.routine, t.emptyRoutine);
      return;
    }
    if (session) {
      if (session.routine.id === routine.id) {
        navigation.navigate('ActiveWorkout');
        return;
      }
      const ok = await confirmAsync(
        t.replaceWorkoutQ,
        fmt(t.replaceWorkoutMsg, { name: session.routine.name }),
        { confirmText: t.start, cancelText: t.cancel, destructive: true },
      );
      if (!ok) return;
      await discardWorkout();
    }
    let defaults = {};
    try { defaults = await variantDefaults(routine); } catch (e) { console.warn(e); }
    startWorkout(routine, defaults);
    navigation.navigate('ActiveWorkout');
  }, [session, startWorkout, discardWorkout, navigation, t]);
}
