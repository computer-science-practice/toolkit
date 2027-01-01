// @ts-check
// Sorteo de ejercicios: de un banco clasificado por nivel, cuántos de cada nivel se muestran.
// Lo usan las páginas de ejercicios, los exámenes y la práctica rápida. Sin dependencias del navegador, para poder probarlo.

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

/**
 * Sorteo del examen final: `counts[nivel]` preguntas de cada nivel, repartidas entre los temas
 * elegidos lo más igualado posible (con tantos temas como preguntas, una de cada uno; si sobran
 * preguntas, los temas que repiten salen al azar). Los niveles también se reparten al azar entre
 * las preguntas. Si a un tema le faltan ejercicios de un nivel, se usa otro nivel del mismo tema;
 * si no le quedan, otro tema elegido. El resultado va ordenado por tema y, dentro, por nivel.
 * @template {{ id: string; level: string; topic: number }} T
 * @param {T[]} bank
 * @param {Record<string, number>} counts
 * @param {{ topics: number[]; levels: readonly string[]; random?: () => number }} options
 * @returns {T[]}
 */
export function drawFinal(bank, counts, { topics, levels, random = Math.random }) {
	const chosen = [...new Set(topics)].filter((topic) => bank.some((item) => item.topic === topic));
	if (chosen.length === 0) return [];
	const wanted = levels.flatMap((level) => Array(counts[level] ?? 0).fill(level));
	const slots = shuffle(chosen, random);
	const perTopic = slots.map((_, index) => Math.floor(wanted.length / slots.length) + (index < wanted.length % slots.length ? 1 : 0));
	const topicOrder = slots.flatMap((topic, index) => Array(perTopic[index]).fill(topic));
	const slotLevels = shuffle(wanted, random);

	const left = new Map(chosen.map((topic) => [topic, shuffle(bank.filter((item) => item.topic === topic), random)]));
	/** @param {number} topic @param {string} level */
	const take = (topic, level) => {
		const pool = left.get(topic) ?? [];
		const index = pool.findIndex((item) => item.level === level);
		return index >= 0 ? pool.splice(index, 1)[0] : undefined;
	};
	/** @type {T[]} */
	const result = [];
	topicOrder.forEach((topic, index) => {
		const level = slotLevels[index];
		const others = shuffle(chosen.filter((other) => other !== topic), random);
		const item =
			take(topic, level) ??
			levels.map((other) => take(topic, other)).find(Boolean) ??
			others.map((other) => take(other, level)).find(Boolean) ??
			others.flatMap((other) => levels.map((l) => take(other, l))).find(Boolean);
		if (item) result.push(item);
	});
	const rank = (/** @type {T} */ item) => item.topic * levels.length + levels.indexOf(item.level);
	return result.sort((a, b) => rank(a) - rank(b));
}

/**
 * Las preguntas de escribir de un examen: `count` al azar, de los temas elegidos si se dan y, mientras se pueda, de temas distintos.
 * @template {{ topic: number }} T
 * @param {T[]} bank
 * @param {number} count
 * @param {number[]} [topics]
 * @param {() => number} [random]
 * @returns {T[]}
 */
export function drawOpen(bank, count, topics, random = Math.random) {
	const pool = shuffle(topics ? bank.filter((item) => topics.includes(item.topic)) : bank, random);
	const first = pool.filter((item, i) => pool.findIndex((other) => other.topic === item.topic) === i);
	return [...first, ...pool.filter((item) => !first.includes(item))].slice(0, count);
}

/**
 * Siguiente ejercicio de la práctica rápida: uno al azar de los temas y niveles elegidos que no
 * esté en `seen`. Primero se sortea el tema, para que los que tienen más ejercicios no salgan más.
 * Cuando ya se han visto todos, los quita de `seen` y vuelve a empezar, sin repetir el último.
 * @template {{ id: string; level: string; topic: number }} T
 * @param {T[]} bank
 * @param {{ topics: number[]; levels: string[]; seen: Set<string>; last?: string; random?: () => number }} options
 * @returns {T | undefined} Nada si no hay ejercicios con esa elección.
 */
export function drawNext(bank, { topics, levels, seen, last, random = Math.random }) {
	const pool = bank.filter((item) => topics.includes(item.topic) && levels.includes(item.level));
	let fresh = pool.filter((item) => !seen.has(item.id) && item.id !== last);
	if (fresh.length === 0) {
		for (const item of pool) seen.delete(item.id);
		fresh = pool.length > 1 ? pool.filter((item) => item.id !== last) : pool;
	}
	const [topic] = shuffle([...new Set(fresh.map((item) => item.topic))], random);
	return shuffle(
		fresh.filter((item) => item.topic === topic),
		random,
	)[0];
}
