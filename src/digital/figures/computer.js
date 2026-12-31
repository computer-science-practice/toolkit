// @ts-check
// Figuras del interior de un computador (ver `schema.js`): la pila, un cronograma de instrucciones por ciclos, el contenido de
// una caché, la traducción de una dirección virtual y el camino de datos de un procesador RISC-V reducido.
import { canvas, MARGIN } from '../../figures/uml/canvas.js';
import { escape, pick, textWidth } from '../../figures/uml/text.js';

/** @typedef {'es' | 'en'} Lang */
const sayer = (/** @type {Lang} */ lang) => (/** @type {string | undefined} */ t) => (t === undefined ? '' : pick(String(t), lang));
const wide = (/** @type {string} */ t, size = 13) => textWidth(t, { size });
/** @param {number} x @param {number} y @param {number} w @param {number} h @param {string} cls */
const box = (x, y, w, h, cls) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;

/** Una pila, o cualquier trozo de memoria en vertical: la dirección más alta, arriba. @param {any} d @param {Lang} lang */
export function drawStack(d, lang) {
	const say = sayer(lang);
	const c = canvas();
	const H = 30;
	const cells = d.celdas.map((/** @type {any} */ x) => ({ ...x, texto: say(x.texto), dir: say(x.dir), marca: say(x.marca), nota: say(x.nota) }));
	const left = MARGIN + Math.max(0, ...cells.map((/** @type {any} */ x) => (x.dir ? wide(x.dir, 12) + 10 : 0)));
	const w = Math.max(d.ancho ?? 150, ...cells.map((/** @type {any} */ x) => wide(x.texto) + 20));
	let y = MARGIN;
	if (d.titulo) {
		c.label(say(d.titulo), left + w / 2, y + 12, 'middle', 'dig-nombre', 14);
		y += 24;
	}
	if (d.arriba) {
		c.label(say(d.arriba), left + w / 2, y + 10, 'middle', 'dig-nota', 12);
		y += 18;
	}
	const marks = Math.max(0, ...cells.map((/** @type {any} */ x) => (x.marca ? wide(x.marca) + 34 : 0)));
	for (const x of cells) {
		const h = H * (x.alto ?? 1);
		c.over.push(box(left, y, w, h, `dig-celda dig-tono-${x.tono ?? 0}`));
		c.grow(left + w, y + h);
		c.label(x.texto, left + w / 2, y + h / 2 + 5, 'middle', 'dig-senal', 13);
		if (x.dir) c.label(x.dir, left - 8, y + h / 2 + 4, 'end', 'dig-nota', 12);
		if (x.marca) {
			c.line([[left + w + 28, y + h / 2], [left + w + 4, y + h / 2]]);
			c.arrow([left + w + 4, y + h / 2], [-1, 0]);
			c.label(x.marca, left + w + 33, y + h / 2 + 5, 'start', 'dig-nombre', 13);
		}
		if (x.nota) c.label(x.nota, left + w + 10 + marks, y + h / 2 + 4, 'start', 'dig-nota', 12);
		y += h;
	}
	if (d.abajo) c.label(say(d.abajo), left + w / 2, y + 15, 'middle', 'dig-nota', 12);
	const es = lang === 'es';
	const told = cells.map((/** @type {any} */ x) => [x.dir, x.texto || (es ? 'vacía' : 'empty'), x.marca && `(${x.marca})`, x.nota && `(${x.nota})`].filter(Boolean).join(' '));
	return c.svg(d.descripcion ? say(d.descripcion) : `${d.titulo ? `${say(d.titulo)}. ` : ''}${es ? 'De arriba abajo' : 'From top to bottom'}: ${told.join('; ')}.`);
}

