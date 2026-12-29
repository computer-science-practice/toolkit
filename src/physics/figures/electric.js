// @ts-check
// Circuito eléctrico (`tipo: electrico`, ver `schema.js`), con los símbolos europeos. Las piezas van entre dos puntos de una
// cuadrícula; la corriente se marca de `de` a `a`, y la tensión, con el + en `de`. Una fuente sube la tensión de `de` a `a`.
import { board, f1, plain } from './board.js';

const HALF = 20;
const NAMES = /** @type {Record<string, [string, string]>} */ ({
	resistencia: ['resistencia', 'resistor'],
	impedancia: ['impedancia', 'impedance'],
	bateria: ['batería', 'battery'],
	fuente: ['fuente de tensión', 'voltage source'],
	'fuente-corriente': ['fuente de corriente', 'current source'],
	alterna: ['fuente de tensión alterna', 'AC voltage source'],
	condensador: ['condensador', 'capacitor'],
	bobina: ['bobina', 'inductor'],
	interruptor: ['interruptor', 'switch'],
	diodo: ['diodo', 'diode'],
	led: ['LED', 'LED'],
	fotodiodo: ['fotodiodo', 'photodiode'],
	bombilla: ['bombilla', 'light bulb'],
	amperimetro: ['amperímetro', 'ammeter'],
	voltimetro: ['voltímetro', 'voltmeter'],
	hueco: ['terminales abiertos', 'open terminals'],
	nmos: ['transistor nMOS', 'nMOS transistor'],
	pmos: ['transistor pMOS', 'pMOS transistor'],
	transformador: ['transformador', 'transformer'],
});
const SOURCES = ['bateria', 'fuente', 'alterna'];

const key = (/** @type {number[]} */ p) => `${p[0]},${p[1]}`;

/** Los nudos: los puntos unidos por cables son el mismo. Un cable toca lo que acaba encima de él. */
export function nodesOf(/** @type {any} */ diagram) {
	/** @type {Map<string, string>} */
	const parent = new Map();
	const find = (/** @type {string} */ k) => {
		if (!parent.has(k)) parent.set(k, k);
		let root = k;
		while (parent.get(root) !== root) root = /** @type {string} */ (parent.get(root));
		return root;
	};
	const wires = (diagram.cables ?? []).flatMap((/** @type {number[][]} */ w) => w.slice(1).map((p, i) => [w[i], p]));
	/** @type {number[][]} */
	const ends = [];
	for (const e of diagram.piezas) ends.push(...pinsOf(e).map((p) => p.at));
	for (const n of diagram.nudos ?? []) ends.push(n.en);
	for (const w of diagram.cables ?? []) ends.push(...w);
	for (const p of ends) find(key(p));
	for (const [a, b] of wires) {
		parent.set(find(key(a)), find(key(b)));
		for (const p of ends) {
			const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
			const inside = Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
			if (Math.abs(cross) < 1e-9 && inside) parent.set(find(key(p)), find(key(a)));
		}
	}
	return { find, wires, ends };
}

/** Las patas de una pieza. @returns {{ name: string; at: number[] }[]} */
export function pinsOf(/** @type {any} */ e) {
	if (e.tipo === 'nmos' || e.tipo === 'pmos') {
		const [x, y] = e.en;
		const [top, bottom] = e.tipo === 'nmos' ? ['D', 'S'] : ['S', 'D'];
		return [{ name: 'G', at: [x + (e.espejo ? 1 : -1), y] }, { name: top, at: [x, y - 1] }, { name: bottom, at: [x, y + 1] }];
	}
	if (e.tipo === 'transformador') {
		const [x, y] = e.en;
		const h = e.alto ?? 2;
		return [[x, y], [x, y + h], [x + 1, y], [x + 1, y + h]].map((at, i) => ({ name: String(i + 1), at }));
	}
	return [{ name: 'de', at: e.de }, { name: 'a', at: e.a }];
}

