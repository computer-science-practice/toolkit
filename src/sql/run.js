// @ts-check
// Ejecuta el SQL de un ejercicio en PostgreSQL (PGlite) y lo compara con la solución. Lo usan el navegador,
// que carga PGlite solo al pulsar "Ejecutar", las pruebas y los generadores.
//
// Un ejercicio tiene `datos` (el SQL que crea las tablas de partida), `solucion` y, si no se pide una consulta,
// `comprueba`: instrucciones que se ejecutan después, y que tienen que dar lo mismo que con la solución.

/** @typedef {{ es: string; en: string }} Texto */
/** @typedef {{ datos?: Texto; solucion: Texto; comprueba?: Texto[]; orden?: boolean; usaIndice?: boolean }} Ejercicio */
/** @typedef {{ error?: { codigo: string; mensaje: string }; tablas: { columnas: string[]; filas: (string | null)[][] }[]; cambios: number[] }} Salida */
/** @typedef {{ salida: Salida; correcta: boolean; motivo?: string; detalle?: string }} Resultado */

// Deja la base de datos vacía: también los roles, que no son de ninguna tabla.
const LIMPIA = `
DO $$ DECLARE r record; BEGIN
  DROP SCHEMA public CASCADE;
  CREATE SCHEMA public;
  GRANT USAGE ON SCHEMA public TO PUBLIC;
  FOR r IN SELECT rolname FROM pg_roles WHERE rolname <> current_user AND rolname NOT LIKE 'pg\\_%' LOOP
    EXECUTE format('DROP OWNED BY %I CASCADE', r.rolname);
    EXECUTE format('DROP ROLE %I', r.rolname);
  END LOOP;
END $$;`;

/** @param {unknown} v */
const celda = (v) => (v === null || v === undefined ? null : v instanceof Date ? v.toISOString().slice(0, 10) : Array.isArray(v) ? JSON.stringify(v) : String(v));

/** @param {any} db @param {string} sql @returns {Promise<Salida>} */
async function lanza(db, sql) {
	try {
		const partes = await db.exec(sql, { rowMode: 'array' });
		return {
			tablas: partes.filter((/** @type {any} */ p) => p.fields.length).map((/** @type {any} */ p) => ({ columnas: p.fields.map((/** @type {any} */ f) => f.name), filas: p.rows.map((/** @type {any} */ f) => f.map(celda)) })),
			cambios: partes.filter((/** @type {any} */ p) => !p.fields.length).map((/** @type {any} */ p) => p.affectedRows ?? 0),
		};
	} catch (e) {
		const error = /** @type {any} */ (e);
		return { tablas: [], cambios: [], error: { codigo: String(error.code ?? ''), mensaje: String(error.message ?? error) } };
	}
}

/** @param {any} db */
async function limpia(db) {
	await db.exec('ROLLBACK; RESET ROLE; RESET ALL;');
	await db.exec(LIMPIA);
}

/** Lo que se compara de un resultado. Sin `orden`, da igual en qué orden salgan las filas. @param {Salida} s @param {boolean} [orden] */
function huella(s, orden) {
	if (s.error) return `error ${s.error.codigo}`;
	return JSON.stringify(s.tablas.map(({ filas }) => (orden ? filas : filas.map((f) => JSON.stringify(f)).sort())));
}

/** Ejecuta un SQL desde cero y, detrás, las comprobaciones. @param {any} db @param {Ejercicio} ejercicio @param {'es' | 'en'} lang @param {string} sql */
async function caso(db, ejercicio, lang, sql) {
	await limpia(db);
	if (ejercicio.datos) await db.exec(ejercicio.datos[lang]);
	const salida = await lanza(db, sql);
	/** @type {string[]} */
	const pruebas = [];
	let indice = true;
	if (!salida.error) {
		if (ejercicio.usaIndice) {
			await db.exec('ANALYZE; SET enable_seqscan = off;');
			const plan = await lanza(db, `EXPLAIN ${sql}`);
			indice = JSON.stringify(plan.tablas).includes('Index Cond');
		}
		await db.exec('ROLLBACK; RESET ROLE;');
		for (const c of ejercicio.comprueba ?? []) {
			const r = await lanza(db, c[lang]);
			// Después de un error dentro de un bloque con SET ROLE hay que volver al dueño.
			await db.exec('ROLLBACK; RESET ROLE;');
			pruebas.push(huella(r, true));
		}
	}
	return { salida, pruebas, indice };
}

/** @param {any} db @param {Ejercicio} ejercicio @param {'es' | 'en'} lang @param {string} sql @returns {Promise<Resultado>} */
export async function ejecuta(db, ejercicio, lang, sql) {
	const bien = await caso(db, ejercicio, lang, ejercicio.solucion[lang]);
	const dado = await caso(db, ejercicio, lang, sql);
	const { salida } = dado;
	if (salida.error) return { salida, correcta: false, motivo: 'error' };
	if (ejercicio.comprueba) {
		const i = bien.pruebas.findIndex((p, n) => p !== dado.pruebas[n]);
		return i < 0 ? { salida, correcta: true } : { salida, correcta: false, motivo: 'comprueba', detalle: ejercicio.comprueba[i][lang] };
	}
	const [pide, da] = [bien.salida.tablas.at(-1), salida.tablas.at(-1)];
	if (!da) return { salida, correcta: false, motivo: 'sin-consulta' };
	if (!pide) throw new Error('la solución no consulta nada');
	if (pide.columnas.length !== da.columnas.length) return { salida, correcta: false, motivo: 'columnas' };
	const igual = (/** @type {boolean} */ orden) => huella({ tablas: [pide], cambios: [] }, orden) === huella({ tablas: [da], cambios: [] }, orden);
	if (!igual(false)) return { salida, correcta: false, motivo: 'filas' };
	if (ejercicio.orden && !igual(true)) return { salida, correcta: false, motivo: 'orden' };
	if (!dado.indice) return { salida, correcta: false, motivo: 'indice' };
	return { salida, correcta: true };
}

/** Los errores más comunes, para explicarlos en el idioma de la página. El resto enseña solo el mensaje de PostgreSQL. */
export const ERRORES = ['42601', '42P01', '42703', '42P07', '42710', '42704', '42883', '42803', '42804', '42830', '42501', '23502', '23503', '23505', '23514', '22P02', '22001', '2BP01', '2BP03', '44000', '55000', '42809', '0A000', '25P02', 'P0001', '42P13', '2F005', '21000', '42702', '42P10', '22012'];

/**
 * La solución se acepta y los fallos, no. `null` si todo está bien. @param {any} db @param {Ejercicio} ejercicio @param {Texto[]} [mal]
 * @returns {Promise<string | null>}
 */
export async function problema(db, ejercicio, mal = []) {
	for (const lang of /** @type {const} */ (['es', 'en'])) {
		const r = await ejecuta(db, ejercicio, lang, ejercicio.solucion[lang]);
		if (!r.correcta) return `${lang}: la solución no vale: ${r.motivo} ${r.detalle ?? ''} ${r.salida.error?.mensaje ?? ''}`;
		if ((await ejecuta(db, ejercicio, lang, ' ')).correcta) return `${lang}: vale sin escribir nada`;
		for (const m of mal) if ((await ejecuta(db, ejercicio, lang, m[lang])).correcta) return `${lang}: acepta ${m[lang]}`;
	}
	return null;
}