/** Filas por ciclos: las etapas de cada instrucción, o qué proceso tiene el procesador. @param {any} d @param {Lang} lang */
export function drawCycles(d, lang) {
	const say = sayer(lang);
	const c = canvas();
	const rows = d.filas.map((/** @type {any} */ r) => ({ name: say(r.nombre), cells: Array.isArray(r.v) ? r.v.map(say) : say(r.v).trim().split(/\s+/) }));
	const n = Math.max(d.ciclos ?? 0, ...rows.map((/** @type {any} */ r) => r.cells.length));
	const W = Math.max(d.ancho ?? 40, ...rows.flatMap((/** @type {any} */ r) => r.cells.map((/** @type {string} */ t) => wide(t, 12) + 8)));
	const H = 28;
	const left = MARGIN + Math.max(...rows.map((/** @type {any} */ r) => wide(r.name))) + 12;
	const top = MARGIN + 20;
	const from = d.desde ?? 1;
	/** @type {string[] | undefined} */
	const heads = d.cabeceras && (Array.isArray(d.cabeceras) ? d.cabeceras : say(d.cabeceras).trim().split(/\s+/)).map(say);
	for (let i = 0; i < n; i++) c.label(heads ? (heads[i] ?? '') : String(i + from), left + (i + 0.5) * W, top - 7, 'middle', 'dig-nota', 12);
	/** @type {string[]} */
	const kinds = d.tonos ?? [];
	rows.forEach((/** @type {any} */ r, /** @type {number} */ i) => {
		const y = top + i * H;
		c.label(r.name, left - 10, y + H / 2 + 5, 'end', 'dig-senal', 13);
		for (let k = 0; k < n; k++) c.back(box(left + k * W, y, W, H, 'dig-rejilla'));
		r.cells.forEach((/** @type {string} */ t, /** @type {number} */ k) => {
			if (t === '.' || t === '') return;
			const at = kinds.indexOf(t);
			c.over.push(box(left + k * W + 1.5, y + 3, W - 3, H - 6, `dig-celda dig-tono-${t === '-' || t === '○' ? 'x' : at < 0 ? 1 : (at % 5) + 1}`));
			c.label(t === '-' ? '–' : t, left + (k + 0.5) * W, y + H / 2 + 4.5, 'middle', 'dig-pin', 12);
		});
	});
	c.grow(left + n * W, top + rows.length * H);
	for (const { de, a } of d.flechas ?? []) {
		const p = [left + de[1] * W + W - 4, top + de[0] * H + H - 4];
		const q = [left + a[1] * W + 6, top + a[0] * H + 4];
		c.over.push(`<path class="dig-adelanto" d="M${p[0]} ${p[1]}L${q[0]} ${q[1]}"/>`);
		c.over.push(`<circle class="dig-punta" cx="${q[0]}" cy="${q[1]}" r="3.5"/>`);
	}
	const es = lang === 'es';
	const told = rows.map((/** @type {any} */ r) => {
		const parts = r.cells.flatMap((/** @type {string} */ t, /** @type {number} */ k) => (t === '.' || t === '' ? [] : [`${k + from}${heads ? ` (${heads[k]})` : ''}: ${t}`]));
		return `${r.name}: ${parts.join(', ')}`;
	});
	const arrows = (d.flechas ?? []).map((/** @type {any} */ f) => (es ? `Flecha de ${rows[f.de[0]].name}, ciclo ${f.de[1] + from}, a ${rows[f.a[0]].name}, ciclo ${f.a[1] + from}` : `Arrow from ${rows[f.de[0]].name}, cycle ${f.de[1] + from}, to ${rows[f.a[0]].name}, cycle ${f.a[1] + from}`));
	return c.svg(d.descripcion ? say(d.descripcion) : `${heads ? (es ? 'Por columnas' : 'By columns') : es ? 'Por ciclos' : 'By cycles'}. ${[...told, ...arrows].join('. ')}.`);
}

