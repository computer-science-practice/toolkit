// @ts-check
// Dibujo de la memoria de un programa en marcha: a la izquierda, las variables de cada función que no ha
// terminado; a la derecha, la memoria reservada con `malloc` o `alloc`; y una flecha por cada puntero. Los
// datos los da el intérprete (`Picture`), así que el dibujo no se hace a mano. Lo usan `Memoria.astro` y el
// paso a paso de `Programa.astro`.

/** @typedef {import('../language/memory.js').Picture} Picture */
/** @typedef {import('../language/memory.js').View} View */
/** @typedef {{ x: number; y: number; width: number; height: number; slot: boolean }} Box */
/** @typedef {{ width: number; height: number; draw: (x: number, y: number) => string }} Part */

const WORDS = {
	es: { memory: 'Memoria', none: 'sin valor', points: 'apunta a', reserved: 'Memoria reservada', empty: 'sin variables', position: 'posición', more: '…' },
	en: { memory: 'Memory', none: 'no value', points: 'points to', reserved: 'Reserved memory', empty: 'no variables', position: 'position', more: '…' },
};

const CHARACTER = 7.9;
const CELL = 26;
const LABEL = 14;
const PAD = 10;
const GAP = 9;
const COLUMN = 76;
const PER_ROW = 10;
const MAX_WIDTH = 620;

const escape = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const round = (/** @type {number} */ value) => Math.round(value * 10) / 10;
const text = (/** @type {string} */ value, /** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ name, anchor = 'start') =>
	`<text class="${name}" x="${round(x)}" y="${round(y)}" text-anchor="${anchor}">${escape(value)}</text>`;
const rect = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ width, /** @type {number} */ height, /** @type {string} */ name, radius = 3) =>
	`<rect class="${name}" x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}" rx="${radius}"/>`;

/** Los valores sueltos de un dibujo, para ver cuáles cambian. @param {Picture} picture */
function values(picture) {
	/** @type {Map<string, string>} */
	const all = new Map();
	const visit = (/** @type {View} */ view) => {
		if (view.kind === 'cell') all.set(view.at, `${view.text} ${view.to}`);
		else if (view.kind === 'array') view.items.forEach(visit);
		else view.fields.forEach((field) => visit(field.view));
	};
	picture.frames.forEach(({ variables }) => variables.forEach((variable) => visit(variable.view)));
	picture.heap.forEach((block) => visit(block.view));
	return all;
}

/**
 * @param {Picture} picture @param {'es' | 'en'} lang
 * @param {Picture | null} [before] El paso anterior: lo que ha cambiado desde entonces se resalta.
 */
