import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { importarProyecto } from './intercambio';

it('el proyecto de ejemplo publicado se puede importar', async () => {
  const p = await importarProyecto(readFileSync('ejemplos/piso-ejemplo.json', 'utf8'));
  expect([p.ejemplo, p.estancias.length, p.circuitos.length]).toEqual([true, 6, 5]);
  expect(p.tareas.length).toBeGreaterThan(10);
});
