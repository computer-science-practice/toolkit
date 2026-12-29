// @ts-check
// Los números de los ejercicios de IA: un coste, una probabilidad, una distancia. Se escriben con coma o punto, como
// fracción (3/8) o en tanto por ciento (37,5 %). Sin dependencias del navegador.

/** @param {string} source @returns {number | null} */
export function readValue(source) {
	const text = source.trim().replace(/[−–]/g, '-').replace(/[\s\u00a0\u202f]/g, '').replace(/,/g, '.');
	const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:\/(\d+\.?\d*))?(%)?$/.exec(text);
	if (!match || (match[2] && Number(match[2]) === 0)) return null;
	return (Number(match[1]) / Number(match[2] ?? 1)) * (match[3] ? 0.01 : 1);
}

/**
 * ¿Vale? Si la solución es un número entero, tiene que ser ese; si no, se admite un 1 % por el redondeo (`tolerance`, en tanto
 * por uno). Los números muy redondos (0,5; 2,25) también admiten el 1 %.
 * @param {string} source @param {number} answer @param {number} [tolerance]
 * @returns {{ correct: boolean; reason?: 'format' | 'close' | 'sign' | 'complement' | 'percent' }}
 */
export function checkValue(source, answer, tolerance = 0.01) {
	const got = readValue(source);
	if (got === null) return { correct: false, reason: 'format' };
	const limit = Number.isInteger(answer) ? 1e-9 : Math.abs(answer) * tolerance * 1.02 + 1e-9;
	const near = (/** @type {number} */ x, room = limit) => Math.abs(got - x) <= room;
	if (near(answer)) return { correct: true };
	if (answer !== 0 && near(-answer)) return { correct: false, reason: 'sign' };
	if (!Number.isInteger(answer) && near(answer, Math.abs(answer) * 0.08)) return { correct: false, reason: 'close' };
	if (answer > 0 && answer < 1 && near(answer * 100, answer)) return { correct: false, reason: 'percent' };
	if (answer > 0 && answer < 1 && near(1 - answer, 0.005)) return { correct: false, reason: 'complement' };
	return { correct: false };
}

/** Una lista de nombres: `A, C, B`, `A C B` o, si son de una letra, `ACB`. Vacía: `-`, `∅`, `{}`, "vacía" o "empty". @param {string} source */
export function readList(source) {
	const text = source.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[−–—]/g, '-').trim().toLowerCase();
	if (/^(?:-|∅|\{\s*\}|vaci[ao]|empty|ningun[oa]?|none|nada)$/.test(text)) return [];
	const items = text.replace(/[{}[\]()]/g, ' ').split(/[\s,;→>]+/).filter(Boolean);
	return items;
}

/** ¿Es la misma lista? `ordered: false` para un conjunto. Con nombres de una letra se pueden escribir juntos. @param {string} source @param {string} answer */
export function sameList(source, answer, ordered = true) {
	let [got, wanted] = [readList(source), readList(answer)];
	if (got.length === 1 && wanted.length > 1 && wanted.every((x) => x.length === 1)) got = [...got[0]];
	if (!ordered) [got, wanted] = [[...got].sort(), [...wanted].sort()];
	return got.length === wanted.length && got.every((x, i) => x === wanted[i]);
}
