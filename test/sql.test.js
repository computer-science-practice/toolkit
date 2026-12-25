import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { ejecuta, problema } from '../src/sql/run.js';

const hay = existsSync(new URL('../node_modules/@electric-sql/pglite', import.meta.url));
const si = (nombre, f) => test(nombre, { skip: hay ? false : 'falta npm install' }, f);
let base;
const db = async () => (base ??= await (await import('@electric-sql/pglite')).PGlite.create());
const igual = (t) => ({ es: t, en: t });
const datos = igual("CREATE TABLE r (id integer PRIMARY KEY, v text); INSERT INTO r VALUES (1, 'a'), (2, 'b'), (3, 'a'); CREATE INDEX r_v ON r (v);");

si('compara la última consulta, con o sin orden', async () => {
	const ej = { datos, solucion: igual("SELECT id FROM r WHERE v = 'a' ORDER BY id DESC") };
	const prueba = async (q, e = ej) => (await ejecuta(await db(), e, 'es', q)).motivo ?? 'bien';
	assert.equal(await prueba("SELECT id FROM r WHERE v <> 'b'"), 'bien');
	assert.equal(await prueba("SELECT id FROM r WHERE v <> 'b'", { ...ej, orden: true }), 'orden');
	assert.equal(await prueba('SELECT id FROM r'), 'filas');
	assert.equal(await prueba("SELECT * FROM r WHERE v = 'a'"), 'columnas');
	assert.equal(await prueba('DELETE FROM r'), 'sin-consulta');
	assert.equal(await prueba('SELECT nada FROM r'), 'error');
	assert.equal(await prueba("SELECT id FROM r WHERE v || '' = 'a'", { ...ej, usaIndice: true }), 'indice');
	assert.equal(await prueba("SELECT id FROM r WHERE v = 'a'", { ...ej, usaIndice: true }), 'bien');
});

si('comprueba lo que pasa después, y empieza siempre de cero', async () => {
	const ej = { datos, solucion: igual('CREATE ROLE ana; GRANT SELECT ON r TO ana;'), comprueba: [igual('SET ROLE ana; SELECT count(*) FROM r;'), igual('SET ROLE ana; DELETE FROM r;')] };
	assert.equal(await problema(await db(), ej, [igual('CREATE ROLE ana;'), igual('CREATE ROLE ana; GRANT ALL ON r TO ana;')]), null);
	const r = await ejecuta(await db(), ej, 'es', 'CREATE ROLE ana; GRANT SELECT, DELETE ON r TO ana; SET ROLE ana;');
	assert.equal(r.motivo, 'comprueba');
	assert.match(r.detalle, /DELETE/);
	assert.equal((await ejecuta(await db(), ej, 'es', ej.solucion.es)).correcta, true);
});