/** Lo que hay en una caché: una fila por conjunto y un grupo de casillas por vía. @param {any} d @param {Lang} lang */
export function drawCache(d, lang) {
	const say = sayer(lang);
	const es = lang === 'es';
	const c = canvas();
	const H = 28;
	const heads = [es ? 'V' : 'V', es ? 'Etiqueta' : 'Tag', es ? 'Datos' : 'Data'];
	const ways = Math.max(...d.conjuntos.map((/** @type {any} */ s) => s.vias.length));
	const lines = d.conjuntos.flatMap((/** @type {any} */ s) => s.vias);
	const tagW = Math.max(wide(heads[1], 12), ...lines.map((/** @type {any} */ l) => wide(say(l.etiqueta ?? ''))) ) + 14;
	const dataW = Math.max(wide(heads[2], 12), ...lines.map((/** @type {any} */ l) => wide(say(l.datos ?? '')))) + 14;
	const widths = [26, tagW, dataW];
	const all = widths[0] + tagW + dataW;
	const setW = Math.max(wide(es ? 'Conjunto' : 'Set', 12), ...d.conjuntos.map((/** @type {any} */ s) => wide(say(s.nombre)))) + 12;
	const x0 = MARGIN + setW;
	const top = MARGIN + (ways > 1 ? 40 : 22);
	const X = (/** @type {number} */ way) => x0 + way * (all + 12);
	c.label(say(d.rotulo) || (ways > 1 || d.asociativa ? (es ? 'Conjunto' : 'Set') : es ? 'Línea' : 'Line'), x0 - 10, top - 8, 'end', 'dig-nota', 12);
	for (let v = 0; v < ways; v++) {
		if (ways > 1) c.label(`${es ? 'Vía' : 'Way'} ${v}`, X(v) + all / 2, top - 26, 'middle', 'dig-nombre', 13);
		let x = X(v);
		heads.forEach((h, i) => {
			c.label(h, x + widths[i] / 2, top - 8, 'middle', 'dig-nota', 12);
			x += widths[i];
		});
	}
	d.conjuntos.forEach((/** @type {any} */ s, /** @type {number} */ i) => {
		const y = top + i * H;
		c.label(say(s.nombre), x0 - 10, y + H / 2 + 5, 'end', 'dig-senal', 13);
		s.vias.forEach((/** @type {any} */ l, /** @type {number} */ v) => {
			let x = X(v);
			const full = l.v !== 0 && l.etiqueta !== undefined;
			[full ? '1' : '0', say(l.etiqueta), say(l.datos)].forEach((t, k) => {
				c.over.push(box(x, y, widths[k], H, `dig-celda dig-tono-${l.tono ?? 0}`));
				c.label(t, x + widths[k] / 2, y + H / 2 + 5, 'middle', 'dig-senal', 13);
				x += widths[k];
			});
			c.grow(x, y + H);
		});
	});
	const told = d.conjuntos.map((/** @type {any} */ s) => `${say(s.nombre)}: ${s.vias.map((/** @type {any} */ l) => (l.etiqueta === undefined || l.v === 0 ? (es ? 'vacía' : 'empty') : `${es ? 'etiqueta' : 'tag'} ${say(l.etiqueta)}${l.datos ? `, ${say(l.datos)}` : ''}`)).join(' / ')}`);
	return c.svg(d.descripcion ? say(d.descripcion) : `${es ? 'Contenido de la caché' : 'Cache contents'}. ${told.join('; ')}.`);
}

