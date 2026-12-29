// @ts-check
// Figuras de semiconductores y de niveles de energía (ver `schema.js`): niveles con sus transiciones, bandas, un cristal de
// silicio, la unión p-n y un MOSFET cortado por la mitad.
import { board, plain } from './board.js';

const electron = (/** @type {import('./board.js').Board} */ b, /** @type {number} */ x, /** @type {number} */ y) => b.circle(x, y, 4, 'fis-electron', 'over');
const hole = (/** @type {import('./board.js').Board} */ b, /** @type {number} */ x, /** @type {number} */ y) => b.circle(x, y, 4, 'fis-hueco-carga', 'over');

/** `tipo: niveles`. @param {any} d @param {'es' | 'en'} lang */
export function drawLevels(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	const values = d.niveles.map((/** @type {any} */ n) => n.energia);
	const [low, high] = [Math.min(...values), Math.max(...values)];
	const height = d.alto ?? 210;
	const Y = (/** @type {number} */ e) => (d.iguales ? height * (1 - [...values].sort((p, q) => p - q).indexOf(e) / (values.length - 1)) : height * (1 - (e - low) / (high - low)));
	const width = Math.max(150, 40 + 74 * (d.transiciones?.length ?? 0));
	const names = new Map();
	for (const n of d.niveles) {
		const y = Y(n.energia);
		b.line([[0, y], [width, y]], 'fis-nivel');
		if (n.nombre) b.text(n.nombre, -8, y + 5, 'end');
		if (n.valor) b.text(n.valor, width + 8, y + 5, 'start');
		for (let i = 0; i < (n.electrones ?? 0); i++) electron(b, 18 + i * 14, y);
		names.set(n.id ?? n.nombre, n.energia);
	}
	const told = [];
	(d.transiciones ?? []).forEach((/** @type {any} */ t, /** @type {number} */ i) => {
		const [from, to] = [names.get(t.de), names.get(t.a)];
		if (from === undefined || to === undefined) throw new Error(`Niveles: no existe el nivel "${t.de}" o "${t.a}".`);
		const x = 40 + 74 * i;
		b.arrow([x, Y(from)], [x, Y(to)], from > to ? 'a' : 'b');
		if (t.nombre) {
			// En el hueco más alto de los que cruza la flecha, para no pisar un nivel intermedio.
			const cuts = values.map(Y).filter((/** @type {number} */ y) => y >= Math.min(Y(from), Y(to)) && y <= Math.max(Y(from), Y(to))).sort((/** @type {number} */ p, /** @type {number} */ q) => p - q);
			const gaps = cuts.slice(1).map((/** @type {number} */ y, /** @type {number} */ k) => [cuts[k], y]);
			const [top, bottom] = gaps.reduce((/** @type {number[]} */ best, /** @type {number[]} */ g) => (g[1] - g[0] > best[1] - best[0] + 1e-6 ? g : best));
			b.text(t.nombre, x + 8, (top + bottom) / 2 + 5, 'start');
		}
		told.push(es ? `una flecha de ${plain(b.say(t.de))} a ${plain(b.say(t.a))}` : `an arrow from ${plain(b.say(t.de))} to ${plain(b.say(t.a))}`);
	});
	const list = [...d.niveles].sort((p, q) => p.energia - q.energia).map((/** @type {any} */ n) => [n.nombre, n.valor].filter(Boolean).map((t) => plain(b.say(t))).join(' '));
	return b.svg(d.descripcion ? b.say(d.descripcion) : `${es ? 'Niveles de energía, de abajo arriba' : 'Energy levels, from bottom to top'}: ${list.join(', ')}.${told.length ? ` ${es ? 'Hay' : 'There is'} ${told.join(es ? ' y ' : ' and ')}.` : ''}`);
}