export function drawMemory(picture, lang, before = null) {
	const words = WORDS[lang];
	const old = before ? values(before) : null;
	/** Dónde ha quedado cada casilla, vector o estructura. @type {Map<string, Box>} */
	const places = new Map();
	/** @type {{ x: number; y: number; to: string }[]} */
	const arrows = [];

	/** @param {View} view @param {boolean} inArray @returns {Part} */
	const part = (view, inArray) => {
		if (view.kind === 'cell') {
			let label = view.text ?? '?';
			// En un vector de caracteres sobran las comillas, pero un espacio hay que verlo.
			if (inArray && /^'.*'$/s.test(label)) label = label === "' '" ? '␣' : label.slice(1, -1);
			const width = Math.max(inArray && !view.pointer ? 24 : 34, label.length * CHARACTER + 12);
			const changed = old !== null && view.text !== null && old.get(view.at) !== `${view.text} ${view.to}`;
			return {
				width, height: CELL,
				draw(x, y) {
					if (!places.has(view.at)) places.set(view.at, { x, y, width, height: CELL, slot: inArray });
					const box = rect(x, y, width, CELL, `memoria-casilla${changed ? ' memoria-cambia' : ''}`);
					if (!view.to) return box + text(label, x + width / 2, y + 17.5, view.text === null ? 'memoria-vacio' : 'memoria-valor', 'middle');
					arrows.push({ x: x + width / 2, y: y + CELL / 2, to: view.to });
					return `${box}<circle class="memoria-punta" cx="${round(x + width / 2)}" cy="${round(y + CELL / 2)}" r="3.5"/>`;
				},
			};
		}
		if (view.kind === 'array') return array(view);
		return table(view.fields.map(({ name, view: inner }) => ({ name, part: part(inner, false) })), view.at, 'memoria-estructura');
	};

	/** Filas con un nombre a la izquierda, dentro de un recuadro. @param {{ name: string; part: Part }[]} rows @param {string | null} at @param {string} name @param {string} [title] @returns {Part} */
	const table = (rows, at, name, title) => {
		const names = Math.max(0, ...rows.map((row) => row.name.length)) * CHARACTER;
		const top = title ? 24 : PAD - 3;
		const width = Math.max(names + (names ? 8 : 0) + Math.max(0, ...rows.map((row) => row.part.width)) + 2 * PAD, (title?.length ?? 0) * CHARACTER + 2 * PAD);
		const height = top + rows.reduce((sum, row) => sum + row.part.height + 5, 0) - (rows.length ? 5 : 0) + PAD - 3;
		return {
			width, height,
			draw(x, y) {
				if (at !== null) places.set(at, { x, y, width, height: Math.min(height, 40), slot: false });
				let next = y + top;
				const inside = rows.map((row) => {
					const drawn = text(row.name, x + PAD + names, next + 17.5, 'memoria-nombre', 'end') + row.part.draw(x + PAD + names + (names ? 8 : 0), next);
					next += row.part.height + 5;
					return drawn;
				});
				return rect(x, y, width, height, name, 6) + (title ? text(title, x + PAD, y + 16, 'memoria-titulo') : '') + inside.join('');
			},
		};
	};

	/** @param {import('../language/memory.js').ArrayView} view @returns {Part} */
	const array = (view) => {
		const { at, first, items, cut } = view;
		if (items.some(({ kind }) => kind !== 'cell')) {
			return table(items.map((item, index) => ({ name: String(index + first), part: item.kind === 'record' && isEmpty(item) ? part({ kind: 'cell', at: item.at, text: null, to: null, pointer: false }, true) : part(item, true) })), at, 'memoria-vector');
		}
		const parts = items.map((item) => part(item, true));
		const size = Math.max(...parts.map(({ width }) => width));
		const perRow = Math.max(1, Math.min(size < 30 ? PER_ROW * 2 : PER_ROW, Math.floor(420 / size)));
		const rows = Math.ceil(parts.length / perRow);
		return {
			width: Math.min(parts.length, perRow) * size + (cut ? 16 : 0),
			height: rows * (CELL + LABEL),
			draw(x, y) {
				const drawn = items.map((item, index) => {
					const [left, top] = [x + (index % perRow) * size, y + Math.floor(index / perRow) * (CELL + LABEL)];
					// Todas las casillas, igual de anchas.
					const cell = part(item, true);
					const inner = cell.draw(left, top).replace(/width="[\d.]+"/, `width="${round(size)}"`).replace(/ x="[\d.]+"( y="[\d.]+" text-anchor="middle")/, ` x="${round(left + size / 2)}"$1`).replace(/cx="[\d.]+"/, `cx="${round(left + size / 2)}"`);
					places.set(/** @type {import('../language/memory.js').CellView} */ (item).at, { x: left, y: top, width: size, height: CELL, slot: true });
					const last = arrows.at(-1);
					if (last && /** @type {import('../language/memory.js').CellView} */ (item).to) last.x = left + size / 2;
					return inner + text(String(index + first), left + size / 2, top + CELL + 11, 'memoria-indice', 'middle');
				});
				return drawn.join('') + (cut ? text(words.more, x + perRow * size + 4, y + 17.5, 'memoria-nombre') : '');
			},
		};
	};

	// La pila: el programa principal arriba y la última llamada abajo.
	const frames = picture.frames.map(({ name, variables }, index) =>
		table(variables.length ? variables.map(({ name: variable, view }) => ({ name: variable, part: part(view, false) })) : [], null, `memoria-marco${index === picture.frames.length - 1 ? ' memoria-activo' : ''}`, variables.length ? name : `${name} (${words.empty})`));
	let y = 1;
	let body = '';
	const left = Math.max(...frames.map(({ width }) => width));
	for (const frame of frames) {
		body += frame.draw(1, y);
		y += frame.height + GAP;
	}
	let bottom = y - GAP;

	// Los bloques reservados: los que se enlazan van en la misma fila.
	const heap = rows(picture).map((row) => row.map((block) => ({ block, part: block.view.kind === 'cell' || block.view.kind === 'array' ? padded(part(block.view, false)) : part(block.view, false) })));
	const start = left + COLUMN;
	/** Los recuadros de los bloques: una flecha que tendría que pasar por encima de alguno los rodea. @type {{ x: number; y: number; width: number; height: number }[]} */
	const blocks = [];
	let right = left;
	y = 1;
	for (const row of heap) {
		let x = start;
		let height = 0;
		for (const { part: drawn } of row) {
			if (x > start && x + drawn.width > start + MAX_WIDTH) {
				x = start;
				y += height + 22;
				height = 0;
			}
			body += drawn.draw(x, y);
			blocks.push({ x, y, width: drawn.width, height: drawn.height });
			right = Math.max(right, x + drawn.width);
			x += drawn.width + 34;
			height = Math.max(height, drawn.height);
		}
		y += height + 18;
		bottom = Math.max(bottom, y - 18);
	}

	let turns = 0;
	let lanes = 0;
	for (const { x, y: from, to } of arrows) {
		const box = places.get(to) ?? places.get(to.replace(/:.*/, ':0'));
		if (!box) continue;
		const target = blocks.find((block) => block.x <= box.x && box.x < block.x + block.width && block.y <= box.y && box.y < block.y + block.height);
		const middle = box.y + box.height / 2;
		const between = target ? blocks.filter((block) => block !== target && block.x > x && block.x + block.width < target.x && block.y < Math.max(from, middle) && block.y + block.height > Math.min(from, middle)) : [];
		if (target && between.length) {
			const lane = Math.max(from, ...[target, ...between].map((block) => block.y + block.height)) + 12 + 8 * lanes++;
			body += around(x, from, target, lane);
			bottom = Math.max(bottom, lane + 2);
			continue;
		}
		const [line, reach] = arrow(x, from, box, left, () => 22 + 11 * (turns++ % 5));
		body += line;
		right = Math.max(right, reach);
	}
	const [width, height] = [Math.ceil(right + 2), Math.ceil(bottom + 2)];
	return `<svg class="memoria-dibujo" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escape(describeMemory(picture, lang))}">${body}</svg>`;
}

