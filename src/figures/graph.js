// @ts-check
// Gráfica de funciones en unos ejes, dibujada como SVG al compilar: el navegador no ejecuta nada.
// La usan el componente `Grafica.astro` (teoría) y las figuras de los ejercicios (`index.js`).
//
// - `descripcion`: lo que muestra la gráfica, para quien no la ve (obligatoria).
// - `x`, `y`: intervalos que se ven. `paso`: separación de la cuadrícula ([pasoX, pasoY], 1 por
//   defecto); `marcas`: cada cuántas líneas de la cuadrícula se escribe el número (1 por defecto).
// - `curvas`: funciones `f`, cada una con `desde`/`hasta` para dibujar solo un trozo,
//   `discontinua` y `etiqueta` (con fórmulas entre dólares) para la leyenda. `f` es una función
//   de JavaScript o una expresión en la notación de la calculadora (`x^2 - 4`, `sen(x)`, en radianes).
// - `puntos`: `{ x, y, abierto?, etiqueta? }`; `abierto` dibuja un círculo vacío.
// - `verticales`, `horizontales`: rectas discontinuas (asíntotas, valores destacados).
// - `segmentos`: `{ desde: [x, y], hasta: [x, y], color?, etiqueta? }`, segmentos rectos.
// - `radianes`: el eje X se numera en múltiplos de π/2 (con `paso` en radianes, p. ej. Math.PI / 2).
// - `areas`: `{ f, g?, desde, hasta }` sombrea entre `f` y `g` (o el eje X) en ese intervalo.
// - `pie`: texto bajo la gráfica, con fórmulas entre dólares.
// - `ancho`: ancho del dibujo en unidades del SVG (480 por defecto); `compacta`: sin margen
//   alrededor (para las opciones de un test).
import { evaluateTree, parse } from '../calculator/engine.js';
import { renderMathText } from '../math/index.js';

/** @typedef {((x: number) => number) | string} Funcion */

/** Función de JavaScript a partir de una expresión de la calculadora (en radianes). */
export function funcion(/** @type {Funcion} */ f) {
	if (typeof f === 'function') return f;
	const node = parse(f, { variables: ['x'], memory: false, autoClose: false });
	return (/** @type {number} */ x) => {
		try {
			return evaluateTree(node, { angle: 'rad' }, { x });
		} catch {
			return NaN;
		}
	};
}

const escape = (/** @type {string} */ text) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let contador = 0;

/**
 * HTML de la gráfica (`<figure>` con el SVG y, si hay, la leyenda y el pie).
 * @param {any} props
 * @param {'es' | 'en'} lang
 */
