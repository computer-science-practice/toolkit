// @ts-check
// En el navegador: los simuladores de reparto del procesador (`Schedule.astro`) y de reemplazo de páginas (`Paging.astro`), paso a paso.
import { textsOf } from '../digital/texts.js';
import { ALGORITHMS as PAGE_ALGORITHMS, paging, parseAccesses } from './paging.js';
import { ALGORITHMS, average, schedule } from './schedule.js';

/** @typedef {import('./schedule.js').Event} Event */

const LETTERS = 'ABCDEF';
const NUMBER = /^\d{1,3}$/;

/** @param {string} tag @param {string | (Node | string)[]} [inside] @param {Record<string, string>} [attributes] */
function node(tag, inside = [], attributes = {}) {
	const element = document.createElement(tag);
	for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
	element.append(...(typeof inside === 'string' ? [inside] : inside));
	return element;
}
/** @param {(Node | string)[]} cells */
const row = (...cells) => node('tr', cells);
/** @param {string} text @param {string} [scope] */
const head = (text, scope = 'col') => node('th', text, { scope });

/** Lo común: los campos, el paso en el que está y los botones para moverse. */
class Player extends HTMLElement {
	text = textsOf(this);
	at = 0;
	last = 0;

	/** @param {string} name */
	part(name) {
		return /** @type {HTMLElement} */ (this.querySelector(`[data-part="${name}"]`));
	}
	/** @param {string} name */
	field(name) {
		return /** @type {HTMLInputElement} */ (this.querySelector(`[name="${name}"]`));
	}
	/** Con dos decimales como mucho y la coma o el punto del idioma. @param {number} value */
	number(value) {
		return value.toLocaleString(this.closest('[lang]')?.getAttribute('lang') ?? 'es', { maximumFractionDigits: 2 });
	}

	connectedCallback() {
		this.addEventListener('input', (event) => {
			if (event.target === this.slider) this.go(Number(this.slider.value));
			else this.solve();
		});
		this.addEventListener('click', (event) => {
			const move = /** @type {HTMLElement} */ (event.target).closest('button')?.dataset.go;
			if (move) this.go(move === 'first' ? 0 : move === 'last' ? this.last : this.at + Number(move));
		});
		this.solve();
	}
	get slider() {
		return /** @type {HTMLInputElement} */ (this.querySelector('input[type="range"]'));
	}

	/** @param {number} at */
	go(at) {
		this.at = Math.max(0, Math.min(this.last, at));
		this.slider.max = String(this.last);
		this.slider.value = String(this.at);
		for (const button of this.querySelectorAll('button[data-go]')) {
			const go = /** @type {HTMLElement} */ (button).dataset.go;
			/** @type {HTMLButtonElement} */ (button).disabled = go === 'first' || go === '-1' ? this.at === 0 : this.at === this.last;
		}
		this.show();
		const now = /** @type {HTMLElement | null} */ (this.querySelector('[data-now]'));
		const box = now?.closest('.sis-rejilla');
		if (now && box) box.scrollLeft = Math.max(0, now.offsetLeft - box.clientWidth * 0.6);
		else if (this.at) this.querySelector('.sis-rejilla')?.scrollTo(1e5, 0);
	}
	/** Con lo que hay escrito: se calcula y se empieza, o se dice qué está mal. */
	solve() {
		const wrong = this.compute();
		this.part('error').textContent = wrong ?? '';
		this.part('run').hidden = Boolean(wrong);
		if (!wrong) this.go(0);
	}
	/** @returns {string | null} */
	compute() {
		return null;
	}
	show() {}
}

export class Schedule extends Player {
	/** @type {import('./schedule.js').Process[]} */
	processes = [];
	/** @type {ReturnType<typeof schedule> | undefined} */
	result;

	connectedCallback() {
		for (const [arrives, bursts, priority] of JSON.parse(this.dataset.start ?? '[]')) this.add(arrives, bursts, priority);
		this.querySelector('[data-do="add"]')?.addEventListener('click', () => {
			this.add('0', '3', '1');
			this.solve();
		});
		this.querySelector('[data-do="remove"]')?.addEventListener('click', () => {
			this.part('processes').lastElementChild?.remove();
			this.solve();
		});
		super.connectedCallback();
	}

	/** @param {string} arrives @param {string} bursts @param {string} priority */
	add(arrives, bursts, priority) {
		const name = LETTERS[this.part('processes').children.length];
		/** @param {string} what @param {string} value @param {string} mode */
		const cell = (what, value, mode) => {
			const input = /** @type {HTMLInputElement} */ (node('input', '', { name: what, inputmode: mode, autocomplete: 'off', 'aria-label': `${this.text(`schedule.${what}`)}, ${name}` }));
			input.value = value;
			return node('td', [input], what === 'priority' ? { 'data-for': 'priority priority-round' } : {});
		};
		this.part('processes').append(row(head(name, 'row'), cell('arrives', arrives, 'numeric'), cell('bursts', bursts, 'text'), cell('priority', priority, 'numeric')));
	}

