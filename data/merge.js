// ─── Fusión de datos (dispositivo ⇄ nube, o "sin cuenta" → cuenta) ────────────
// Reglas:
//  - Rutinas, ejercicios propios y máquinas: por id, gana la versión con `updatedAt` más
//    reciente (los borrados viajan como { deleted: true, updatedAt }).
//  - Historial: se unen todas las entradas por id (nunca se pierde un entreno).
//  - Récords: por cada serie se queda el mejor.
//  - Entreno en curso: gana el más reciente (incluido "ya no hay entreno").
// Es idempotente: fusionar dos veces lo mismo no duplica nada.

const ts = (x) => Number(x?.updatedAt) || 0;

// Id estable para entradas antiguas del historial que no tenían id.
const hashString = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) | 0; // eslint-disable-line no-bitwise
  return (h >>> 0).toString(36); // eslint-disable-line no-bitwise
};
export const ensureHistoryIds = (history) => (history || []).map((h) => (
  h && h.id ? h : { ...h, id: `h_legacy_${hashString(JSON.stringify(h))}` }
));

const mergeById = (localList, cloudList) => {
  const out = new Map();
  const push = [];
  const cloudMap = new Map((cloudList || []).filter((x) => x?.id).map((x) => [x.id, x]));
  (cloudList || []).forEach((x) => { if (x?.id) out.set(x.id, x); });
  (localList || []).forEach((x) => {
    if (!x?.id) return;
    const c = cloudMap.get(x.id);
    if (!c || ts(x) > ts(c)) {
      out.set(x.id, x);
      push.push(x);
    }
  });
  return { merged: [...out.values()], push };
};

const historySortKey = (h) => `${h.date || ''}|${h.startedAt || h.finishedAt || ''}|${h.id}`;

const mergeHistory = (localList, cloudList) => {
  const local = ensureHistoryIds(localList);
  const cloud = ensureHistoryIds(cloudList);
  const cloudIds = new Set(cloud.map((h) => h.id));
  const out = new Map(cloud.map((h) => [h.id, h]));
  const push = [];
  local.forEach((h) => {
    if (!cloudIds.has(h.id)) push.push(h);
    if (!out.has(h.id)) out.set(h.id, h);
  });
  const merged = [...out.values()].sort((a, b) => historySortKey(b).localeCompare(historySortKey(a)));
  return { merged, push };
};

const better = (a, b) => {
  if (!a) return b;
  if (!b) return a;
  if (b.maxWeight > a.maxWeight) return b;
  if (b.maxWeight === a.maxWeight && b.maxRepsAtMaxWeight > a.maxRepsAtMaxWeight) return b;
  return a;
};

export const mergeRecords = (a = {}, b = {}) => {
  const out = {};
  new Set([...Object.keys(a), ...Object.keys(b)]).forEach((routineId) => {
    const ra = a[routineId] || {};
    const rb = b[routineId] || {};
    out[routineId] = {};
    new Set([...Object.keys(ra), ...Object.keys(rb)]).forEach((exId) => {
      const ea = ra[exId] || {};
      const eb = rb[exId] || {};
      out[routineId][exId] = {};
      new Set([...Object.keys(ea), ...Object.keys(eb)]).forEach((setIdx) => {
        const best = better(ea[setIdx], eb[setIdx]);
        if (best) out[routineId][exId][setIdx] = best;
      });
    });
  });
  return out;
};

const stable = (v) => JSON.stringify(v, (k, val) => (
  val && typeof val === 'object' && !Array.isArray(val)
    ? Object.keys(val).sort().reduce((o, key) => { o[key] = val[key]; return o; }, {})
    : val
));
export const sameData = (a, b) => stable(a) === stable(b);

/**
 * @param local  datos de este dispositivo { routines, history, records, customExercises, activeWorkout }
 * @param remote datos de la nube (o del ámbito destino), misma forma
 * @returns {{ merged, push: { routines, history, customExercises, records: boolean, activeWorkout: boolean } }}
 */
export const mergeData = (local, remote) => {
  const r = mergeById(local.routines, remote.routines);
  const c = mergeById(local.customExercises, remote.customExercises);
  const v = mergeById(local.variants, remote.variants);
  const h = mergeHistory(local.history, remote.history);
  const records = mergeRecords(remote.records || {}, local.records || {});

  const la = local.activeWorkout || null;
  const ra = remote.activeWorkout || null;
  const activeWorkout = ts(la) > ts(ra) ? la : (ra || la);

  return {
    merged: {
      routines: r.merged, customExercises: c.merged, history: h.merged, records, activeWorkout, variants: v.merged,
    },
    push: {
      routines: r.push,
      customExercises: c.push,
      variants: v.push,
      history: h.push,
      records: !sameData(records, remote.records || {}),
      activeWorkout: !!la && ts(la) > ts(ra),
    },
  };
};
