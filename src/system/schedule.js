// @ts-check
// Reparto del procesador, unidad a unidad de tiempo, con lo que pasa en cada momento para poder explicarlo (página "Simulador").
//
// Convenio: en el mismo instante, primero pasan a listo los que llegan o vuelven de una espera (por orden alfabético) y después quien deja el
// procesador. A igualdad, va antes el que lleva más tiempo en la cola. Las esperas no compiten: cada proceso tiene su dispositivo.

/** @typedef {{ name: string; arrives: number; bursts: number[]; priority?: number }} Process `bursts`: procesador, espera, procesador… */
/**
 * @typedef {'fcfs' | 'sjf' | 'srtf' | 'hrrn' | 'priority' | 'round' | 'priority-round' | 'feedback'} Algorithm
 * @typedef {{ algorithm: Algorithm; quantum?: number; quantums?: number[]; preempt?: boolean; cost?: number }} Options
 * `quantums`: uno por cola con 'feedback'; 0 en la última es "hasta que acabe". `preempt`: solo con 'priority'.
 * @typedef {{ type: 'arrives' | 'returns' | 'ends' | 'blocks' | 'expires' | 'preempted' | 'enters' | 'switch' | 'idle'; name: string; detail?: number; other?: string }} Event
 * @typedef {{ time: number; running: string | null; switching: boolean; queue: { name: string; level: number }[]; events: Event[] }} Step
 * @typedef {{ end: number; turnaround: number; waiting: number; response: number }} Times
 */

export const MAX_TIME = 200;
/** El mismo orden que en el menú. @type {readonly Algorithm[]} */
export const ALGORITHMS = ['fcfs', 'sjf', 'srtf', 'hrrn', 'priority', 'round', 'priority-round', 'feedback'];

/** @param {Process[]} processes @param {Options} options */
export function schedule(processes, { algorithm, quantum = 2, quantums = [1, 2, 4], preempt = true, cost = 0 }) {
	const byName = new Map(processes.map((p) => [p.name, p]));
	const left = new Map(processes.map((p) => [p.name, [...p.bursts]]));
	const level = new Map(processes.map((p) => [p.name, 0]));
	/** @type {Map<string, number>} cuándo pasa a listo */
	const wakes = new Map(processes.map((p) => [p.name, p.arrives]));
	/** @type {Record<string, string>} E, en ejecución; L, listo; B, bloqueado; ., aún no ha llegado */
	const rows = Object.fromEntries(processes.map((p) => [p.name, '.'.repeat(p.arrives)]));
	/** @type {{ name: string; since: number }[]} */
	const queue = [];
	/** @type {Step[]} */
	const steps = [];
	/** @type {string | null} */
	let running = null;
	/** @type {string | null} */
	let last = null;
	let used = 0;
	let paying = 0;
	/** @type {Event[]} lo que pasa al acabar una unidad se cuenta en la siguiente */
	let events = [];

	/** @param {string} name */
	const burst = (name) => /** @type {number[]} */ (left.get(name))[0];
	/** @param {string} name */
	const priority = (name) => byName.get(name)?.priority ?? 0;
	/** Cuanto menor, antes va. @param {string} name @param {number} since @param {number} time */
	const key = (name, since, time) => {
		if (algorithm === 'sjf' || algorithm === 'srtf') return burst(name);
		if (algorithm === 'hrrn') return -(time - since + burst(name)) / burst(name);
		if (algorithm === 'priority' || algorithm === 'priority-round') return priority(name);
		return algorithm === 'feedback' ? /** @type {number} */ (level.get(name)) : 0;
	};
	/** El turno que le toca; 0, hasta que acabe. @param {string} name */
	const turn = (name) => (algorithm === 'feedback' ? quantums[/** @type {number} */ (level.get(name))] : algorithm === 'round' || algorithm === 'priority-round' ? quantum : 0);
	const preempts = algorithm === 'srtf' || algorithm === 'priority-round' || algorithm === 'feedback' || (algorithm === 'priority' && preempt);

	for (let time = 0; ; time++) {
		if (time > MAX_TIME) throw new RangeError('too long');
		const ready = [...wakes].filter(([, at]) => at === time).map(([name]) => name);
		for (const name of ready.sort()) {
			wakes.delete(name);
			queue.push({ name, since: time });
			events.push({ type: rows[name].includes('E') ? 'returns' : 'arrives', name });
		}
		if (running && !paying) {
			const name = running;
			const limit = turn(name);
			const better = preempts && queue.find((q) => key(q.name, q.since, time) < key(name, time, time));
			if (limit && used === limit) {
				let detail;
				if (algorithm === 'feedback') {
					detail = Math.min(/** @type {number} */ (level.get(name)) + 1, quantums.length - 1);
					level.set(name, detail);
				}
				events.push({ type: 'expires', name, detail });
				queue.push({ name, since: time });
				running = null;
			} else if (better) {
				events.push({ type: 'preempted', name });
				// Sin turnos, al que echan no le quitan su sitio: sigue siendo el que lleva más tiempo.
				if (limit || algorithm === 'priority-round' || algorithm === 'feedback') queue.push({ name, since: time });
				else queue.unshift({ name, since: time });
				running = null;
			}
		}
		if (!running && queue.length) {
			const values = queue.map((q) => key(q.name, q.since, time));
			const [chosen] = queue.splice(values.indexOf(Math.min(...values)), 1);
			running = chosen.name;
			used = 0;
			paying = last !== null && last !== running ? cost : 0;
			events.push({ type: 'enters', name: running, detail: algorithm === 'hrrn' ? -Math.min(...values) : values.length > 1 ? Math.min(...values) : undefined });
			if (paying) events.push({ type: 'switch', name: running, detail: paying });
		}
		const done = [...left.values()].every((bursts) => !bursts.length);
		if (!running && !done) events.push({ type: 'idle', name: '' });
		steps.push({ time, running, switching: paying > 0, queue: queue.map((q) => ({ name: q.name, level: /** @type {number} */ (level.get(q.name)) })), events });
		if (done) break;
		events = [];
		for (const { name, arrives } of processes) if (time >= arrives && left.get(name)?.length) rows[name] += name === running && !paying ? 'E' : wakes.has(name) ? 'B' : 'L';
		if (!running) continue;
		if (paying) {
			paying--;
			continue;
		}
		used++;
		last = running;
		const bursts = /** @type {number[]} */ (left.get(running));
		if (--bursts[0]) continue;
		bursts.shift();
		if (bursts.length) {
			const wait = /** @type {number} */ (bursts.shift());
			wakes.set(running, time + 1 + wait);
			events.push({ type: 'blocks', name: running, detail: wait });
		} else events.push({ type: 'ends', name: running });
		running = null;
	}
	/** @type {Record<string, Times>} */
	const times = Object.fromEntries(
		processes.map(({ name, arrives }) => [
			name,
			{ end: rows[name].length, turnaround: rows[name].length - arrives, waiting: rows[name].split('L').length - 1, response: rows[name].indexOf('E') - arrives },
		]),
	);
	const used_ = steps.slice(0, -1).filter((s) => s.running && !s.switching).length;
	return { steps, rows, times, use: steps.length > 1 ? used_ / (steps.length - 1) : 0 };
}

/** La media de una medida. @param {Record<string, Times>} times @param {keyof Times} what */
export const average = (times, what) => Object.values(times).reduce((sum, t) => sum + t[what], 0) / Object.keys(times).length;
