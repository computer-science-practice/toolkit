// @ts-check
// Una pantalla dibujada (`tipo: pantalla`) o varias juntas (`tipo: pantallas`). Ver `schema.js`. Cada elemento se dibuja en su sitio
// (0, 0) y después se coloca: así las filas y las tarjetas se componen sin saber qué llevan dentro.
import { wrap } from '../../figures/uml/canvas.js';
import { escape, pick, textWidth } from '../../figures/uml/text.js';
import { contrast, formatRatio } from '../contrast.js';
import { ICONS } from './icons.js';

const C = { ink: '#1f1f1f', soft: '#595959', line: '#8a8a8a', pale: '#d9d9d9', bg: '#ffffff', main: '#1f5fbf', danger: '#b3261e', ok: '#1e6b34', warn: '#7a5200', bar: '#eef2f8' };
/** El boceto, sin colores. */
const SKETCH = { ...C, ink: '#333333', soft: '#555555', line: '#555555', pale: '#cccccc', main: '#333333', danger: '#333333', ok: '#333333', warn: '#333333', bar: '#ffffff' };
const GAP = 12;

const WORDS = {
	es: {
		movil: 'Pantalla de móvil', ordenador: 'Pantalla de ordenador', boceto: 'Boceto a mano', fallos: 'Pantalla con fallos a propósito', back: 'flecha para volver',
		titulo: 'título', texto: 'texto', enlace: 'enlace', boton: 'botón', campo: 'campo', desplegable: 'lista desplegable', casilla: 'casilla', opcion: 'botón de opción', interruptor: 'interruptor', icono: 'icono', lista: 'lista', tabla: 'tabla', imagen: 'imagen', mensaje: 'mensaje', pestanas: 'pestañas', migas: 'ruta', menu: 'menú', pasos: 'pasos', progreso: 'progreso', tarjeta: 'recuadro', dialogo: 'ventana de diálogo', linea: 'línea', espacio: 'hueco', fila: 'en la misma fila',
		secundario: 'secundario', peligro: 'rojo', apagado: 'apagado', plain: 'sin recuadro', error: 'de error', exito: 'de que ha ido bien', aviso: 'de aviso', checked: 'marcada', unchecked: 'sin marcar', on: 'encendido', off: 'apagado', noLabel: 'sin etiqueta', value: 'escrito', hint: 'ejemplo en gris', help: 'debajo', wrong: 'error debajo', focus: 'con el foco', chosen: 'elegida', ratio: 'contraste', withIcon: 'con el icono de',
	},
	en: {
		movil: 'Phone screen', ordenador: 'Computer screen', boceto: 'Hand-drawn sketch', fallos: 'Screen with faults on purpose', back: 'back arrow',
		titulo: 'heading', texto: 'text', enlace: 'link', boton: 'button', campo: 'field', desplegable: 'drop-down list', casilla: 'checkbox', opcion: 'radio button', interruptor: 'switch', icono: 'icon', lista: 'list', tabla: 'table', imagen: 'image', mensaje: 'message', pestanas: 'tabs', migas: 'breadcrumb', menu: 'menu', pasos: 'steps', progreso: 'progress', tarjeta: 'box', dialogo: 'dialog window', linea: 'line', espacio: 'gap', fila: 'in the same row',
		secundario: 'secondary', peligro: 'red', apagado: 'disabled', plain: 'without a box', error: 'of error', exito: 'of success', aviso: 'of warning', checked: 'ticked', unchecked: 'not ticked', on: 'on', off: 'off', noLabel: 'no label', value: 'filled in with', hint: 'example in grey', help: 'below', wrong: 'error below', focus: 'with the focus', chosen: 'chosen', ratio: 'contrast', withIcon: 'with the icon of a',
	},
};

/** @typedef {{ id: string; x: number; y: number; w: number; h: number; name: string }} Box */
/** @typedef {{ w: number; h: number; svg: string; boxes: Box[]; text: string }} Drawn */
/** @typedef {{ lang: 'es' | 'en'; c: typeof C; phone: boolean; bg: string; ratio: boolean; size: boolean; sketch: boolean }} Context */

