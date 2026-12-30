import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './estilos.css';
import './datos/instalacion';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { EN_CLAUDE } from './claude/plataforma';
import { Barrera } from './ui/Barrera';

/** El marco de Claude puede no dar IndexedDB: en ese caso se trabaja en memoria y la copia buena es la de la cuenta. */
async function asegurarAlmacen() {
  const ok = await new Promise<boolean>((r) => {
    try { const q = indexedDB.open('rc-prueba'); q.onsuccess = () => { q.result.close(); r(true); }; q.onerror = () => r(false); setTimeout(() => r(false), 3000); } catch { r(false); }
  });
  if (!ok) { const { IDBFactory, IDBKeyRange } = await import('fake-indexeddb'); for (const [k, value] of Object.entries({ indexedDB: new IDBFactory(), IDBKeyRange })) Object.defineProperty(globalThis, k, { value, configurable: true }); }
}

if (EN_CLAUDE) await asegurarAlmacen();
createRoot(document.getElementById('raiz')!).render(<StrictMode><Barrera><App /></Barrera></StrictMode>);
