// @ts-check
// Reparte las entidades de un diagrama por la cuadrícula y elige por dónde dobla cada línea, para que
// ninguna pase por encima de una caja ni de otra línea. Prueba todas las colocaciones, así que es para
// diagramas pequeños (hasta seis entidades).

/** @typedef {{ de: string; a: string }} Linea */
/** @typedef {[number, number]} Sitio */

const COLUMNAS = 3;

/** Sitios por los que pasa una línea sin contar los extremos, y por qué lado sale de cada caja. */
function camino(/** @type {Sitio} */ [c, f], /** @type {Sitio} */ [c2, f2], /** @type {boolean} */ vertical) {
	const entre = (/** @type {number} */ x, /** @type {number} */ y) => Array.from({ length: Math.max(0, Math.abs(x - y) - 1) }, (_, i) => Math.min(x, y) + 1 + i);
	const dx = c2 > c ? 'derecha' : 'izquierda';
	const dy = f2 > f ? 'abajo' : 'arriba';
	const contra = { derecha: 'izquierda', izquierda: 'derecha', abajo: 'arriba', arriba: 'abajo' };
	if (f === f2) return { pasa: entre(c, c2).map((x) => `${x},${f}`), lados: [dx, contra[dx]] };
	if (c === c2) return { pasa: entre(f, f2).map((y) => `${c},${y}`), lados: [dy, contra[dy]] };
	return vertical
		? { pasa: [...entre(f, f2).map((y) => `${c},${y}`), `${c},${f2}`, ...entre(c, c2).map((x) => `${x},${f2}`)], lados: [dy, contra[dx]] }
		: { pasa: [...entre(c, c2).map((x) => `${x},${f}`), `${c2},${f}`, ...entre(f, f2).map((y) => `${c2},${y}`)], lados: [dx, contra[dy]] };
}

/**
 * @param {string[]} ids @param {Linea[]} lineas
 * @returns {{ en: Record<string, Sitio>; codos: ('v' | undefined)[] }}
 */
export function colocar(ids, lineas) {
	const filas = ids.length <= 2 ? 1 : 2;
	/** @type {Sitio[]} */
	const sitios = Array.from({ length: COLUMNAS * filas }, (_, i) => [i % COLUMNAS, Math.floor(i / COLUMNAS)]);
	const lazos = new Set(lineas.filter((l) => l.de === l.a).map((l) => l.de));
	const rectas = lineas.map((l, i) => ({ ...l, i })).filter((l) => l.de !== l.a);
	const paralelas = (/** @type {Linea} */ l) => rectas.filter((o) => (o.de === l.de && o.a === l.a) || (o.de === l.a && o.a === l.de)).length > 1;
	/** @type {{ coste: number; en: Record<string, Sitio>; codos: ('v' | undefined)[] }} */
	let mejor = { coste: Infinity, en: {}, codos: [] };

	const valora = (/** @type {Record<string, Sitio>} */ en) => {
		const ocupados = new Set(Object.values(en).map((s) => s.join()));
		const lados = new Map();
		const pisados = new Map();
		const codos = lineas.map(() => /** @type {'v' | undefined} */ (undefined));
		let coste = Math.max(...Object.values(en).map((s) => s[0])) * 0.1 + Math.max(...Object.values(en).map((s) => s[1])) * 0.2;
		for (const l of rectas) {
			const [p, q] = [en[l.de], en[l.a]];
			const dobla = p[0] !== q[0] && p[1] !== q[1];
			const pareja = [l.de, l.a].sort().join('|');
			const opciones = (dobla ? [false, true] : [false]).map((vertical) => {
				const { pasa, lados: usa } = camino(p, q, vertical);
				const claves = [`${l.de}|${usa[0]}`, `${l.a}|${usa[1]}`];
				let precio = dobla ? (paralelas(l) ? 60 : 1) : 0;
				precio += pasa.length * 0.5;
				for (const s of pasa) precio += (ocupados.has(s) ? 100 : 0) + (pisados.has(s) ? 8 : 0);
				for (const k of claves) if (lados.has(k) && lados.get(k) !== pareja) precio += 10;
				if (lazos.has(l.de) && ['arriba', 'derecha'].includes(usa[0])) precio += 4;
				if (lazos.has(l.a) && ['arriba', 'derecha'].includes(usa[1])) precio += 4;
				return { vertical, precio, pasa, claves };
			});
			const elegida = opciones.reduce((a, b) => (b.precio < a.precio ? b : a));
			coste += elegida.precio;
			if (coste >= mejor.coste) return;
			for (const k of elegida.claves) lados.set(k, pareja);
			for (const s of elegida.pasa) pisados.set(s, true);
			if (elegida.vertical) codos[l.i] = 'v';
		}
		if (coste < mejor.coste) mejor = { coste, en: { ...en }, codos };
	};

	const prueba = (/** @type {number} */ i, /** @type {Record<string, Sitio>} */ en, /** @type {Set<number>} */ usados) => {
		if (i === ids.length) return valora(en);
		sitios.forEach((sitio, k) => {
			if (usados.has(k)) return;
			prueba(i + 1, { ...en, [ids[i]]: sitio }, new Set([...usados, k]));
		});
	};
	if (ids.length) prueba(0, {}, new Set());
	return { en: mejor.en, codos: mejor.codos };
}
