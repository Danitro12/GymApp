// Mini bus de eventos: avisa a los contextos cuando la sincronización ha
// cambiado los datos locales para que los vuelvan a leer.
const listeners = new Set();
export const onDataSynced = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emitDataSynced = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
