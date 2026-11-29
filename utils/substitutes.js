// ─── Ejercicios equivalentes (para cambiar uno durante el entreno) ────────────
// Un ejercicio vale como sustituto si trabaja de forma importante el músculo
// PRINCIPAL del original (al menos un 30% de su trabajo, o es su músculo
// principal). Se ordenan por parecido del reparto muscular completo
// (similitud coseno entre los dos repartos).

const MIN_PRIMARY_SHARE = 0.3;

export const primaryMuscle = (exercise) => {
  const entries = Object.entries(exercise?.muscles || {}).filter(([, v]) => v > 0);
  if (!entries.length) return null;
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
};

const cosine = (a = {}, b = {}) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let dot = 0;
  let na = 0;
  let nb = 0;
  keys.forEach((k) => {
    const x = a[k] || 0;
    const y = b[k] || 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  });
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
};

/**
 * @returns {Array<{ exercise, similarity: number, primaryShare: number }>}
 */
export const findSubstitutes = (original, allExercises, { excludeIds = [] } = {}) => {
  const primary = primaryMuscle(original);
  if (!primary) return [];
  const exclude = new Set([original.id, ...excludeIds]);
  return allExercises
    .filter((ex) => !exclude.has(ex.id) && !ex.deleted)
    .map((ex) => {
      const share = ex.muscles?.[primary] || 0;
      const isItsPrimary = primaryMuscle(ex) === primary;
      return {
        exercise: ex,
        primaryShare: share,
        covers: share >= MIN_PRIMARY_SHARE || (isItsPrimary && share > 0),
        similarity: cosine(original.muscles, ex.muscles),
      };
    })
    .filter((c) => c.covers)
    .sort((a, b) => b.similarity - a.similarity || b.primaryShare - a.primaryShare);
};

export const similarityLevel = (similarity) => {
  if (similarity >= 0.9) return 'high';
  if (similarity >= 0.7) return 'medium';
  return 'low';
};