/** `tipo: bandas`: la banda de valencia y la de conducción de uno o varios materiales. @param {any} d @param {'es' | 'en'} lang */
export function drawBands(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	const w = 118;
	const told = [];
	const bandH = 44;
	const scale = 16;
	const doped = d.columnas.some((/** @type {any} */ c) => c.donador || c.aceptor);
	d.columnas.forEach((/** @type {any} */ c, /** @type {number} */ i) => {
		const x = i * (w + (doped ? 150 : 62));
		const top = -(c.gap ?? 0) * scale * (c.gap && c.gap < 3 ? 2 : 1) * (d.columnas.length === 1 || doped ? 1.8 : 1);
		b.rect(x, 0, w, bandH, 'fis-banda fis-banda-llena');
		b.rect(x, top - bandH - (c.gap ? 0 : -18), w, bandH, `fis-banda${c.gap ? '' : ' fis-banda-media'}`);
		const cy = top - bandH / 2 - (c.gap ? 0 : -9);
		b.text(es ? 'conducción' : 'conduction', x + w / 2, top - bandH - (c.gap ? 0 : -18) + 15, 'middle', 'fis-nota', 12);
		b.text(es ? 'valencia' : 'valence', x + w / 2, bandH - 7, 'middle', 'fis-nota', 12);
		if (c.gap) {
			const gx = x + w + 9;
			b.arrow([gx, 0], [gx, top], 'gris', { both: true, size: 7 });
			b.text(c.rotulo ?? `${String(c.gap).replace('.', ',')} eV`, gx + 6, top / 2 + 5, 'start');
		}
		for (const [value, name] of [[c.donador, es ? 'donador' : 'donor'], [c.aceptor, es ? 'aceptor' : 'acceptor']]) {
			if (!value) continue;
			const y = name[0] === 'd' ? top + 9 : -9;
			b.line([[x + 6, y], [x + w - 6, y]], 'fis-guia');
			b.text(name, x + w + 20, y + 4, 'start', 'fis-nota', 12);
		}
		if (c.fermi !== undefined) {
			const y = top * c.fermi;
			b.line([[x - 12, y], [x + w, y]], 'fis-fermi');
			b.text('E_F', x - 17, y + 5, 'end');
		}
		for (let k = 0; k < (c.electrones ?? 0); k++) electron(b, x + (w * (k + 0.5)) / c.electrones, cy + 12);
		for (let k = 0; k < (c.huecos ?? 0); k++) hole(b, x + (w * (k + 0.5)) / c.huecos, 10);
		if (c.nombre) b.text(c.nombre, x + w / 2, bandH + 20, 'middle', 'fis-nombre');
		const name = c.nombre ? plain(b.say(c.nombre)) : es ? 'Material' : 'Material';
		told.push(c.gap ? (es ? `${name}: entre la banda de valencia y la de conducción hay ${String(c.gap).replace('.', ',')} eV` : `${name}: there are ${String(c.gap).replace('.', ',')} eV between the valence band and the conduction band`) : es ? `${name}: las dos bandas se solapan` : `${name}: the two bands overlap`);
		if (c.electrones || c.huecos) told.push(es ? `hay ${c.electrones ?? 0} electrones en la de conducción y ${c.huecos ?? 0} huecos en la de valencia` : `there are ${c.electrones ?? 0} electrons in the conduction band and ${c.huecos ?? 0} holes in the valence band`);
	});
	return b.svg(d.descripcion ? b.say(d.descripcion) : `${told.join('. ')}.`);
}

/** `tipo: cristal`: nueve átomos de silicio con sus enlaces; el del centro puede ser un dopante. @param {any} d @param {'es' | 'en'} lang */
export function drawCrystal(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	const s = 78;
	const pair = (/** @type {number} */ x, /** @type {number} */ y, /** @type {boolean} */ flat, missing = false) => {
		const o = 6;
		const [p, q] = flat ? [[x, y - o], [x, y + o]] : [[x - o, y], [x + o, y]];
		electron(b, p[0], p[1]);
		if (missing) hole(b, q[0], q[1]);
		else electron(b, q[0], q[1]);
	};
	for (let i = 0; i < 3; i++)
		for (let j = 0; j < 3; j++) {
			const [x, y] = [i * s, j * s];
			const centre = i === 1 && j === 1;
			const symbol = centre && d.dopante ? d.dopante : 'Si';
			b.circle(x, y, 17, symbol === 'Si' ? 'fis-forma' : 'fis-forma fis-forma-resalta');
			b.add(`<text class="fis-nombre" x="${x}" y="${y + 5}" text-anchor="middle">${symbol}</text>`, 'over');
			// Al boro le falta un electrón: queda un hueco en uno de sus enlaces.
			if (i < 2) pair(x + s / 2, y, true, Boolean(d.hueco) && centre);
			if (j < 2) pair(x, y + s / 2, false);
		}
	if (d.electron) {
		electron(b, 1.42 * s, 1.42 * s);
		b.arrow([1.47 * s, 1.47 * s], [1.72 * s, 1.72 * s], 'a', { size: 7 });
	}
	const atom = /** @type {Record<string, [string, string]>} */ ({ P: ['fósforo', 'phosphorus'], As: ['arsénico', 'arsenic'], B: ['boro', 'boron'], Ga: ['galio', 'gallium'], Al: ['aluminio', 'aluminium'] })[d.dopante ?? ''];
	const extra = `${d.electron ? (es ? ' Sobra un electrón, que queda libre.' : ' One electron is left over and is free to move.') : ''}${d.hueco ? (es ? ' En uno de los enlaces falta un electrón: hay un hueco.' : ' One of the bonds is missing an electron: there is a hole.') : ''}`;
	const text = es ? `Nueve átomos de un cristal de silicio, unidos por enlaces de dos electrones.${atom ? ` El del centro es de ${atom[0]}.` : ''}${extra}` : `Nine atoms of a silicon crystal, joined by bonds of two electrons.${atom ? ` The one in the middle is ${atom[1]}.` : ''}${extra}`;
	return b.svg(d.descripcion ? b.say(d.descripcion) : text);
}