/** De una dirección virtual a la física, por la tabla de páginas. @param {any} d @param {Lang} lang */
export function drawTranslation(d, lang) {
	const say = sayer(lang);
	const es = lang === 'es';
	const c = canvas();
	const W = Math.max(90, ...[...d.virtual, ...d.fisica].map((/** @type {string} */ t) => wide(say(t)) + 24));
	const H = 32;
	const names = es ? ['Página virtual', 'Desplazamiento', 'Marco', 'Dirección virtual', 'Dirección física', 'Tabla de páginas'] : ['Virtual page', 'Offset', 'Frame', 'Virtual address', 'Physical address', 'Page table'];
	const cell = Math.max(W, wide(names[0], 12) + 14, wide(names[1], 12) + 14);
	const x0 = MARGIN;
	const pair = (/** @type {number} */ y, /** @type {string[]} */ values, /** @type {string[]} */ heads, /** @type {string} */ title, /** @type {number} */ x, below = false) => {
		c.label(title, x, below ? y + H + 36 : y - 24, 'start', 'dig-nombre', 14);
		values.forEach((v, i) => {
			c.label(heads[i], x + (i + 0.5) * cell, below ? y + H + 15 : y - 6, 'middle', 'dig-nota', 12);
			c.over.push(box(x + i * cell, y, cell, H, `dig-celda dig-tono-${i ? 2 : 1}`));
			c.label(say(v), x + (i + 0.5) * cell, y + H / 2 + 5, 'middle', 'dig-senal', 13);
		});
		c.grow(x + 2 * cell, y + H);
	};
	const heads = d.columnas?.map(say) ?? (es ? ['Página', 'Válida', 'Marco'] : ['Page', 'Valid', 'Frame']);
	const widths = heads.map((/** @type {string} */ h, /** @type {number} */ i) => Math.max(wide(h, 12), ...d.tabla.map((/** @type {string[]} */ r) => wide(say(r[i])))) + 16);
	const tableW = widths.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0);
	const tx = x0 + 34;
	const y1 = MARGIN + 42;
	const ty = y1 + H + 54;
	pair(y1, d.virtual, [names[0], names[1]], names[3], x0);
	c.label(names[5], tx, ty - 24, 'start', 'dig-nombre', 14);
	let x = tx;
	heads.forEach((/** @type {string} */ h, /** @type {number} */ i) => {
		c.label(h, x + widths[i] / 2, ty - 6, 'middle', 'dig-nota', 12);
		x += widths[i];
	});
	d.tabla.forEach((/** @type {string[]} */ r, /** @type {number} */ k) => {
		let at = tx;
		r.forEach((t, i) => {
			c.over.push(box(at, ty + k * 26, widths[i], 26, `dig-celda dig-tono-${k === d.fila ? 1 : 0}`));
			c.label(say(t), at + widths[i] / 2, ty + k * 26 + 18, 'middle', 'dig-senal', 13);
			at += widths[i];
		});
	});
	const rowY = ty + d.fila * 26 + 13;
	const y2 = ty + d.tabla.length * 26 + 46;
	const far = Math.max(tx + tableW + 16, x0 + 1.5 * cell);
	// La página elige la fila; el marco baja a la física; el desplazamiento pasa sin cambiar.
	c.line([[x0 + 14, y1 + H], [x0 + 14, rowY], [tx - 2, rowY]]);
	c.arrow([tx - 2, rowY], [1, 0]);
	const bottom = ty + d.tabla.length * 26;
	if (d.fisica.length) {
		const target = x0 + cell / 2;
		c.line([[tx + tableW, rowY], [tx + tableW + 8, rowY], [tx + tableW + 8, bottom + 12], [target, bottom + 12], [target, y2 - 2]]);
		c.arrow([target, y2 - 2], [0, 1]);
		c.line([[x0 + 1.5 * cell, y1 + H], [x0 + 1.5 * cell, y1 + H + 12], [far + 8, y1 + H + 12], [far + 8, bottom + 24], [x0 + 1.5 * cell, bottom + 24], [x0 + 1.5 * cell, y2 - 2]]);
		c.arrow([x0 + 1.5 * cell, y2 - 2], [0, 1]);
		pair(y2, d.fisica, [names[2], names[1]], names[4], x0, true);
	}
	const table = d.tabla.map((/** @type {string[]} */ r) => r.map(say).join(', ')).join('; ');
	return c.svg(d.descripcion ? say(d.descripcion) : es
		? `Dirección virtual: página ${say(d.virtual[0])}, desplazamiento ${say(d.virtual[1])}. Tabla de páginas (${heads.join(', ')}): ${table}. ${d.fisica.length ? `Dirección física: marco ${say(d.fisica[0])}, desplazamiento ${say(d.fisica[1])}.` : 'Sin dirección física: fallo de página.'}`
		: `Virtual address: page ${say(d.virtual[0])}, offset ${say(d.virtual[1])}. Page table (${heads.join(', ')}): ${table}. ${d.fisica.length ? `Physical address: frame ${say(d.fisica[0])}, offset ${say(d.fisica[1])}.` : 'No physical address: page fault.'}`);
}

/** Por dónde pasa cada instrucción en el camino de datos, y el valor de cada señal. */
const USES = /** @type {Record<string, { wires: string; signals: Record<string, string> }>} */ ({
	add: { wires: 'fetch next seq rs1 rs2 rd bmux alu result wb', signals: { RegWrite: '1', ALUSrc: '0', MemRead: '0', MemWrite: '0', MemToReg: '0', Branch: '0' } },
	addi: { wires: 'fetch next seq rs1 rd imm immmux alu result wb', signals: { RegWrite: '1', ALUSrc: '1', MemRead: '0', MemWrite: '0', MemToReg: '0', Branch: '0' } },
	lw: { wires: 'fetch next seq rs1 rd imm immmux alu address load wb', signals: { RegWrite: '1', ALUSrc: '1', MemRead: '1', MemWrite: '0', MemToReg: '1', Branch: '0' } },
	sw: { wires: 'fetch next seq rs1 rs2 imm immmux alu address store', signals: { RegWrite: '0', ALUSrc: '1', MemRead: '0', MemWrite: '1', MemToReg: 'X', Branch: '0' } },
	beq: { wires: 'fetch next seq rs1 rs2 imm bmux alu target zero', signals: { RegWrite: '0', ALUSrc: '0', MemRead: '0', MemWrite: '0', MemToReg: 'X', Branch: '1' } },
});