/** El símbolo, centrado en el origen y tumbado, con su pata `de` a la izquierda. Devuelve también cuánto ocupa a lo largo y a lo alto. */
function symbol(/** @type {any} */ e) {
	const line = (/** @type {string} */ d, cls = 'fis-pieza-linea') => `<path class="${cls}" d="${d}"/>`;
	const round = '<circle class="fis-forma" r="17"/>';
	switch (e.tipo) {
		case 'resistencia':
		case 'impedancia':
			if (e.zigzag) return { half: 21, side: 8, html: line('M-21 0l3.5-8 7 16 7-16 7 16 7-16 7 16 3.5-8') };
			return { half: HALF, side: 8, html: `<rect class="fis-forma" x="-20" y="-8" width="40" height="16"/>` };
		case 'bateria':
			return { half: 4, side: 16, html: line('M4-16V16') + line('M-4-8V8', 'fis-pieza-gruesa'), signs: true };
		case 'fuente':
			return { half: 17, side: 17, html: `${round}${line('M5 0h8M9-4v8M-12-4v8')}` };
		case 'fuente-corriente':
			return { half: 17, side: 17, html: `${round}${line('M-10 0H6')}<path class="fis-pieza-llena" d="M12 0l-9-5v10z"/>` };
		case 'alterna':
			return { half: 17, side: 17, html: round, wave: true };
		case 'condensador':
			return { half: 4, side: 14, html: line('M-4-14V14M4-14V14', 'fis-pieza-placa') };
		case 'bobina':
			return { half: 24, side: 9, html: line('M-24 0a6 7 0 0 1 12 0a6 7 0 0 1 12 0a6 7 0 0 1 12 0a6 7 0 0 1 12 0') };
		case 'interruptor':
			return { half: 14, side: e.cerrado ? 6 : 14, html: `${line(e.cerrado ? 'M-14 0L14-1' : 'M-14 0L11-13')}<circle class="fis-pieza-llena" cx="-14" r="2.5"/><circle class="fis-pieza-llena" cx="14" r="2.5"/>` };
		case 'diodo':
		case 'led':
		case 'fotodiodo': {
			const ray = e.tipo === 'led' ? 'M-2-13l7-9m-5 0.5l5-0.5 0 5M6-11l7-9m-5 0.5l5-0.5 0 5' : 'M3-22l-7 9m0.5-5l-0.5 5 5-0.5M12-22l-7 9m0.5-5l-0.5 5 5-0.5';
			return { half: 9, side: e.tipo === 'diodo' ? 10 : 22, html: `<path class="fis-forma" d="M-9-10V10L9 0Z"/>${line('M9-10V10')}${e.tipo === 'diodo' ? '' : line(ray, 'fis-pieza-fina')}` };
		}
		case 'bombilla':
			return { half: 15, side: 15, html: `<circle class="fis-forma" r="15"/>${line('M-10.6-10.6L10.6 10.6M-10.6 10.6L10.6-10.6')}` };
		case 'amperimetro':
		case 'voltimetro':
			return { half: 15, side: 15, html: '<circle class="fis-forma" r="15"/>', letter: e.tipo === 'amperimetro' ? 'A' : 'V' };
		case 'hueco':
			return { half: 0, side: 0, html: '' };
		default:
			throw new Error(`Circuito: no existe la pieza "${e.tipo}".`);
	}
}