/** `tipo: union`: una unión p-n, sin polarizar, en directa o en inversa. @param {any} d @param {'es' | 'en'} lang */
export function drawJunction(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	const bias = d.polarizacion ?? 'ninguna';
	const zone = { ninguna: 78, directa: 38, inversa: 126 }[/** @type {'ninguna'} */ (bias)];
	const [w, h] = [360, 116];
	const mid = w / 2;
	b.rect(0, 0, mid, h, 'fis-zona-p');
	b.rect(mid, 0, mid, h, 'fis-zona-n');
	b.rect(mid - zone / 2, 0, zone, h, 'fis-zona-carga');
	b.text('p', 20, 20, 'middle', 'fis-nombre', 16);
	b.text('n', w - 20, 20, 'middle', 'fis-nombre', 16);
	const free = mid - zone / 2;
	const rows = [36, 60, 84];
	rows.forEach((y, j) => {
		for (let x = 18 + (j % 2) * 11; x < free - 8; x += 24) {
			hole(b, x, y);
			electron(b, w - x, y);
		}
	});
	// Los iones fijos de la zona de carga: negativos en el lado p y positivos en el n.
	for (const y of [30, 58, 86])
		for (let x = mid - 11; x > mid - zone / 2 + 5; x -= 18) {
			b.text('−', x, y + 5, 'middle', 'fis-signo');
			b.text('+', w - x, y + 5, 'middle', 'fis-signo');
		}
	if (d.campo !== false) {
		b.arrow([mid + Math.max(zone / 2, 28), h + 14], [mid - Math.max(zone / 2, 28), h + 14], 'a', { size: 9 });
		b.text('E', mid, h + 33);
	}
	if (d.rotulo !== false) b.text(es ? 'zona de carga' : 'depletion region', mid, -9, 'middle', 'fis-nota', 13);
	if (bias !== 'ninguna') {
		const plus = bias === 'directa';
		const y = h + 62;
		b.line([[0, h / 2], [-26, h / 2], [-26, y], [mid - 6, y]], 'fis-cable');
		b.line([[w, h / 2], [w + 26, h / 2], [w + 26, y], [mid + 6, y]], 'fis-cable');
		b.line([[mid - 6, y - (plus ? 15 : 8)], [mid - 6, y + (plus ? 15 : 8)]], plus ? 'fis-pieza-linea' : 'fis-pieza-gruesa');
		b.line([[mid + 6, y - (plus ? 8 : 15)], [mid + 6, y + (plus ? 8 : 15)]], plus ? 'fis-pieza-gruesa' : 'fis-pieza-linea');
		b.text(plus ? '+' : '−', mid - 18, y - 6, 'middle', 'fis-signo');
		b.text(plus ? '−' : '+', mid + 18, y - 6, 'middle', 'fis-signo');
		if (plus) {
			b.head(-26, y - 30, -Math.PI / 2, 'fis-punta fis-b', 11);
			b.text('I', -36, y - 30, 'end', 'fis-corriente');
		}
	}
	const states = /** @type {Record<string, [string, string]>} */ ({
		ninguna: ['sin polarizar', 'with no bias'],
		directa: ['en directa: el positivo de la batería, en el lado p; la zona de carga es estrecha y pasa corriente', 'forward biased: the positive terminal of the battery is on the p side; the depletion region is narrow and current flows'],
		inversa: ['en inversa: el positivo de la batería, en el lado n; la zona de carga es ancha', 'reverse biased: the positive terminal of the battery is on the n side; the depletion region is wide'],
	});
	const text = es
		? `Unión p-n ${states[bias][0]}. A la izquierda, el lado p, con huecos; a la derecha, el lado n, con electrones. En medio, la zona de carga, sin portadores: iones negativos en el lado p y positivos en el n.`
		: `P-n junction ${states[bias][1]}. On the left, the p side, with holes; on the right, the n side, with electrons. In between, the depletion region, with no carriers: negative ions on the p side and positive ions on the n side.`;
	return b.svg(d.descripcion ? b.say(d.descripcion) : text);
}