	get options() {
		const quantums = this.field('quantums').value.trim().split(/[\s,;]+/);
		return {
			algorithm: /** @type {import('./schedule.js').Algorithm} */ (this.field('algorithm').value),
			quantum: Number(this.field('quantum').value),
			quantums: quantums.map(Number),
			cost: Number(this.field('cost').value),
			preempt: this.field('preempt').checked,
		};
	}

	compute() {
		const options = this.options;
		for (const element of this.querySelectorAll('[data-for]')) /** @type {HTMLElement} */ (element).hidden = !(/** @type {HTMLElement} */ (element).dataset.for?.split(' ').includes(options.algorithm));
		const rows = [...this.part('processes').children];
		for (const [what, off] of /** @type {const} */ ([['add', rows.length >= LETTERS.length], ['remove', rows.length <= 1]])) /** @type {HTMLButtonElement} */ (this.querySelector(`[data-do="${what}"]`)).disabled = off;
		this.processes = [];
		for (const [i, line] of rows.entries()) {
			const [arrives, bursts, priority] = [...line.querySelectorAll('input')].map((input) => input.value.trim());
			const times = bursts.split(/[\s,;]+/);
			if (!NUMBER.test(arrives) || !NUMBER.test(priority) || !times.every((t) => NUMBER.test(t) && Number(t) > 0) || times.length % 2 === 0) return this.text('schedule.wrong', { name: LETTERS[i] });
			this.processes.push({ name: LETTERS[i], arrives: Number(arrives), bursts: times.map(Number), priority: Number(priority) });
		}
		if (!Number.isInteger(options.quantum) || options.quantum < 1 || !Number.isInteger(options.cost) || options.cost < 0) return this.text('schedule.wrong-number');
		if (!options.quantums.every((q, i, all) => Number.isInteger(q) && (q > 0 || (q === 0 && i === all.length - 1)))) return this.text('schedule.wrong-quantums');
		try {
			this.result = this.run(options.algorithm);
			if (this.result.steps.length > 121) return this.text('schedule.long');
		} catch (error) {
			if (error instanceof RangeError) return this.text('schedule.long');
			throw error;
		}
		this.last = this.result.steps.length - 1;
		this.compare();
		return null;
	}
	/** @param {import('./schedule.js').Algorithm} algorithm */
	run(algorithm) {
		const options = { ...this.options, algorithm };
		// Con estos dos, el cambio no cuesta: el campo no está.
		if (algorithm === 'srtf' || algorithm === 'priority') options.cost = 0;
		return schedule(this.processes, options);
	}

	/** Qué ha pasado, en palabras. @param {Event} event */
	tell(event) {
		const { type, name, detail } = event;
		const { algorithm } = this.options;
		const details = { name, detail: detail === undefined ? '' : this.number(detail) };
		if (type === 'enters') return this.text(detail === undefined ? 'schedule.event.enters' : `schedule.event.enters.${algorithm}`, details);
		if (type === 'expires' && algorithm === 'feedback') return this.text('schedule.event.expires.feedback', { name, detail: this.number((detail ?? 0) + 1) });
		return this.text(`schedule.event.${type}`, details);
	}

	show() {
		const { steps, rows, times, use } = /** @type {ReturnType<typeof schedule>} */ (this.result);
		const { time, queue, events, running, switching } = steps[this.at];
		const finished = this.at === this.last;
		this.part('time').textContent = this.text('schedule.time', { time });
		this.part('message').textContent = events.map((e) => this.tell(e)).join(' ') || this.text(switching ? 'schedule.switching' : 'schedule.goes-on', { name: running ?? '' });

		const header = row(head(this.text('schedule.process')), ...steps.slice(0, -1).map((s) => head(String(s.time))));
		const body = this.processes.map(({ name }) =>
			row(
				head(name, 'row'),
				...steps.slice(0, -1).map((s) => {
					const state = s.time <= time ? (rows[name][s.time] ?? '.') : '.';
					const paying = state === 'L' && s.switching && s.running === name;
					const key = paying ? 'C' : state;
					const cell = node('td', key === '.' ? '' : this.text(`schedule.state.${key}`), key === '.' ? {} : { 'data-state': key });
					if (s.time === time) cell.setAttribute('data-now', '');
					return cell;
				}),
			),
		);
		this.part('grid').replaceChildren(node('thead', [header]), node('tbody', body));

		const levels = this.options.algorithm === 'feedback' ? this.options.quantums.length : 1;
		this.part('queue').replaceChildren(
			...Array.from({ length: levels }, (_, level) => {
				const names = queue.filter((q) => levels === 1 || q.level === level).map((q) => q.name);
				return node('p', [node('strong', this.text(levels === 1 ? 'schedule.queue' : 'schedule.queue.level', { level: level + 1 })), ` ${names.join(', ') || this.text('schedule.nobody')}`]);
			}),
		);

		this.part('result').hidden = !finished;
		if (!finished) return;
		const measures = /** @type {const} */ (['end', 'turnaround', 'waiting', 'response']);
		this.part('times').replaceChildren(
			node('thead', [row(head(this.text('schedule.process')), ...measures.map((m) => head(this.text(`schedule.${m}`))))]),
			node('tbody', [
				...this.processes.map(({ name }) => row(head(name, 'row'), ...measures.map((m) => node('td', String(times[name][m]))))),
				row(head(this.text('schedule.average'), 'row'), ...measures.map((m) => node('td', m === 'end' ? '' : this.number(average(times, m))))),
			]),
		);
		this.part('use').textContent = this.text('schedule.use', { use: this.number(use * 100) });
	}