const n = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const rect = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ fill, stroke = 'none', rx = 6, width = 1) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const write = (/** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ size, /** @type {string} */ color, { bold = false, anchor = 'start', line = false } = {}) => `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${color}"${bold ? ' font-weight="600"' : ''}${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}${line ? ' text-decoration="underline"' : ''}>${escape(text)}</text>`;
const drawIcon = (/** @type {string} */ name, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ size, /** @type {string} */ color) => `<path d="${ICONS[name].d}" transform="translate(${n(x)} ${n(y)}) scale(${n((size / 24) * 1000) / 1000})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Ancho que pide un elemento en una fila; los que no tienen, se reparten lo que queda. @param {any} p @param {Context} cx */
function natural(p, cx) {
	if (p.ancho) return p.ancho;
	const text = pick(p.texto ?? '', cx.lang);
	const size = p.tam ?? 14;
	if (p.tipo === 'boton') return Math.max(44, (text ? textWidth(text, { size, bold: true }) + 28 : 20) + (p.icono ? 24 : 0));
	if (p.tipo === 'icono') return Math.max(p.tam ?? 24, text ? textWidth(text, { size: 12 }) : 0);
	if (p.tipo === 'enlace') return textWidth(text, { size });
	if (p.tipo === 'interruptor' && !text) return 44;
	return undefined;
}

/** Lo que se dice de un elemento. @param {any} p @param {Context} cx @param {{ w: number; h: number; fg?: string; bg?: string }} seen */
function describe(p, cx, { w, h, fg, bg }) {
	const t = /** @type {Record<string, string>} */ (WORDS[cx.lang]);
	const say = (/** @type {string} */ v) => `"${pick(v, cx.lang)}"`;
	const extra = [];
	let name = t[p.tipo];
	if (p.tipo === 'mensaje' && p.estilo && t[p.estilo] && p.estilo !== 'info') name += ` ${t[p.estilo]}`;
	if (p.texto) name += ` ${say(p.texto)}`;
	if (p.etiqueta) name += ` ${say(p.etiqueta)}`;
	if (['campo', 'desplegable'].includes(p.tipo) && !p.etiqueta) extra.push(t.noLabel);
	if (p.icono) extra.push(`${p.tipo === 'icono' ? '' : `${t.withIcon} `}${ICONS[p.icono][cx.lang]}`);
	if (p.tipo === 'boton' && p.estilo && p.estilo !== 'principal') extra.push(p.estilo === 'texto' ? t.plain : t[p.estilo]);
	if (p.valor) extra.push(`${t.value} ${say(p.valor)}`);
	if (p.ejemplo) extra.push(`${t.hint} ${say(p.ejemplo)}`);
	if (p.ayuda) extra.push(`${t.help} ${say(p.ayuda)}`);
	if (p.error) extra.push(`${t.wrong} ${say(p.error)}`);
	if (['casilla', 'opcion'].includes(p.tipo)) extra.push(p.marcada ? t.checked : t.unchecked);
	if (p.tipo === 'interruptor') extra.push(p.marcada ? t.on : t.off);
	if (p.tipo === 'progreso') extra.push(`${p.activa} %`);
	if (p.items) extra.push(p.items.map((/** @type {string} */ item, /** @type {number} */ i) => `${say(item)}${i === p.activa ? ` (${t.chosen})` : ''}`).join(', '));
	if (p.cabeceras || p.filas) extra.push([p.cabeceras ?? [], ...(p.filas ?? [])].filter((row) => row.length).map((row) => row.map((/** @type {string} */ v) => pick(v, cx.lang)).join(' · ')).join(' / '));
	if (p.foco) extra.push(t.focus);
	if (cx.ratio && fg && bg) extra.push(`${t.ratio} ${formatRatio(contrast(fg, bg), cx.lang)}`);
	if (cx.size && ['boton', 'icono', 'enlace', 'casilla', 'opcion', 'interruptor', 'campo', 'desplegable'].includes(p.tipo)) extra.push(`${Math.round(w)} × ${Math.round(h)} px`);
	if (p.dato) extra.push(pick(p.dato, cx.lang));
	return `${name}${extra.length ? ` (${extra.join('; ')})` : ''}`;
}

const upper = (/** @type {string} */ text) => text[0].toUpperCase() + text.slice(1);

/** Varias partes, una debajo de otra. @param {any[]} parts @param {number} w @param {Context} cx @returns {Drawn} */
function stack(parts, w, cx, gap = GAP) {
	let y = 0;
	/** @type {string[]} */
	const svg = [];
	/** @type {Box[]} */
	const boxes = [];
	/** @type {string[]} */
	const texts = [];
	for (const p of parts) {
		const d = draw(p, w, cx);
		if (y) y += gap;
		svg.push(`<g transform="translate(0 ${n(y)})">${d.svg}</g>`);
		boxes.push(...d.boxes.map((b) => ({ ...b, y: b.y + y })));
		if (d.text) texts.push(d.text);
		y += d.h;
	}
	return { w, h: y, svg: svg.join(''), boxes, text: texts.join('; ') };
}

/** @param {any} p @param {number} w @param {Context} cx @returns {Drawn} */
function row(p, w, cx) {
	const gap = 8;
	const wanted = p.partes.map((/** @type {any} */ child) => natural(child, cx));
	const free = w - gap * (p.partes.length - 1) - wanted.reduce((/** @type {number} */ sum, /** @type {number | undefined} */ v) => sum + (v ?? 0), 0);
	const flexible = wanted.filter((/** @type {any} */ v) => v === undefined).length;
	if (free < -0.5 || (flexible && free / flexible < 30)) throw new Error(`Pantalla: no caben en la fila ${p.partes.map((/** @type {any} */ c) => c.texto ?? c.etiqueta ?? c.tipo).join(', ')} (faltan ${Math.ceil(flexible ? 30 * flexible - free : -free)} px).`);
	const drawn = p.partes.map((/** @type {any} */ child, /** @type {number} */ i) => draw(child, wanted[i] ?? free / flexible, cx));
	const h = Math.max(...drawn.map((/** @type {Drawn} */ d) => d.h));
	const loose = flexible ? 0 : free;
	let x = p.alinea === 'centro' ? loose / 2 : p.alinea === 'derecha' ? loose : 0;
	const between = p.alinea === 'extremos' && drawn.length > 1 ? gap + loose / (drawn.length - 1) : gap;
	/** @type {string[]} */
	const svg = [];
	/** @type {Box[]} */
	const boxes = [];
	drawn.forEach((/** @type {Drawn} */ d) => {
		const y = (h - d.h) / 2;
		svg.push(`<g transform="translate(${n(x)} ${n(y)})">${d.svg}</g>`);
		boxes.push(...d.boxes.map((b) => ({ ...b, x: b.x + x, y: b.y + y })));
		x += d.w + between;
	});
	return { w, h, svg: svg.join(''), boxes, text: `${WORDS[cx.lang].fila}: ${drawn.map((/** @type {Drawn} */ d) => d.text).filter(Boolean).join(', ')}` };
}

/** @param {any} p @param {number} w @param {Context} cx @returns {Drawn} */
function draw(p, w, cx) {
	const { c, lang } = cx;
	const say = (/** @type {string | undefined} */ v) => (v ? pick(v, lang) : '');
	const text = say(p.texto);
	/** Cierra un elemento: su caja, si tiene `id`, y su descripción. @param {string} svg @param {number} h @param {{ width?: number; fg?: string; bg?: string; inner?: Drawn }} [o] @returns {Drawn} */
	const done = (svg, h, { width = w, fg, bg, inner } = {}) => {
		const name = describe(p, cx, { w: width, h, fg, bg });
		const ring = p.foco ? rect(-4, -4, width + 8, h + 8, 'none', c.ink, 8, 2.5) : '';
		const boxes = [...(p.id ? [{ id: p.id, x: 0, y: 0, w: width, h, name: upper(name) }] : []), ...(inner?.boxes ?? [])];
		return { w: p.ancho ? Math.max(width, p.ancho) : w, h, svg: svg + ring, boxes, text: inner?.text ? `${name}: ${inner.text}` : name };
	};
	/** Un texto en varias líneas. @param {string} value @param {number} size @param {string} fg @param {{ bold?: boolean; line?: boolean; x?: number; top?: number; max?: number; align?: string }} [o] */
	const lines = (value, size, fg, { bold = false, line = false, x = 0, top = 0, max = w, align = p.alinea } = {}) => {
		const rows = wrap(value, max / (bold ? 1.07 : 1), size);
		const lead = Math.round(size * 1.35);
		const [at, anchor] = align === 'centro' ? [x + max / 2, 'middle'] : align === 'derecha' ? [x + max, 'end'] : [x, 'start'];
		return { h: rows.length * lead, w: Math.max(...rows.map((r) => textWidth(r, { size, bold }))), svg: rows.map((r, i) => write(r, at, top + size * 0.98 + i * lead, size, fg, { bold, anchor, line })).join('') };
	};

	switch (p.tipo) {
		case 'titulo':
		case 'texto':
		case 'enlace': {
			const size = p.tam ?? (p.tipo === 'titulo' ? 19 : 14);
			const fg = p.color ?? (p.tipo === 'enlace' ? c.main : c.ink);
			const pad = p.fondo ? 8 : 0;
			const l = lines(text, size, fg, { bold: p.negrita ?? p.tipo === 'titulo', line: p.tipo === 'enlace', x: pad, top: pad, max: w - 2 * pad });
			const width = p.tipo === 'enlace' ? Math.min(w, l.w) : w;
			return done((p.fondo ? rect(0, 0, w, l.h + 2 * pad, p.fondo, 'none', 4) : '') + l.svg, l.h + 2 * pad, { width, fg, bg: p.fondo ?? cx.bg });
		}
		case 'boton': {
			const style = p.estilo ?? 'principal';
			const full = { principal: c.main, peligro: c.danger }[/** @type {string} */ (style)];
			const bg = p.fondo ?? (style === 'apagado' ? '#e6e6e6' : full ?? cx.bg);
			const fg = p.color ?? (style === 'apagado' ? '#9a9a9a' : full ? '#ffffff' : c.main);
			const size = p.tam ?? 14;
			const width = Math.min(p.ancho ?? natural(p, cx) ?? w, w);
			const h = p.alto ?? 40;
			const wide = text ? textWidth(text, { size, bold: true }) : 0;
			const all = wide + (p.icono ? (text ? 24 : 18) : 0);
			if (all > width + 1) throw new Error(`Pantalla: el botón "${text}" no cabe en ${Math.round(width)} px.`);
			const x = (width - all) / 2;
			const box = cx.sketch ? rect(0, 0, width, h, '#ffffff', c.line, 6, style === 'principal' ? 2.5 : 1.3) : rect(0, 0, width, h, style === 'texto' && !p.fondo ? 'none' : bg, style === 'secundario' ? fg : 'none', 6, 1.3);
			const ink = cx.sketch ? c.ink : fg;
			const shift = p.alinea === 'centro' ? (w - width) / 2 : p.alinea === 'derecha' ? w - width : 0;
			const d = done(box + (p.icono ? drawIcon(p.icono, x, h / 2 - 9, 18, ink) : '') + (text ? write(text, p.icono ? x + 24 : width / 2, h / 2 + size * 0.36, size, ink, { bold: true, anchor: p.icono ? 'start' : 'middle' }) : ''), h, { width, fg: ink, bg: cx.sketch ? '#ffffff' : bg });
			return shift ? { ...d, svg: `<g transform="translate(${n(shift)} 0)">${d.svg}</g>`, boxes: d.boxes.map((b) => ({ ...b, x: b.x + shift })) } : d;
		}
		case 'campo':
		case 'desplegable': {
			let y = 0;
			let svg = '';
			if (p.etiqueta) {
				const l = lines(say(p.etiqueta), 13, p.color ?? c.ink, { bold: true, align: 'izquierda' });
				svg += l.svg;
				y = l.h + 3;
			}
			const h = p.alto ?? 38;
			svg += rect(0, y, w, h, '#ffffff', p.error ? c.danger : c.line, 5, p.error ? 2 : 1.2);
			const room = w - 20 - (p.tipo === 'desplegable' || p.icono ? 24 : 0);
			const inside = say(p.valor ?? p.ejemplo);
			if (inside) {
				if (textWidth(inside, { size: 14 }) > room + 2) throw new Error(`Pantalla: "${inside}" no cabe en el campo.`);
				svg += write(inside, 10, y + h / 2 + 5, 14, p.valor ? c.ink : '#767676');
			}
			if (p.tipo === 'desplegable') svg += `<path d="M${n(w - 22)} ${n(y + h / 2 - 3)}l6 6 6-6" fill="none" stroke="${c.ink}" stroke-width="1.8"/>`;
			else if (p.icono) svg += drawIcon(p.icono, w - 28, y + h / 2 - 9, 18, c.soft);
			y += h;
			for (const [value, fg] of [[p.ayuda, c.soft], [p.error, c.danger]]) {
				if (!value) continue;
				const l = lines(say(value), 12, /** @type {string} */ (fg), { top: y + 3, align: 'izquierda' });
				svg += l.svg;
				y += l.h + 3;
			}
			return done(svg, y, { fg: p.color ?? (p.etiqueta ? c.ink : undefined), bg: cx.bg });
		}
		case 'casilla':
		case 'opcion': {
			const size = p.tam ?? 14;
			const fg = p.color ?? c.ink;
			const one = lines(text, size, fg, { x: 26, max: w - 26, align: 'izquierda' });
			// Una fila mide al menos 24 px, el mínimo para pulsarla.
			const top = Math.max(0, (24 - one.h) / 2);
			const l = lines(text, size, fg, { x: 26, top, max: w - 26, align: 'izquierda' });
			const h = Math.max(l.h, 24);
			const mark = p.marcada ? c.main : '#ffffff';
			const sign = p.tipo === 'casilla' ? rect(0.5, 0.5, 17, 17, mark, p.marcada ? c.main : c.line, 3, 1.4) + (p.marcada ? '<path d="M4.500 9.500l3 3 6-7" fill="none" stroke="#ffffff" stroke-width="2"/>' : '') : `<circle cx="9" cy="9" r="8" fill="#ffffff" stroke="${p.marcada ? c.main : c.line}" stroke-width="1.500"/>${p.marcada ? `<circle cx="9" cy="9" r="4.500" fill="${c.main}"/>` : ''}`;
			return done(`<g transform="translate(0 3)">${sign}</g>${l.svg}`, h, { fg, bg: cx.bg });
		}
		case 'interruptor': {
			const l = text ? lines(text, p.tam ?? 14, p.color ?? c.ink, { max: w - 54, align: 'izquierda' }) : { h: 0, svg: '' };
			const h = Math.max(24, l.h);
			const x = w - 44;
			return done(`<g transform="translate(0 ${n((h - l.h) / 2)})">${l.svg}</g>` + rect(x, h / 2 - 12, 44, 24, p.marcada ? c.main : '#767676', 'none', 12) + `<circle cx="${n(p.marcada ? x + 32 : x + 12)}" cy="${n(h / 2)}" r="9" fill="#ffffff"/>`, h, { fg: text ? (p.color ?? c.ink) : undefined, bg: cx.bg });
		}
		case 'icono': {
			const size = p.tam ?? 24;
			const fg = p.color ?? c.ink;
			if (!p.icono) throw new Error('Pantalla: un `icono` necesita `icono`.');
			const width = Math.max(size, text ? textWidth(text, { size: 12 }) : 0);
			const x = p.alinea === 'centro' ? (w - width) / 2 : 0;
			const svg = drawIcon(p.icono, x + (width - size) / 2, 0, size, fg) + (text ? write(text, x + width / 2, size + 14, 12, fg, { anchor: 'middle' }) : '');
			const d = done(svg, size + (text ? 18 : 0), { width, fg, bg: cx.bg });
			return x ? { ...d, boxes: d.boxes.map((b) => ({ ...b, x: b.x + x })) } : d;
		}
		case 'lista': {
			let y = 0;
			let svg = '';
			(p.items ?? []).forEach((/** @type {string} */ item, /** @type {number} */ i) => {
				const size = p.tam ?? 14;
				const rows = wrap(say(item), w - 36, size);
				const h = Math.max(p.alto ?? 38, rows.length * 19 + 14);
				if (i === p.activa) svg += rect(0, y, w, h, cx.sketch ? '#eeeeee' : '#dce8fb', 'none', 0);
				svg += rows.map((r, k) => write(r, 10, y + h / 2 + 5 + (k - (rows.length - 1) / 2) * 19, size, p.color ?? c.ink)).join('');
				svg += `<path d="M${n(w - 17)} ${n(y + h / 2 - 5)}l5 5-5 5" fill="none" stroke="${c.line}" stroke-width="1.600"/>`;
				y += h;
				if (i < (p.items?.length ?? 0) - 1) svg += `<path d="M0 ${n(y)}H${n(w)}" stroke="${c.pale}"/>`;
			});
			return done(rect(0, 0, w, y, 'none', c.pale, 6) + svg, y, { fg: p.color ?? c.ink, bg: cx.bg });
		}
		case 'tabla': {
			const rows = [...(p.cabeceras ? [p.cabeceras] : []), ...(p.filas ?? [])].map((r) => r.map(say));
			const size = p.tam ?? 13;
			const columns = rows[0].length;
			const need = Array.from({ length: columns }, (_, k) => Math.max(...rows.map((r, i) => textWidth(r[k] ?? '', { size, bold: Boolean(p.cabeceras) && i === 0 }))) + 16);
			const total = need.reduce((a, b) => a + b, 0);
			if (total > w + 1) throw new Error(`Pantalla: la tabla mide ${total} y hay ${Math.round(w)} px.`);
			const spare = (w - total) / columns;
			const step = p.alto ?? 30;
			let svg = p.cabeceras ? rect(0, 0, w, step, cx.sketch ? '#eeeeee' : c.bar, 'none', 0) : '';
			rows.forEach((r, i) => {
				let x = 0;
				r.forEach((/** @type {string} */ v, /** @type {number} */ k) => {
					svg += write(v, x + 8, i * step + step / 2 + 4.5, size, p.color ?? c.ink, { bold: Boolean(p.cabeceras) && i === 0 });
					x += need[k] + spare;
				});
				if (i) svg += `<path d="M0 ${n(i * step)}H${n(w)}" stroke="${c.pale}"/>`;
			});
			return done(svg + rect(0, 0, w, rows.length * step, 'none', c.pale, 0), rows.length * step, { fg: p.color ?? c.ink, bg: cx.bg });
		}
		case 'imagen': {
			const h = p.alto ?? 90;
			const l = text ? lines(text, 12, c.soft, { align: 'centro', x: 8, max: w - 16 }) : { h: 0, svg: '' };
			const cross = `<path d="M0 0L${n(w)} ${h}M${n(w)} 0L0 ${h}" stroke="${c.pale}"/>`;
			const tag = text ? rect(w / 2 - Math.min(w - 8, 'w' in l ? /** @type {any} */ (l).w + 12 : 0) / 2, h / 2 - l.h / 2 - 2, Math.min(w - 8, 'w' in l ? /** @type {any} */ (l).w + 12 : 0), l.h + 4, '#ffffff', 'none', 2) : '';
			return done(rect(0, 0, w, h, '#f4f4f4', c.pale, 4) + cross + tag + `<g transform="translate(0 ${n(h / 2 - l.h / 2)})">${l.svg}</g>`, h);
		}
		case 'mensaje': {
			const fg = p.color ?? { error: c.danger, exito: c.ok, aviso: c.warn, info: c.main }[/** @type {'info'} */ (p.estilo ?? 'info')];
			const bg = p.fondo ?? (cx.sketch ? '#ffffff' : { error: '#fdecea', exito: '#e7f5ea', aviso: '#fff4dc', info: '#e9f0fb' }[/** @type {'info'} */ (p.estilo ?? 'info')]);
			const left = p.icono ? 38 : 12;
			const l = lines(text, p.tam ?? 13, fg, { x: left, top: 10, max: w - left - 10, align: 'izquierda' });
			const h = l.h + 20;
			return done(rect(0, 0, w, h, bg, fg, 5) + (p.icono ? drawIcon(p.icono, 11, h / 2 - 9, 18, fg) : '') + l.svg, h, { fg, bg });
		}
		case 'pestanas':
		case 'menu': {
			const items = (p.items ?? []).map(say);
			const each = w / items.length;
			const size = p.tam ?? 13;
			const h = p.alto ?? 36;
			let svg = p.tipo === 'menu' ? rect(0, 0, w, h, p.fondo ?? c.bar, cx.sketch ? c.line : 'none', 4) : `<path d="M0 ${h}H${n(w)}" stroke="${c.pale}"/>`;
			items.forEach((/** @type {string} */ item, /** @type {number} */ i) => {
				const on = i === p.activa;
				if (textWidth(item, { size, bold: on }) > each - 2) throw new Error(`Pantalla: "${item}" no cabe en su sitio (${Math.round(each)} px).`);
				svg += write(item, each * i + each / 2, h / 2 + 4.5, size, p.color ?? (on ? c.main : c.ink), { bold: on, anchor: 'middle' });
				if (on) svg += rect(each * i + 4, h - 3, each - 8, 3, c.main, 'none', 0);
			});
			return done(svg, h, { fg: p.color ?? c.ink, bg: p.tipo === 'menu' ? (p.fondo ?? c.bar) : cx.bg });
		}
		case 'migas': {
			const l = lines((p.items ?? []).map(say).join(' › '), p.tam ?? 12, p.color ?? c.soft);
			return done(l.svg, l.h, { fg: p.color ?? c.soft, bg: cx.bg });
		}
		case 'pasos': {
			const items = (p.items ?? []).map(say);
			const each = w / items.length;
			let svg = `<path d="M${n(each / 2)} 12H${n(w - each / 2)}" stroke="${c.line}" stroke-width="1.500"/>`;
			items.forEach((/** @type {string} */ item, /** @type {number} */ i) => {
				const x = each * i + each / 2;
				const on = i <= (p.activa ?? 0);
				if (textWidth(item, { size: 12 }) > each - 2) throw new Error(`Pantalla: el paso "${item}" no cabe (${Math.round(each)} px).`);
				svg += `<circle cx="${n(x)}" cy="12" r="11" fill="${on ? c.main : '#ffffff'}" stroke="${on ? c.main : c.line}" stroke-width="1.500"/>` + write(String(i + 1), x, 16.5, 12, on ? '#ffffff' : c.ink, { anchor: 'middle', bold: true }) + write(item, x, 38, 12, c.ink, { anchor: 'middle', bold: i === p.activa });
			});
			return done(svg, 42);
		}
		case 'progreso': {
			const l = text ? lines(text, 13, c.ink) : { h: 0, svg: '' };
			const y = l.h + (text ? 5 : 0);
			return done(l.svg + rect(0, y, w, 10, c.pale, 'none', 5) + (p.activa ? rect(0, y, Math.max(10, (w * p.activa) / 100), 10, c.main, 'none', 5) : ''), y + 10);
		}
		case 'linea':
			return { ...done(`<path d="M0 0.500H${n(w)}" stroke="${c.pale}"/>`, 1), text: '' };
		case 'espacio':
			return { ...done('', p.alto ?? 16), text: '' };
		case 'fila': {
			const d = row(p, w, cx);
			return p.id ? { ...d, boxes: [{ id: p.id, x: 0, y: 0, w, h: d.h, name: upper(d.text) }, ...d.boxes] } : d;
		}
		case 'tarjeta':
		case 'dialogo': {
			const pad = p.tipo === 'dialogo' ? 16 : 12;
			const bg = p.fondo ?? '#ffffff';
			const inner = stack(p.partes ?? [], w - 2 * pad, { ...cx, bg }, 10);
			const h = inner.h + 2 * pad;
			const moved = { ...inner, boxes: inner.boxes.map((b) => ({ ...b, x: b.x + pad, y: b.y + pad })) };
			const shade = p.tipo === 'dialogo' ? rect(3, 4, w, h, '#00000033', 'none', 8) : '';
			return done(`${shade}${rect(0, 0, w, h, bg, p.tipo === 'dialogo' ? c.ink : c.pale, 8, p.tipo === 'dialogo' ? 1.5 : 1.2)}<g transform="translate(${pad} ${pad})">${inner.svg}</g>`, h, { inner: moved });
		}
		default:
			throw new Error(`Pantalla: no hay "${p.tipo}".`);
	}
}

/** Una pantalla con su marco, sin el `<svg>`. @param {any} d @param {'es' | 'en'} lang @returns {Drawn} */
function frame(d, lang) {
	const phone = (d.aparato ?? 'movil') === 'movil';
	const c = d.boceto ? SKETCH : C;
	const bg = d.fondo ?? c.bg;
	const t = WORDS[lang];
	const w = phone ? 300 : 540;
	const pad = phone ? 16 : 20;
	const top = phone ? 12 : 24;
	const bar = d.nombre || d.atras ? 42 : 0;
	const body = stack(d.partes, w - 2 * pad, { lang, c, phone, bg, ratio: Boolean(d.contraste), size: Boolean(d.medidas), sketch: Boolean(d.boceto) });
	const note = d.fallos ? 20 : 0;
	const y0 = top + bar + 14;
	const h = y0 + body.h + 16 + (phone ? 10 : 0);
	const name = d.nombre ? pick(d.nombre, lang) : '';
	const corner = phone ? 20 : 8;
	let svg = rect(1, 1, w - 2, h - 2, bg, 'none', corner);
	if (!phone) svg += `<path d="M2 ${top}H${w - 2}" stroke="${c.pale}"/>${[14, 28, 42].map((x) => `<circle cx="${x}" cy="13" r="4" fill="${c.pale}" stroke="${c.line}" stroke-width="0.800"/>`).join('')}`;
	if (bar) {
		if (!d.boceto) svg += phone ? `<path d="M1 ${top + bar}V${corner + 1}A${corner} ${corner} 0 0 1 ${corner + 1} 1H${w - corner - 1}A${corner} ${corner} 0 0 1 ${w - 1} ${corner + 1}V${top + bar}z" fill="${c.bar}"/>` : rect(2, top + 1, w - 4, bar, c.bar, 'none', 0);
		if (d.atras) svg += drawIcon('atras', pad, top + bar / 2 - 11, 20, c.ink);
		if (name) svg += write(name, pad + (d.atras ? 30 : 0), top + bar / 2 + 4, 16, c.ink, { bold: true });
		svg += `<path d="M2 ${top + bar}H${w - 2}" stroke="${c.pale}"/>`;
		if (name && textWidth(name, { size: 16, bold: true }) > w - 2 * pad - (d.atras ? 30 : 0)) throw new Error(`Pantalla: el nombre "${name}" no cabe en la barra.`);
	}
	svg += `<g transform="translate(${pad} ${y0})">${body.svg}</g>${rect(1.5, 1.5, w - 3, h - 3, 'none', '#6b6b6b', corner, phone ? 3 : 2)}`;
	if (note) svg += `<text class="hci-aviso" x="${w / 2}" y="${n(h + 15)}" font-size="12" text-anchor="middle">${escape(t.fallos)}</text>`;
	const head = `${d.boceto ? `${t.boceto}. ` : ''}${phone ? t.movil : t.ordenador}${name ? ` "${name}"` : ''}${d.atras ? ` (${t.back})` : ''}${d.fallos ? ` (${t.fallos.toLowerCase()})` : ''}`;
	return { w, h: h + note, svg, boxes: body.boxes.map((b) => ({ ...b, x: b.x + pad, y: b.y + y0 })), text: `${d.descripcion ? `${pick(d.descripcion, lang)} ` : ''}${head}: ${body.text}.` };
}

const open = (/** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ text) => `<svg class="hci-pantalla" role="img" aria-label="${escape(text)}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">`;

/** @param {any} d @param {'es' | 'en'} lang */
export function drawScreen(d, lang) {
	const f = frame(d, lang);
	const height = Math.ceil(f.h);
	return { svg: `${open(f.w, height, f.text)}${f.svg}</svg>`, text: f.text, width: f.w, height, boxes: f.boxes };
}

/** @param {any} d @param {'es' | 'en'} lang */
export function drawScreens(d, lang) {
	const frames = d.pantallas.map((/** @type {any} */ s) => ({ ...frame(s, lang), label: pick(s.rotulo, lang) }));
	// Dos de ordenador no caben de lado: una debajo de otra.
	const across = frames.every((/** @type {any} */ f) => f.w === 300);
	const text = frames.map((/** @type {any} */ f) => `${f.label}. ${f.text}`).join(' ');
	let [x, y, width, height] = [0, 0, 0, 0];
	let svg = '';
	for (const f of frames) {
		svg += `<g transform="translate(${x} ${y})"><text class="hci-rotulo" x="${f.w / 2}" y="17" font-size="15" font-weight="600" text-anchor="middle">${escape(f.label)}</text><g transform="translate(0 28)">${f.svg}</g></g>`;
		width = Math.max(width, x + f.w);
		height = Math.max(height, y + 28 + f.h);
		if (across) x += f.w + 28;
		else y += f.h + 28 + 24;
	}
	height = Math.ceil(height);
	return { svg: `${open(width, height, text)}${svg}</svg>`, text, width, height };
}