export function dibujarGrafica(props, lang) {
	const {
		descripcion, x: [x0, x1], y: [y0, y1], paso = [1, 1], marcas = [1, 1],
		curvas = [], puntos = [], verticales = [], horizontales = [], areas = [], segmentos = [],
		radianes = false, pie, ancho = 480, compacta = false,
	} = props;
	if (!descripcion) throw new Error('La gráfica necesita una descripción.');
	const where = `la gráfica "${descripcion}"`;

	// Escala: la misma unidad en los dos ejes salvo que la gráfica quede demasiado alta o baja.
	const margen = 28;
	const unidad = (ancho - 2 * margen) / (x1 - x0);
	const alturaNatural = (y1 - y0) * unidad;
	const alto = Math.min(Math.max(alturaNatural, compacta ? 240 : 180), 520) + 2 * margen;
	const ux = unidad;
	const uy = (alto - 2 * margen) / (y1 - y0);
	const px = (/** @type {number} */ x) => margen + (x - x0) * ux;
	const py = (/** @type {number} */ y) => alto - margen - (y - y0) * uy;
	const r = (/** @type {number} */ n) => Math.round(n * 100) / 100;

	const numero = (/** @type {number} */ n) => {
		const texto = String(r(n)).replace('-', '−');
		return lang === 'es' ? texto.replace('.', ',') : texto;
	};
	// En radianes, las marcas son múltiplos de π/2: π/2, π, 3π/2, 2π…
	const numeroPi = (/** @type {number} */ v) => {
		const k = Math.round(v / (Math.PI / 2));
		const signo = k < 0 ? '−' : '';
		const n = Math.abs(k);
		if (n % 2 === 0) return `${signo}${n === 2 ? '' : n / 2}π`;
		return `${signo}${n === 1 ? '' : n}π/2`;
	};
	const etiquetaX = (/** @type {number} */ v) => (radianes ? numeroPi(v) : numero(v));
	const valores = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ p) => {
		const lista = [];
		for (let v = Math.ceil(a / p - 1e-9) * p; v <= b + 1e-9; v += p) lista.push(r(v));
		return lista;
	};
	const cuadriculaX = valores(x0, x1, paso[0]);
	const cuadriculaY = valores(y0, y1, paso[1]);
	const ejeX = y0 <= 0 && 0 <= y1 ? 0 : y0;
	const ejeY = x0 <= 0 && 0 <= x1 ? 0 : x0;
	const conMarca = (/** @type {number} */ v, /** @type {number} */ p, /** @type {number} */ m) =>
		Math.abs(v) > 1e-9 && Math.round(v / p) % m === 0;

	// Trazo de una función: se corta donde no existe o donde salta (asíntotas).
	const muestras = 800;
	const limite = (y1 - y0) * 4;
	const trazo = (/** @type {(x: number) => number} */ f, /** @type {number} */ desde, /** @type {number} */ hasta) => {
		const partes = [];
		/** @type {string[]} */
		let actual = [];
		/** @type {number | undefined} */
		let anterior;
		for (let i = 0; i <= muestras; i++) {
			const x = desde + ((hasta - desde) * i) / muestras;
			const y = f(x);
			const valido = Number.isFinite(y);
			const salto = valido && anterior !== undefined && Math.abs(y - anterior) > (y1 - y0) * 1.5;
			if (!valido || salto) {
				if (actual.length > 1) partes.push(actual.join(' '));
				actual = [];
			}
			if (valido) {
				const yc = Math.max(y0 - limite, Math.min(y1 + limite, y));
				actual.push(`${actual.length ? 'L' : 'M'}${r(px(x))},${r(py(yc))}`);
			}
			anterior = valido ? y : undefined;
		}
		if (actual.length > 1) partes.push(actual.join(' '));
		return partes.join(' ');
	};

	const area = (/** @type {any} */ { f, g, desde, hasta }) => {
		const [fa, ga] = [funcion(f), g ? funcion(g) : () => 0];
		const arriba = [];
		const abajo = [];
		for (let i = 0; i <= 200; i++) {
			const x = desde + ((hasta - desde) * i) / 200;
			arriba.push(`${r(px(x))},${r(py(fa(x)))}`);
			abajo.unshift(`${r(px(x))},${r(py(ga(x)))}`);
		}
		return `M${arriba.join(' L')} L${abajo.join(' L')} Z`;
	};

	const id = `grafica-${++contador}`;
	const leyenda = curvas
		.map((/** @type {any} */ curva, /** @type {number} */ i) => ({ ...curva, color: curva.color ?? i }))
		.filter((/** @type {any} */ curva) => curva.etiqueta);
	const linea = (/** @type {Record<string, number | string>} */ a) =>
		`<line ${Object.entries(a).map(([k, v]) => `${k}="${typeof v === 'number' ? r(v) : v}"`).join(' ')} />`;
	const texto = (/** @type {string} */ attrs, /** @type {string} */ t) => `<text ${attrs}>${escape(t)}</text>`;
	const abajo = r(alto - margen);
	const derecha = ancho - margen;

	const svg = [
		`<svg viewBox="0 0 ${ancho} ${r(alto)}" role="img" aria-label="${escape(descripcion)}" xmlns="http://www.w3.org/2000/svg">`,
		`<defs><clipPath id="${id}"><rect x="${margen}" y="${margen}" width="${ancho - 2 * margen}" height="${r(alto - 2 * margen)}" /></clipPath></defs>`,
		'<g class="cuadricula">',
		...cuadriculaX.map((v) => linea({ x1: px(v), x2: px(v), y1: margen, y2: abajo })),
		...cuadriculaY.map((v) => linea({ y1: py(v), y2: py(v), x1: margen, x2: derecha })),
		'</g><g class="ejes">',
		linea({ x1: margen, x2: derecha + 8, y1: py(ejeX), y2: py(ejeX) }),
		linea({ y1: abajo, y2: margen - 8, x1: px(ejeY), x2: px(ejeY) }),
		`<path d="M${derecha + 8},${r(py(ejeX))} l-6,-3.5 v7 Z" />`,
		`<path d="M${r(px(ejeY))},${margen - 8} l-3.5,6 h7 Z" />`,
		texto(`x="${derecha + 6}" y="${r(py(ejeX)) - 8}" class="nombre-eje"`, 'x'),
		texto(`x="${r(px(ejeY)) + 8}" y="${margen - 4}" class="nombre-eje"`, 'y'),
		'</g><g class="numeros">',
		...cuadriculaX
			.filter((v) => conMarca(v, paso[0], marcas[0]))
			.map((v) => texto(`x="${r(px(v))}" y="${r(py(ejeX)) + 15}" text-anchor="middle"`, etiquetaX(v))),
		...cuadriculaY
			.filter((v) => conMarca(v, paso[1], marcas[1]))
			.map((v) => texto(`x="${r(px(ejeY)) - 5}" y="${r(py(v)) + 4}" text-anchor="end"`, numero(v))),
		ejeX === 0 && ejeY === 0 ? texto(`x="${r(px(0)) - 5}" y="${r(py(0)) + 15}" text-anchor="end"`, '0') : '',
		`</g><g clip-path="url(#${id})">`,
		...areas.map((/** @type {any} */ a) => `<path d="${area(a)}" class="area c${a.color ?? 0}" />`),
		...verticales.map((/** @type {number} */ v) => linea({ class: 'guia', x1: px(v), x2: px(v), y1: margen, y2: abajo })),
		...horizontales.map((/** @type {number} */ v) => linea({ class: 'guia', y1: py(v), y2: py(v), x1: margen, x2: derecha })),
		...segmentos.map((/** @type {any} */ s) =>
			linea({ class: `segmento c${s.color ?? 0}`, x1: px(s.desde[0]), y1: py(s.desde[1]), x2: px(s.hasta[0]), y2: py(s.hasta[1]) }),
		),
		...curvas.map((/** @type {any} */ curva, /** @type {number} */ i) => {
			const d = trazo(funcion(curva.f), Math.max(curva.desde ?? x0, x0), Math.min(curva.hasta ?? x1, x1));
			return `<path d="${d}" class="curva c${curva.color ?? i}${curva.discontinua ? ' discontinua' : ''}" />`;
		}),
		'</g>',
		...segmentos
			.filter((/** @type {any} */ s) => s.etiqueta)
			.map((/** @type {any} */ s) =>
				texto(`class="etiqueta-segmento" x="${r(px((s.desde[0] + s.hasta[0]) / 2)) + 6}" y="${r(py((s.desde[1] + s.hasta[1]) / 2)) + 4}"`, s.etiqueta),
			),
		...puntos.map((/** @type {any} */ p) =>
			[
				`<g class="punto c${p.color ?? 0}">`,
				`<circle cx="${r(px(p.x))}" cy="${r(py(p.y))}" r="4"${p.abierto ? ' class="abierto"' : ''} />`,
				p.etiqueta ? texto(`x="${r(px(p.x)) + 7}" y="${r(py(p.y)) - 7}"`, p.etiqueta) : '',
				'</g>',
			].join(''),
		),
		'</svg>',
	].join('');

	let pieHtml = '';
	if (leyenda.length > 0 || pie) {
		const items = leyenda.map(
			(/** @type {any} */ curva) =>
				`<li><span class="muestra c${curva.color}${curva.discontinua ? ' discontinua' : ''}" aria-hidden="true"></span><span>${renderMathText(curva.etiqueta, { where })}</span></li>`,
		);
		pieHtml = `<figcaption>${items.length ? `<ul class="leyenda">${items.join('')}</ul>` : ''}${pie ? `<p>${renderMathText(pie, { where })}</p>` : ''}</figcaption>`;
	}
	return `<figure class="grafica${compacta ? ' compacta' : ''}">${svg}${pieHtml}</figure>`;
}