	/** Los demás algoritmos, con los mismos procesos. */
	compare() {
		const measures = /** @type {const} */ (['turnaround', 'waiting', 'response']);
		this.part('compare').replaceChildren(
			node('thead', [row(head(this.text('algorithm')), ...measures.map((m) => head(this.text(`schedule.${m}`))))]),
			node(
				'tbody',
				ALGORITHMS.map((algorithm) => {
					/** @type {(string | Node)[]} */
					let cells;
					try {
						const { times } = this.run(algorithm);
						cells = measures.map((m) => node('td', this.number(average(times, m))));
					} catch {
						cells = measures.map(() => node('td', '–'));
					}
					const line = row(head(this.text(`schedule.${algorithm}`), 'row'), ...cells);
					if (algorithm === this.options.algorithm) line.setAttribute('aria-current', 'true');
					return line;
				}),
			),
		);
	}
}

export class Paging extends Player {
	/** @type {ReturnType<typeof paging> | undefined} */
	result;
	get algorithm() {
		return /** @type {import('./paging.js').Algorithm} */ (this.field('algorithm').value);
	}

	compute() {
		const accesses = parseAccesses(this.field('accesses').value);
		const count = Number(this.field('frames').value);
		if (!accesses) return this.text('paging.wrong');
		if (accesses.length > 40) return this.text('paging.long');
		if (!Number.isInteger(count) || count < 1 || count > 8) return this.text('paging.wrong-frames');
		this.result = paging(accesses, count, this.algorithm);
		this.last = accesses.length - 1;
		const counts = [1, 2, 3, 4, 5, 6];
		this.part('compare').replaceChildren(
			node('thead', [row(head(this.text('algorithm')), ...counts.map((n) => head(String(n))))]),
			node(
				'tbody',
				PAGE_ALGORITHMS.map((algorithm) => {
					const line = row(head(this.text(`paging.${algorithm}`), 'row'), ...counts.map((n) => node('td', String(paging(accesses, n, algorithm).faults))));
					if (algorithm === this.algorithm) line.setAttribute('aria-current', 'true');
					return line;
				}),
			),
		);
		return null;
	}

	/** @param {import('./paging.js').Step} step */
	tell({ page, write, fault, frame, out, written, spared, detail }) {
		const details = { page, out: out ?? '', frame, detail: detail === null ? '' : detail + 1, spared: spared.join(', ') };
		const said = [this.text(!fault ? 'paging.hit' : out === null ? 'paging.free' : 'paging.fault', details)];
		if (out !== null) {
			const clock = this.algorithm.startsWith('clock');
			if (clock && spared.length) said.push(this.text('paging.spared', details));
			said.push(this.text(this.algorithm === 'optimal' && detail === null ? 'paging.out.never' : `paging.out.${this.algorithm}`, details));
			if (written) said.push(this.text('paging.written', details));
		}
		if (write) said.push(this.text('paging.write', details));
		return said.join(' ');
	}

	show() {
		const { steps } = /** @type {ReturnType<typeof paging>} */ (this.result);
		const now = steps[this.at];
		const clock = this.algorithm.startsWith('clock');
		this.part('time').textContent = this.text('paging.time', { time: this.at + 1, total: steps.length });
		this.part('message').textContent = this.tell(now);
		const seen = steps.slice(0, this.at + 1);
		this.part('faults').textContent = this.text('paging.faults', { faults: seen.filter((s) => s.fault).length });

		/** @param {number} i @param {HTMLElement} cell */
		const mark = (i, cell) => {
			if (i === this.at) cell.setAttribute('data-now', '');
			return cell;
		};
		this.part('grid').replaceChildren(
			node('thead', [row(head(this.text('paging.page')), ...steps.map((s, i) => mark(i, head(s.page + (s.write ? 'w' : '')))))]),
			node('tbody', [
				...now.frames.map((_, f) =>
					row(
						head(this.text('paging.frame', { frame: f }), 'row'),
						...steps.map((s, i) => {
							const inside = i <= this.at ? s.frames[f] : null;
							const cell = node('td', inside?.page ?? '');
							if (inside && clock && inside.page) cell.append(node('sub', `${inside.used ? 1 : 0}${this.algorithm === 'clock-modified' ? (inside.modified ? 1 : 0) : ''}`));
							if (inside && s.frame === f) cell.dataset.state = s.fault ? 'B' : 'E';
							return mark(i, cell);
						}),
					),
				),
				row(head(this.text('paging.is-fault'), 'row'), ...steps.map((s, i) => mark(i, node('td', i <= this.at && s.fault ? this.text('paging.mark') : '')))),
			]),
		);
		this.part('hand').textContent = clock ? this.text(this.algorithm === 'clock' ? 'paging.hand' : 'paging.hand-modified', { frame: now.hand }) : '';
	}
}
