// ─── Máquinas (variantes) de un ejercicio ─────────────────────────────────────
// Un mismo ejercicio puede hacerse en máquinas distintas (otro gimnasio, otra
// polea con más resistencia...). Cada máquina guardada es una variante:
//   { id, exerciseId, name, createdAt, updatedAt, deleted? }
// Los récords se guardan con la clave "ejercicio@máquina", así que cada
// máquina tiene los suyos; sin máquina se usa el id del ejercicio (como antes).

export const recordKey = (exerciseId, variantId) => (variantId ? `${exerciseId}@${variantId}` : exerciseId);

export const newVariantId = () => `v_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Máquina usada la última vez en ese ejercicio (null = la original). Se usa
// como valor por defecto al empezar un entreno: si estás una temporada en otro
// gimnasio, no tienes que elegirla cada vez.
export const lastVariantFor = (history, exerciseId, validIds) => {
  for (let i = 0; i < (history || []).length; i += 1) {
    const entry = history[i];
    const found = (entry.sets || []).find((ex) => ex.exerciseId === exerciseId);
    if (found) {
      const v = found.variantId || null;
      return v && validIds.has(v) ? v : null;
    }
  }
  return null;
};
