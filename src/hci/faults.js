// @ts-check
// Nota de "encontrar los fallos". Cada elemento de la pantalla lleva su problema o ninguno (''), y el estudiante le pone uno o lo deja.

/**
 * Cada fallo encontrado y bien explicado vale 1; si el problema que se dice es otro, medio. Señalar algo que estaba bien resta 1, para
 * que marcarlo todo no dé nota.
 * @param {string[]} expected El problema de cada elemento, o '' si está bien.
 * @param {(string | undefined)[]} given Lo señalado: el problema elegido ('' si aún no se ha elegido), o nada si no se ha señalado.
 * @returns {{ results: ('right' | 'reason' | 'fine' | 'missing' | '')[]; found: number; total: number; extra: number; correct: boolean; score: number }}
 */
export function gradeFaults(expected, given) {
	const results = expected.map((problem, i) => {
		const answer = given[i];
		if (answer === undefined) return problem ? 'missing' : '';
		if (!problem) return 'fine';
		return answer === problem ? 'right' : 'reason';
	});
	const count = (/** @type {string} */ r) => results.filter((x) => x === r).length;
	const total = expected.filter(Boolean).length;
	const points = count('right') + count('reason') / 2 - count('fine');
	return { results: /** @type {any} */ (results), found: count('right'), total, extra: count('fine'), correct: count('right') === total && count('fine') === 0, score: Math.max(0, Math.round((points / total) * 100) / 100) };
}