/** `tipo: mosfet`: un MOSFET cortado por la mitad; con `flotante`, una celda de memoria flash. @param {any} d @param {'es' | 'en'} lang */
export function drawMosfet(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	const n = (d.canal ?? 'n') === 'n';
	const w = 340;
	const lift = d.flotante ? 34 : 0;
	b.rect(0, 0, w, 104, n ? 'fis-zona-p' : 'fis-zona-n');
	b.rect(28, 0, 84, 38, n ? 'fis-zona-n' : 'fis-zona-p');
	b.rect(w - 112, 0, 84, 38, n ? 'fis-zona-n' : 'fis-zona-p');
	b.rect(100, -12 - lift, 140, 12 + lift, 'fis-oxido');
	if (d.flotante) b.rect(112, -32, 116, 18, 'fis-metal');
	b.rect(100, -30 - lift, 140, 18, 'fis-metal');
	for (const x of [50, w - 90]) b.rect(x, -14, 40, 14, 'fis-metal');
	b.text(n ? 'n' : 'p', 70, 25, 'middle', 'fis-nombre');
	b.text(n ? 'n' : 'p', w - 70, 25, 'middle', 'fis-nombre');
	b.text(n ? 'p' : 'n', w / 2, 88, 'middle', 'fis-nombre');
	const wire = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ name) => {
		b.line([[x, y], [x, -70 - lift]], 'fis-cable');
		b.text(name, x, -78 - lift, 'middle', 'fis-texto', 13);
	};
	wire(70, -14, es ? 'fuente (S)' : 'source (S)');
	wire(w / 2, -30 - lift, es ? 'puerta (G)' : 'gate (G)');
	wire(w - 70, -14, es ? 'drenador (D)' : 'drain (D)');
	b.line([[234, -6], [234, -38 - lift]], 'fis-guia');
	b.text(es ? 'óxido' : 'oxide', 230, -43 - lift, 'middle', 'fis-nota', 13);
	if (d.flotante) {
		b.line([[112, -23], [40, -34]], 'fis-guia');
		b.text(es ? 'puerta flotante' : 'floating gate', 38, -36, 'end', 'fis-nota', 13);
		for (let i = 0; i < (d.cargaFlotante ?? 0); i++) electron(b, 124 + i * 13, -23);
	}
	if (d.formado) {
		b.rect(112, 0, 116, 9, 'fis-canal');
		for (let x = 122; x < 225; x += 13) (n ? electron : hole)(b, x, 5);
		b.text(es ? 'canal' : 'channel', w / 2, 26, 'middle', 'fis-nota', 13);
	}
	const text = es
		? `Un MOSFET de canal ${n ? 'n' : 'p'} cortado por la mitad: una base de tipo ${n ? 'p' : 'n'} con dos zonas de tipo ${n ? 'n' : 'p'}, la fuente y el drenador, y encima, separada por una capa de óxido, la puerta. ${d.flotante ? `Dentro del óxido hay una puerta flotante${d.cargaFlotante ? ', con electrones atrapados' : ', sin carga'}. ` : ''}${d.formado ? 'Bajo el óxido se ha formado el canal, que une las dos zonas.' : 'No hay canal: las dos zonas están separadas.'}`
		: `An ${n ? 'n' : 'p'}-channel MOSFET cut in half: a ${n ? 'p' : 'n'}-type body with two ${n ? 'n' : 'p'}-type regions, the source and the drain, and above them, separated by an oxide layer, the gate. ${d.flotante ? `Inside the oxide there is a floating gate${d.cargaFlotante ? ', with trapped electrons' : ', with no charge'}. ` : ''}${d.formado ? 'Under the oxide the channel has formed, joining the two regions.' : 'There is no channel: the two regions are separate.'}`;
	return b.svg(d.descripcion ? b.say(d.descripcion) : text);
}