/** @param {any} diagram @param {'es' | 'en'} lang */
export function drawElectric(diagram, lang) {
	const b = board(lang);
	const unit = diagram.escala ?? 70;
	const at = (/** @type {number[]} */ p) => [p[0] * unit, p[1] * unit];
	const { find, wires, ends } = nodesOf(diagram);
	const es = lang === 'es';

	for (const [p, q] of wires) b.line([at(p), at(q)], 'fis-cable', { layer: 'under' });

	/** Cuántas cosas llegan a cada punto: con tres o más, se dibuja el nudo. @type {Map<string, number>} */
	const arrivals = new Map();
	const arrive = (/** @type {number[]} */ p, n = 1) => arrivals.set(key(p), (arrivals.get(key(p)) ?? 0) + n);
	for (const e of diagram.piezas) for (const { at: p } of pinsOf(e)) arrive(p);
	for (const [p, q] of wires) {
		arrive(p);
		arrive(q);
	}
	for (const p of new Map(ends.map((q) => [key(q), q])).values()) {
		for (const [a, c] of wires) {
			if (key(p) === key(a) || key(p) === key(c)) continue;
			const cross = (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]);
			if (Math.abs(cross) < 1e-9 && (p[0] - a[0]) * (p[0] - c[0]) + (p[1] - a[1]) * (p[1] - c[1]) < 0) arrive(p, 2);
		}
	}
	for (const [k, n] of arrivals) {
		if (n < 3) continue;
		const [x, y] = at(k.split(',').map(Number));
		b.circle(x, y, 3.2, 'fis-nudo');
	}

	const told = [];
	/** Nombres de los nudos: el que se les ponga o un número. @type {Map<string, string>} */
	const names = new Map();
	for (const n of diagram.nudos ?? []) if (n.nombre) names.set(find(key(n.en)), plain(b.say(n.nombre)));
	let count = 0;
	const nameOf = (/** @type {number[]} */ p) => {
		const root = find(key(p));
		if (!names.has(root)) names.set(root, String(++count));
		return names.get(root);
	};

	for (const e of diagram.piezas) {
		const kind = NAMES[e.tipo]?.[es ? 0 : 1];
		if (!kind) throw new Error(`Circuito: no existe la pieza "${e.tipo}".`);
		const title = [e.nombre && plain(b.say(e.nombre)), e.valor && (es ? `de ${plain(b.say(e.valor))}` : `(${plain(b.say(e.valor))})`)].filter(Boolean).join(' ');
		if (e.tipo === 'nmos' || e.tipo === 'pmos') {
			told.push(transistor(b, e, at, unit, `${kind} ${title}`.trim(), nameOf, es));
			continue;
		}
		if (e.tipo === 'transformador') {
			told.push(transformer(b, e, at, `${kind} ${title}`.trim(), nameOf, es));
			continue;
		}
		const [p, q] = [at(e.de), at(e.a)];
		const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
		const length = Math.hypot(dx, dy);
		if (dx && dy) throw new Error(`Circuito: la pieza de ${key(e.de)} a ${key(e.a)} no va derecha.`);
		const [ux, uy] = [dx / length, dy / length];
		const [cx, cy] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
		const s = symbol(e);
		if (length < 2 * s.half + 12) throw new Error(`Circuito: no cabe la pieza de ${key(e.de)} a ${key(e.a)}.`);
		const leadA = [cx - ux * s.half, cy - uy * s.half];
		const leadB = [cx + ux * s.half, cy + uy * s.half];
		if (e.tipo === 'hueco') {
			b.circle(p[0], p[1], 3.5, 'fis-terminal', 'over');
			b.circle(q[0], q[1], 3.5, 'fis-terminal', 'over');
		} else {
			b.line([p, leadA], 'fis-cable', { layer: 'under' });
			b.line([leadB, q], 'fis-cable', { layer: 'under' });
			const angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
			b.add(`<g class="fis-pieza${e.resalta ? ' fis-resalta' : ''}" transform="translate(${f1(cx)} ${f1(cy)})${angle ? ` rotate(${angle})` : ''}">${s.html}</g>`);
			// La onda de una fuente alterna va siempre derecha.
			if (s.wave) b.path(`M${f1(cx - 9)} ${f1(cy)}q4.5-9 9 0t9 0`, 'fis-pieza-linea');
			if (s.letter) b.text(s.letter, cx, cy + 5);
			b.grow(cx - Math.max(s.side, s.half), cy - Math.max(s.side, s.half));
			b.grow(cx + Math.max(s.side, s.half), cy + Math.max(s.side, s.half));
		}

		const flat = dy === 0;
		// De qué lado van el nombre y el valor; enfrente, la tensión y la corriente.
		const side = e.lado ?? (flat ? 'n' : 'e');
		if (flat !== (side === 'n' || side === 's')) throw new Error(`Circuito: el lado "${side}" no vale para la pieza de ${key(e.de)} a ${key(e.a)}.`);
		const label = e.nombre && e.valor && !e.separado ? null : (e.nombre ?? e.valor);
		const gap = s.side + 7;
		const lines = label === null ? [e.nombre, e.valor] : label === undefined ? [] : [label];
		const oneLine = flat && lines.length === 2 ? `${b.say(e.nombre)} = ${b.say(e.valor)}` : null;
		if (flat) {
			const shown = oneLine ? [oneLine] : lines;
			shown.forEach((t, i) => b.text(t, cx, side === 'n' ? cy - gap - (shown.length - 1 - i) * 16 : cy + gap + 11 + i * 16));
		} else lines.forEach((t, i) => b.text(t, cx + (side === 'e' ? gap : -gap), cy + 5 + (i - (lines.length - 1) / 2) * 17, side === 'e' ? 'start' : 'end'));

		const away = side === 'n' || side === 'o' ? 1 : -1;
		if (s.signs && !e.tension && !e.sinSignos) {
			// En una batería, el + junto a la raya larga.
			const off = 11;
			b.text('+', flat ? cx + ux * 13 : cx + away * off, flat ? cy + away * off + 5 : cy + uy * 13 + 5, 'middle', 'fis-signo');
		}
		if (e.tension) {
			const t = b.say(e.tension);
			const reach = Math.min(length / 2 - 6, Math.max(s.half + 8, 22));
			const off = (e.tipo === 'hueco' ? 0 : s.side) + 13;
			// En una fuente, el + está en `a`.
			const plus = SOURCES.includes(e.tipo) ? 1 : -1;
			for (const [sign, k] of /** @type {[string, number][]} */ ([['+', plus], ['−', -plus]])) {
				if (flat) b.text(sign, cx + ux * k * reach, cy + away * off + 5, 'middle', 'fis-signo');
				else b.text(sign, cx + away * off, cy + uy * k * reach + 5, 'middle', 'fis-signo');
			}
			if (flat) b.text(t, cx, cy + away * off + 5, 'middle', 'fis-tension');
			else b.text(t, cx + away * (off - 5), cy + 5, away > 0 ? 'start' : 'end', 'fis-tension');
		}
		if (e.corriente) {
			const k = (length / 2 - s.half) / 2;
			const [ax, ay] = [cx - ux * (s.half + k - 5), cy - uy * (s.half + k - 5)];
			b.head(ax, ay, Math.atan2(dy, dx), 'fis-punta fis-b', 11);
			const off = 9;
			if (flat) b.text(e.corriente, ax - ux * 5, ay + away * off + (away > 0 ? 10 : 0), 'middle', 'fis-corriente');
			else b.text(e.corriente, ax + away * off, ay - uy * 5 + 5, away > 0 ? 'start' : 'end', 'fis-corriente');
		}
		const [from, to] = [nameOf(e.de), nameOf(e.a)];
		let line = `${kind}${title ? ` ${title}` : ''} ${es ? `entre ${from} y ${to}` : `between ${from} and ${to}`}`;
		if (e.tipo === 'interruptor') line += e.cerrado ? (es ? ', cerrado' : ', closed') : es ? ', abierto' : ', open';
		if (SOURCES.includes(e.tipo) && e.tipo !== 'alterna') line += es ? `, con el positivo en ${to}` : `, positive at ${to}`;
		if (/diodo|led/.test(e.tipo)) line += es ? `, con el ánodo en ${from}` : `, anode at ${from}`;
		if (e.tipo === 'fuente-corriente') line += es ? `, hacia ${to}` : `, towards ${to}`;
		if (e.corriente) line += es ? `, con la corriente ${plain(b.say(e.corriente))} de ${from} a ${to}` : `, with current ${plain(b.say(e.corriente))} from ${from} to ${to}`;
		if (e.tension) line += es ? `, con la tensión ${plain(b.say(e.tension))}` : `, with voltage ${plain(b.say(e.tension))}`;
		if (e.tension && !SOURCES.includes(e.tipo)) line += es ? ` (el más en ${from})` : ` (plus at ${from})`;
		told.push(line);
	}

	for (const n of diagram.nudos ?? []) {
		const [x, y] = at(n.en);
		if (n.tierra) {
			b.line([[x, y], [x, y + 12]], 'fis-cable', { layer: 'under' });
			b.path(`M${f1(x - 11)} ${f1(y + 12)}h22M${f1(x - 7)} ${f1(y + 17)}h14M${f1(x - 3)} ${f1(y + 22)}h6`, 'fis-pieza-linea', [[x - 11, y], [x + 11, y + 22]]);
			told.push(es ? `${nameOf(n.en)} está a tierra` : `${nameOf(n.en)} is grounded`);
		}
		if (n.terminal) b.circle(x, y, 3.5, 'fis-terminal', 'over');
		else if (n.nombre && !n.tierra && !n.oculto) b.circle(x, y, 3.2, 'fis-nudo');
		if (n.nombre) b.beside(n.nombre, x, y, n.lado ?? 'n', 9, 'fis-nombre');
	}
	for (const m of diagram.mallas ?? []) {
		const [x, y] = at(m.en);
		const r = m.radio ?? 17;
		const clock = m.sentido !== 'antihorario';
		const a0 = clock ? -2.4 : -0.74;
		const a1 = clock ? 1.9 : -5.04;
		const [sx, sy, ex, ey] = [x + r * Math.cos(a0), y + r * Math.sin(a0), x + r * Math.cos(a1), y + r * Math.sin(a1)];
		b.path(`M${f1(sx)} ${f1(sy)}A${r} ${r} 0 1 ${clock ? 1 : 0} ${f1(ex)} ${f1(ey)}`, 'fis-flecha fis-b', [[x - r, y - r], [x + r, y + r]]);
		b.head(ex + (clock ? -1 : 1) * 3 * Math.abs(Math.sin(a1)), ey, a1 + (clock ? Math.PI / 2 : -Math.PI / 2), 'fis-punta fis-b', 9);
		b.text(m.nombre, x, y + 5, 'middle', 'fis-corriente');
		told.push(`${es ? 'corriente de malla' : 'mesh current'} ${plain(b.say(m.nombre))} ${es ? (clock ? 'en el sentido de las agujas del reloj' : 'en sentido contrario a las agujas del reloj') : clock ? 'clockwise' : 'anticlockwise'}`);
	}
	for (const box of diagram.recuadros ?? []) {
		const [p, q] = [at(box.de), at(box.a)];
		b.rect(p[0], p[1], q[0] - p[0], q[1] - p[1], 'fis-recuadro', 'under', 8);
		if (box.nombre) b.text(box.nombre, (p[0] + q[0]) / 2, p[1] - 6, 'middle', 'fis-nota', 13);
	}
	for (const t of diagram.textos ?? []) b.beside(t.texto, ...(/** @type {[number, number]} */ (at(t.en))), t.lado ?? 'e', 0, 'fis-nota', 13);

	const text = diagram.descripcion ? b.say(diagram.descripcion) : `${es ? 'Circuito eléctrico' : 'Electric circuit'}: ${told.join('; ')}.`;
	return b.svg(text);
}

