// @ts-check
// Sorteo de ejercicios: de un banco clasificado por nivel, cuántos de cada nivel se muestran.
// Lo usan la página de práctica y el examen. Sin dependencias del navegador, para poder probarlo.

/**
 * Baraja una copia de la lista (Fisher-Yates).
 * @template T
 * @param {T[]} items
 * @param {() => number} [random]
 * @returns {T[]}
 */
export function shuffle(items, random = Math.random) {
	const copy = [...items];
	for (let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
}

/**
 * Elige al azar `counts[nivel]` ejercicios de cada nivel. Si un nivel tiene menos, salen todos.
 * Los de `required` salen siempre (p. ej. el ejercicio al que apunta un enlace), ocupando el
 * hueco de otro de su nivel. El resultado va ordenado por nivel, en el orden de `levels`.
 * @template {{ id: string; level: string }} T
 * @param {T[]} bank
 * @param {Record<string, number>} counts
 * @param {{ levels: readonly string[]; required?: string[]; random?: () => number }} options
 * @returns {T[]}
 */
export function draw(bank, counts, { levels, required = [], random = Math.random }) {
	return levels.flatMap((level) => {
		const pool = bank.filter((item) => item.level === level);
		const forced = pool.filter((item) => required.includes(item.id));
		const rest = shuffle(
			pool.filter((item) => !required.includes(item.id)),
			random,
		);
		const wanted = Math.max(counts[level] ?? 0, forced.length);
		return shuffle([...forced, ...rest.slice(0, wanted - forced.length)], random);
	});
}