/** ¿No tiene aún ningún valor? Así, una estructura ocupa menos. @param {View} view @returns {boolean} */
function isEmpty(view) {
	if (view.kind === 'cell') return view.text === null;
	return (view.kind === 'array' ? view.items : view.fields.map((field) => field.view)).every(isEmpty);
}

/** Un valor suelto o un vector reservado, en su recuadro. @param {Part} inner @returns {Part} */
function padded(inner) {
	return { width: inner.width + 12, height: inner.height + 12, draw: (x, y) => `${rect(x, y, inner.width + 12, inner.height + 12, 'memoria-estructura', 6)}${inner.draw(x + 6, y + 6)}` };
}

/** Los bloques reservados, por filas: cada uno detrás del que apunta a él. @param {Picture} picture */
function rows({ frames, heap }) {
	const at = (/** @type {string} */ to) => to.split(':')[0];
	/** @param {View} view @returns {string[]} */
	const pointers = (view) => (view.kind === 'cell' ? (view.to ? [at(view.to)] : []) : view.kind === 'array' ? view.items.flatMap(pointers) : view.fields.flatMap((field) => pointers(field.view)));
	const blocks = new Map(heap.map((block) => [at(block.view.at), block]));
	const linked = new Set(heap.flatMap((block) => pointers(block.view).filter((to) => to !== at(block.view.at))));
	// Primero, lo que cuelga de una variable; al final, lo que ya no alcanza nadie.
	const named = frames.flatMap(({ variables }) => variables.flatMap(({ view }) => pointers(view)));
	const starts = [...named.filter((id) => !linked.has(id)), ...[...blocks.keys()].filter((id) => !linked.has(id)), ...named, ...blocks.keys()];
	/** @type {(typeof heap)[]} */
	const found = [];
	for (const first of starts) {
		/** @type {typeof heap} */
		const row = [];
		for (let id = /** @type {string | undefined} */ (first); id !== undefined && blocks.has(id); id = row.length ? pointers(/** @type {(typeof heap)[number]} */ (row.at(-1)).view).find((to) => blocks.has(to)) : undefined) {
			row.push(/** @type {(typeof heap)[number]} */ (blocks.get(id)));
			blocks.delete(id);
		}
		if (row.length) found.push(row);
	}
	return found;
}