/** @param {import('./board.js').Board} b @param {any} e @param {(p: number[]) => number[]} at @param {number} unit @param {string} title @param {(p: number[]) => string | undefined} nameOf @param {boolean} es */
function transistor(b, e, at, unit, title, nameOf, es) {
	const [x, y] = at(e.en);
	const m = e.espejo ? -1 : 1;
	const p = e.tipo === 'pmos';
	// La puerta, la rendija del óxido y el canal; el canal queda 10 px a un lado de la vertical.
	const channel = x - 12 * m;
	const gate = channel - 6 * m;
	b.line([[x, y - unit], [x, y - 12], [channel, y - 12]], 'fis-cable', { layer: 'under' });
	b.line([[x, y + unit], [x, y + 12], [channel, y + 12]], 'fis-cable', { layer: 'under' });
	b.line([[channel, y - 17], [channel, y + 17]], 'fis-pieza-gruesa');
	b.line([[gate, y - 14], [gate, y + 14]], 'fis-pieza-linea');
	const tip = p ? gate - 8 * m : gate;
	if (p) b.circle(gate - 4 * m, y, 4, 'fis-forma');
	b.line([[x - unit * m, y], [tip, y]], 'fis-cable', { layer: 'under' });
	// La flecha está en la fuente: hacia fuera en un nMOS, hacia dentro en un pMOS.
	if (e.flecha !== false) {
		if (p) b.head(channel + 1 * m, y - 12, m > 0 ? Math.PI : 0, 'fis-pieza-llena', 8);
		else b.head(x, y + 12, m > 0 ? 0 : Math.PI, 'fis-pieza-llena', 8);
	}
	if (e.nombre) b.text(e.nombre, x + 10 * m, y + 5, m > 0 ? 'start' : 'end');
	const [g, top, bottom] = pinsOf(e);
	if (e.patas) {
		b.text('G', gate - (p ? 14 : 6) * m, y - 6, m > 0 ? 'end' : 'start', 'fis-nota', 12);
		b.text(top.name, x + 7 * m, y - 18, m > 0 ? 'start' : 'end', 'fis-nota', 12);
		b.text(bottom.name, x + 7 * m, y + 27, m > 0 ? 'start' : 'end', 'fis-nota', 12);
	}
	if (e.corriente) {
		b.head(x, y - unit * 0.42, Math.PI / 2, 'fis-punta fis-b', 11);
		b.text(e.corriente, x + 9 * m, y - unit * 0.42 - 1, m > 0 ? 'start' : 'end', 'fis-corriente');
	}
	const [drain, source] = p ? [bottom, top] : [top, bottom];
	return es ? `${title}, con la puerta en ${nameOf(g.at)}, el drenador en ${nameOf(drain.at)} y la fuente en ${nameOf(source.at)}` : `${title}, with its gate at ${nameOf(g.at)}, drain at ${nameOf(drain.at)} and source at ${nameOf(source.at)}`;
}

