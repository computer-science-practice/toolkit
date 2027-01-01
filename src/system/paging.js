// @ts-check
// Reemplazo de páginas, acceso a acceso, con el motivo de cada decisión para poder explicarlo (página "Simulador").
//
// Convenio: la página nueva va al marco vacío de número más bajo. En el reloj, la mano queda en el marco que sigue al último que se ha llenado o
// cambiado, y una página nueva entra con el bit de usada a 1.

/** @typedef {'fifo' | 'lru' | 'optimal' | 'clock' | 'clock-modified'} Algorithm */
/** @typedef {{ page: string; write: boolean }} Access */
/**
 * @typedef {{ page: string | null; used: boolean; modified: boolean }} Frame
 * @typedef {{ page: string; write: boolean; fault: boolean; frame: number; out: string | null; written: boolean; frames: Frame[]; hand: number; spared: string[]; detail: number | null }} Step
 * `written`: la que sale se ha tenido que escribir. `spared`: las que el reloj ha perdonado, en orden. `detail`: con FIFO, el acceso en que entró la
 * que sale; con LRU, el de su último uso, y con el óptimo, el próximo (null, ninguno).
 */

/** @type {readonly Algorithm[]} */
export const ALGORITHMS = ['fifo', 'lru', 'optimal', 'clock', 'clock-modified'];

/** "1 2w 3" → accesos; sin espacios, una página por letra. @param {string} text @returns {Access[] | null} */
export function parseAccesses(text) {
	const words = /[\s,;]/.test(text.trim()) ? text.trim().split(/[\s,;]+/) : (text.trim().match(/[0-9A-Za-z][wW]?/g) ?? []);
	if (!words.length || words.join('').length !== text.replace(/[\s,;]/g, '').length) return null;
	const accesses = words.map((word) => /^([0-9A-Z]{1,3}?)([wW]?)$/i.exec(word)).map((m) => m && { page: m[1].toUpperCase(), write: m[2] !== '' });
	return accesses.every(Boolean) ? /** @type {Access[]} */ (accesses) : null;
}

/** @param {Access[]} accesses @param {number} count marcos @param {Algorithm} algorithm */
export function paging(accesses, count, algorithm) {
	/** @type {Frame[]} */
	const frames = Array.from({ length: count }, () => ({ page: null, used: false, modified: false }));
	const entered = Array(count).fill(-1);
	const touched = Array(count).fill(-1);
	let hand = 0;
	/** @type {Step[]} */
	const steps = [];
	accesses.forEach(({ page, write }, time) => {
		let at = frames.findIndex((f) => f.page === page);
		const fault = at < 0;
		/** @type {string[]} */
		const spared = [];
		let out = null;
		let written = false;
		/** @type {number | null} */
		let detail = null;
		if (fault) {
			at = frames.findIndex((f) => f.page === null);
			if (at < 0) {
				if (algorithm === 'fifo' || algorithm === 'lru') {
					const when = algorithm === 'fifo' ? entered : touched;
					at = when.indexOf(Math.min(...when));
					detail = when[at];
				} else if (algorithm === 'optimal') {
					const next = frames.map((f) => accesses.findIndex((a, t) => t > time && a.page === f.page)).map((t) => (t < 0 ? Infinity : t));
					// Si varias no vuelven, la que entró antes.
					at = next.reduce((best, t, i) => (t > next[best] || (t === next[best] && entered[i] < entered[best]) ? i : best), 0);
					detail = Number.isFinite(next[at]) ? next[at] : null;
				} else at = algorithm === 'clock' ? sweep() : sweepModified();
				out = frames[at].page;
				written = frames[at].modified;
			}
			if (algorithm.startsWith('clock')) hand = (at + 1) % count;
			frames[at] = { page, used: true, modified: false };
			entered[at] = time;
		}
		frames[at].used = true;
		frames[at].modified ||= write;
		touched[at] = time;
		steps.push({ page, write, fault, frame: at, out, written, frames: frames.map((f) => ({ ...f })), hand, spared, detail });

		function sweep() {
			for (;; hand = (hand + 1) % count) {
				if (!frames[hand].used) return hand;
				frames[hand].used = false;
				spared.push(/** @type {string} */ (frames[hand].page));
			}
		}
		/** Primera vuelta: sin usar ni modificar, sin tocar nada. Segunda: sin usar, quitando el bit de usada por donde pasa. Y otra vez. */
		function sweepModified() {
			for (;;) {
				const order = frames.map((_, k) => (hand + k) % count);
				const clean = order.find((i) => !frames[i].used && !frames[i].modified);
				if (clean !== undefined) return clean;
				for (const i of order) {
					if (!frames[i].used) return i;
					frames[i].used = false;
					spared.push(/** @type {string} */ (frames[i].page));
				}
			}
		}
	});
	return { steps, faults: steps.filter((s) => s.fault).length };
}
