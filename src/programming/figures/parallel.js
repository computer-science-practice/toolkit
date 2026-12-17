// @ts-check
// Qué líneas de un programa en pseudocódigo se corresponden con cuáles de su versión en C.

/**
 * @param {string[]} pseudocode @param {string[]} c Las líneas de cada programa.
 * @param {string} groups `"1:2 3:3"`: tantas líneas del primero y tantas del segundo en cada grupo.
 * @param {string} where Para los mensajes de error.
 */
export function pairLines(pseudocode, c, groups, where) {
	const counts = groups.trim().split(/\s+/).map((group) => {
		const match = /^(\d+):(\d+)$/.exec(group);
		if (!match || group === '0:0') throw new Error(`${where}: el grupo "${group}" no es de la forma 1:2.`);
		return [Number(match[1]), Number(match[2])];
	});
	const [left, right] = [pseudocode, c].map((lines, side) => {
		const total = counts.reduce((sum, count) => sum + count[side], 0);
		if (total !== lines.length) throw new Error(`${where}: los grupos suman ${total} líneas de ${side === 0 ? 'pseudocódigo' : 'C'} y el programa tiene ${lines.length}.`);
		let at = 0;
		return counts.map((count, index) => ({ number: index + 1, lines: lines.slice(at, (at += count[side])) }));
	});
	return { pseudocode: left, c: right, rows: counts.length };
}