/** Una flecha de un puntero a su sitio, y hasta dónde llega por la derecha. @param {number} x @param {number} y @param {Box} box @param {number} edge Dónde acaban las variables. @param {() => number} bend @returns {[string, number]} */
function arrow(x, y, box, edge, bend) {
	const line = (/** @type {number[]} */ [x1, y1], /** @type {number[]} */ [x2, y2], /** @type {number[]} */ [tx, ty], /** @type {number[]} */ [dx, dy]) =>
		`<path class="memoria-flecha" d="M${round(x)} ${round(y)}C${round(x1)} ${round(y1)} ${round(x2)} ${round(y2)} ${round(tx - 5 * dx)} ${round(ty - 5 * dy)}"/><path class="memoria-punta" d="M${round(tx)} ${round(ty)}L${round(tx - 8 * dx - 4.5 * dy)} ${round(ty - 8 * dy - 4.5 * dx)}L${round(tx - 8 * dx + 4.5 * dy)} ${round(ty - 8 * dy + 4.5 * dx)}Z"/>`;
	const middle = box.y + box.height / 2;
	if (box.x > x + 20 && !(box.slot && box.x < edge)) {
		// Hacia la derecha.
		const bulge = Math.max(24, (box.x - x) / 2);
		return [line([x + bulge, y], [box.x - bulge, middle], [box.x, middle], [1, 0]), box.x];
	}
	const turn = bend();
	const side = Math.max(x, box.x + box.width) + turn;
	// De una variable a otra, o hacia atrás: se rodea por la derecha.
	if (box.slot) return [line([side + 20, y], [box.x + box.width / 2, box.y - 34], [box.x + box.width / 2, box.y], [0, 1]), side];
	return [line([side + 14, y], [side + 14, middle], [box.x + box.width, middle], [-1, 0]), side + 4];
}

/** Una flecha que pasa por debajo de los bloques y entra en el suyo desde abajo. @param {number} x @param {number} y @param {{ x: number; y: number; width: number; height: number }} target @param {number} lane */
function around(x, y, target, lane) {
	const [end, low] = [target.x + target.width / 2, target.y + target.height];
	return `<path class="memoria-flecha" d="M${round(x)} ${round(y)}C${round(x + 45)} ${round(y)} ${round(x + 40)} ${round(lane)} ${round(x + 90)} ${round(lane)}L${round(end - 30)} ${round(lane)}C${round(end - 8)} ${round(lane)} ${round(end)} ${round(lane)} ${round(end)} ${round(low + 5)}"/><path class="memoria-punta" d="M${round(end)} ${round(low)}L${round(end - 4.5)} ${round(low + 8)}L${round(end + 4.5)} ${round(low + 8)}Z"/>`;
}

/** El dibujo con palabras, para quien no lo ve. @param {Picture} picture @param {'es' | 'en'} lang */
export function describeMemory(picture, lang) {
	const words = WORDS[lang];
	/** @type {Map<string, string>} */
	const names = new Map();
	const name = (/** @type {View} */ view, /** @type {string} */ called) => {
		if (view.kind === 'array') view.items.forEach((item, index) => name(item, `${called}[${index + view.first}]`));
		if (view.kind === 'record') view.fields.forEach((field) => name(field.view, `${called}.${field.name}`));
		names.set(view.at, called);
	};
	picture.frames.forEach(({ variables }) => variables.forEach((variable) => name(variable.view, variable.name)));
	picture.heap.forEach((block) => name(block.view, block.name));
	/** @param {View} view @returns {string} */
	const say = (view) => {
		if (view.kind === 'array') return `[${view.items.map(say).join(', ')}${view.cut ? ', …' : ''}]`;
		if (view.kind === 'record') return `{${view.fields.map((field) => `${field.name}: ${say(field.view)}`).join(', ')}}`;
		return view.to ? `${words.points} ${names.get(view.to) ?? '?'}` : (view.text ?? words.none);
	};
	const frames = picture.frames.map((frame) => `${frame.name}: ${frame.variables.map((variable) => `${variable.name} = ${say(variable.view)}`).join('; ') || words.empty}.`);
	const heap = picture.heap.map((block) => `${block.name} = ${say(block.view)}`);
	return `${words.memory}. ${frames.join(' ')}${heap.length ? ` ${words.reserved}: ${heap.join('; ')}.` : ''}`;
}

/**
 * El dibujo de un programa justo antes de ejecutar una línea (o al terminar, sin `line`).
 * @param {string} source @param {import('../language/ast.js').Language} language @param {'es' | 'en'} lang
 * @param {{ input?: string; line?: number; time?: number }} [options] `time`: qué vez que pasa por esa línea, desde 1.
 * @param {typeof import('../language/index.js')} interpreter
 */
export function memoryAt(source, language, lang, { input = '', line, time = 1 } = {}, { analyze, execute }) {
	const { program, errors } = analyze(source, language);
	if (!program) throw errors[0];
	program.compound = true;
	const { steps, error, cut } = execute(program, { input, record: 2000 });
	if (error) throw error;
	const step = line === undefined ? (cut ? undefined : steps.at(-1)) : steps.filter((each) => each.line === line && each.kind !== 'end')[time - 1];
	if (!step?.memory) throw new Error(`Dibujo de la memoria: el programa no pasa ${time} veces por la línea ${line}.`);
	return drawMemory(step.memory, lang);
}
