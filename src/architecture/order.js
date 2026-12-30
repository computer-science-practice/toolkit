// @ts-check
// El ejercicio de ordenar: cómo se barajan los pasos y cuántos están bien puestos.

/**
 * Un orden de `n` elementos que sale siempre igual para el mismo `seed` y que deja como mucho uno en su sitio.
 * @param {number} n @param {string} seed @returns {number[]}
 */
export function shuffled(n, seed) {
	let state = 7;
	for (const char of seed) state = (state * 31 + char.charCodeAt(0)) % 2147483647 || 1;
	const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
	for (;;) {
		const order = Array.from({ length: n }, (_, i) => i);
		for (let i = n - 1; i > 0; i--) {
			const j = Math.floor(random() * (i + 1));
			[order[i], order[j]] = [order[j], order[i]];
		}
		if (order.filter((v, i) => v === i).length <= 1) return order;
	}
}

/** Qué pasos están en su sitio y la nota: la parte de parejas que van en el orden bueno, sin contar las que salen por azar. @param {number[]} order */
export function gradeOrder(order) {
	const right = order.map((v, i) => v === i);
	let [good, total] = [0, 0];
	order.forEach((a, i) => order.slice(i + 1).forEach((b) => (total++, (good += a < b ? 1 : 0))));
	const correct = right.every(Boolean);
	return { right, correct, score: correct ? 1 : Math.max(0, Math.round((2 * good) / total * 100 - 100) / 100) };
}