/** @param {import('./board.js').Board} b @param {any} e @param {(p: number[]) => number[]} at @param {string} title @param {(p: number[]) => string | undefined} nameOf @param {boolean} es */
function transformer(b, e, at, title, nameOf, es) {
	const [p1, p2, s1, s2] = pinsOf(e).map((p) => at(p.at));
	const mid = (p1[1] + p2[1]) / 2;
	for (const [[x, top], [, bottom], k] of /** @type {[number[], number[], number][]} */ ([[p1, p2, 1], [s1, s2, -1]])) {
		b.line([[x, top], [x, mid - 28]], 'fis-cable', { layer: 'under' });
		b.line([[x, mid + 28], [x, bottom]], 'fis-cable', { layer: 'under' });
		b.path(`M${f1(x)} ${f1(mid - 28)}${`a8 7 0 0 ${k > 0 ? 1 : 0} 0 14`.repeat(4)}`, 'fis-pieza-linea');
	}
	const cx = (p1[0] + s1[0]) / 2;
	b.line([[cx - 3, mid - 30], [cx - 3, mid + 30]], 'fis-pieza-linea');
	b.line([[cx + 3, mid - 30], [cx + 3, mid + 30]], 'fis-pieza-linea');
	if (e.vueltas) {
		b.text(e.vueltas[0], p1[0] - 8, mid + 5, 'end');
		b.text(e.vueltas[1], s1[0] + 8, mid + 5, 'start');
	}
	if (e.nombre) b.text(e.nombre, cx, mid - 38);
	const pins = pinsOf(e).map((p) => nameOf(p.at));
	const turns = e.vueltas ? (es ? `, con ${plain(b.say(e.vueltas[0]))} en el primario y ${plain(b.say(e.vueltas[1]))} en el secundario` : `, with ${plain(b.say(e.vueltas[0]))} on the primary and ${plain(b.say(e.vueltas[1]))} on the secondary`) : '';
	return es ? `${title}: el primario entre ${pins[0]} y ${pins[1]}, el secundario entre ${pins[2]} y ${pins[3]}${turns}` : `${title}: primary between ${pins[0]} and ${pins[1]}, secondary between ${pins[2]} and ${pins[3]}${turns}`;
}