/** El camino de datos de un ciclo, con lo que usa una instrucción resaltado. @param {any} d @param {Lang} lang */
export function drawDatapath(d, lang) {
	const es = lang === 'es';
	const c = canvas();
	const uses = d.instruccion ? USES[d.instruccion] : null;
	const on = new Set(uses?.wires.split(' ') ?? []);
	/** @param {string} key @param {number[][]} points @param {boolean} [head] @param {number[]} [dot] */
	const wire = (key, points, head = true, dot) => {
		const cls = `dig-cable${uses ? (on.has(key) ? ' dig-activo' : ' dig-apagado') : ''}`;
		const line = `<polyline class="${cls}" points="${points.map((p) => p.join(',')).join(' ')}"/>`;
		const [a, b] = points.slice(-2);
		const [ux, uy] = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
		const tip = head ? `<polygon class="${cls.replace('dig-cable', 'dig-punta-cable')}" points="${b.join(',')} ${b[0] - ux * 7 - uy * 4},${b[1] - uy * 7 - ux * 4} ${b[0] - ux * 7 + uy * 4},${b[1] - uy * 7 + ux * 4}"/>` : '';
		const joint = dot ? `<circle class="${cls.replace('dig-cable', 'dig-punta-cable')}" cx="${dot[0]}" cy="${dot[1]}" r="2.8"/>` : '';
		on.has(key) ? c.over.push(line + tip + joint) : c.back(line + tip + joint);
	};
	const text = (/** @type {string} */ t, /** @type {number} */ x, /** @type {number} */ y, cls = 'dig-pin', anchor = 'middle') => c.over.push(`<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${escape(t)}</text>`);
	const part = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {string[]} */ lines, live = true) => {
		c.over.push(`<rect class="dig-bloque${uses && !live ? ' dig-apagado' : ''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`);
		lines.forEach((t, i) => text(t, x + w / 2, y + h / 2 + 5 + (i - (lines.length - 1) / 2) * 16, 'dig-senal'));
	};
	const mux = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ h, live = true, order = '01') => {
		c.over.push(`<path class="dig-bloque${uses && !live ? ' dig-apagado' : ''}" d="M${x} ${y}l22 10v${h - 20}l-22 10Z"/>`);
		text(order[0], x + 7, y + 17);
		text(order[1], x + 7, y + h - 9);
	};
	const alu = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ t, live = true) => {
		c.over.push(`<path class="dig-bloque${uses && !live ? ' dig-apagado' : ''}" d="M${x} ${y}L${x + w} ${y + h * 0.22}V${y + h * 0.78}L${x} ${y + h}V${y + h * 0.6}L${x + 9} ${y + h * 0.5}L${x} ${y + h * 0.4}Z"/>`);
		text(t, x + w / 2 + 4, y + h / 2 + 5, 'dig-senal');
	};

	// Cables. El PC, de abajo a la izquierda; lo que se escribe en los registros vuelve por debajo.
	wire('fetch', [[60, 220], [92, 220]]);
	wire('next', [[76, 220], [76, 78], [112, 78]], true, [76, 220]);
	wire('seq', [[156, 78], [500, 78], [500, 56], [526, 56]], !on.has('target'));
	wire('seq', [[548, 72], [566, 72], [566, 16], [12, 16], [12, 220], [24, 220]]);
	wire('target', [[76, 110], [424, 110]], true, [76, 110]);
	wire('target', [[480, 124], [508, 124], [508, 90], [526, 90]]);
	wire('rs1', [[178, 220], [200, 220], [200, 185], [240, 185]]);
	wire('rs2', [[200, 210], [240, 210]], true, [200, 210]);
	wire('rd', [[200, 220], [200, 236], [240, 236]], true, [200, 220]);
	wire('imm', [[200, 236], [200, 337], [250, 337]], true, [200, 236]);
	wire('rs1', [[338, 190], [428, 190]]);
	wire('bmux', [[338, 246], [378, 246]]);
	wire('immmux', [[328, 337], [358, 337], [358, 282], [378, 282]]);
	wire('target', [[358, 282], [358, 140], [424, 140]], true, [358, 282]);
	wire(on.has('bmux') ? 'bmux' : 'immmux', [[400, 264], [428, 264]]);
	wire('address', [[494, 228], [544, 228]]);
	wire('result', [[518, 228], [518, 314], [644, 314], [644, 272], [662, 272]], true, [518, 228]);
	wire('load', [[634, 238], [662, 238]]);
	wire('store', [[350, 246], [350, 362], [530, 362], [530, 276], [544, 276]], true, [350, 246]);
	wire('wb', [[684, 255], [700, 255], [700, 384], [222, 384], [222, 268], [240, 268]]);
	wire('zero', [[470, 188], [470, 150], [537, 150], [537, 104]]);

	part(24, 188, 36, 64, ['PC']);
	part(92, 176, 86, 92, es ? ['Memoria', 'de instruc-', 'ciones'] : ['Instruction', 'memory']);
	alu(112, 58, 44, 40, '+4');
	alu(428, 172, 66, 112, 'ALU');
	alu(424, 100, 56, 48, '+', on.has('target'));
	part(240, 166, 98, 122, []);
	text(es ? 'Registros' : 'Registers', 299, 255, 'dig-senal');
	text('rs1', 245, 189, 'dig-nota', 'start');
	text('rs2', 245, 214, 'dig-nota', 'start');
	text('rd', 245, 240, 'dig-nota', 'start');
	text(es ? 'dato' : 'data', 245, 272, 'dig-nota', 'start');
	part(250, 318, 78, 38, es ? ['Inmediato'] : ['Immediate'], on.has('imm'));
	mux(378, 230, 68, on.has('bmux') || on.has('immmux'));
	part(544, 200, 90, 96, es ? ['Memoria', 'de datos'] : ['Data', 'memory'], on.has('address') && (on.has('load') || on.has('store')));
	mux(662, 220, 70, on.has('wb'), '10');
	mux(526, 40, 64);

	const signal = (/** @type {string} */ name, /** @type {number} */ x, /** @type {number} */ y, anchor = 'middle') => {
		const value = uses && d.valores ? uses.signals[name] : undefined;
		text(value === undefined ? name : `${name} = ${value}`, x, y, `dig-control${value === '1' ? ' dig-control-1' : ''}`, anchor);
	};
	if (d.senales !== false) {
		signal('RegWrite', 289, 160);
		signal('ALUSrc', 364, 312, 'start');
		signal('MemRead', 589, 194);
		signal('MemWrite', 589, 310);
		signal('MemToReg', 718, 213, 'end');
		signal('Branch', 552, 128, 'start');
		text(es ? 'cero' : 'zero', 474, 168, 'dig-nota', 'start');
	}
	if (d.segmentado) {
		for (const [x, t] of /** @type {[number, string][]} */ ([[211, 'IF/ID'], [366, 'ID/EX'], [506, 'EX/MEM'], [652, 'MEM/WB']])) {
			c.back(`<path class="dig-corte" d="M${x} 30V398"/>`);
			text(t, x, 412, 'dig-nota');
		}
	}
	c.grow(720, d.segmentado ? 412 : 390);
	const parts = es
		? 'Camino de datos: el PC da la dirección a la memoria de instrucciones y a un sumador que le añade 4. La instrucción elige los registros que se leen y el que se escribe, y da el inmediato. Un multiplexor (ALUSrc) elige entre el segundo registro y el inmediato para la ALU. El resultado es la dirección de la memoria de datos o el valor que vuelve a los registros, según otro multiplexor (MemToReg). Otro sumador calcula el destino de un salto, y un multiplexor elige el PC siguiente.'
		: 'Datapath: the PC gives the address to the instruction memory and to an adder that adds 4. The instruction selects the registers that are read and the one that is written, and gives the immediate. A multiplexer (ALUSrc) chooses between the second register and the immediate for the ALU. The result is the address of the data memory or the value that goes back to the registers, depending on another multiplexer (MemToReg). Another adder computes the target of a branch, and a multiplexer chooses the next PC.';
	const values = uses && d.valores ? ` ${Object.entries(uses.signals).map(([k, v]) => `${k} = ${v}`).join(', ')}.` : '';
	return c.svg(d.descripcion ? pick(d.descripcion, lang) : `${parts}${uses ? ` ${es ? 'Resaltado, lo que usa' : 'Highlighted, what is used by'} ${d.instruccion}.${values}` : ''}${d.segmentado ? ` ${es ? 'Cuatro registros separan las cinco etapas' : 'Four registers separate the five stages'}: IF/ID, ID/EX, EX/MEM, MEM/WB.` : ''}`);
}
