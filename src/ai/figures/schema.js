// @ts-check
// Cómo se escriben las figuras de IA (un YAML por figura en `src/content/diagramas/`, o `figura: { diagrama: … }` en un
// ejercicio). Los textos van en los dos idiomas, "español|inglés"; sin barra, valen para los dos.
//
// arbol: de búsqueda, de juego o de decisión.
//   { tipo: arbol, raiz: { n: A, h: [{ n: B, e: '4' }, { n: C, marca: true, x: '2' }] } }
//   `n` nombre, `e` texto de la rama que baja hasta él, `x` nota pequeña al lado, `marca` resaltado, `quita` rama podada
//   (discontinua, con una raya), `gris` apagado. En un árbol de juego, `t: max | min | azar` le da su forma (triángulo hacia
//   arriba, hacia abajo o círculo), `v` es su valor y `p`, las probabilidades de los hijos. `niveles`: un texto por
//   profundidad, a la izquierda. `forma: caja` dibuja los nodos como cajas (un árbol de decisión).
// tablero: una cuadrícula.
//   { tipo: tablero, filas: ['S..#', '.#.G'], camino: [[0, 0], [0, 1]], notas: { '1,0': '7' }, marcas: [[2, 0]] }
//   `#` es un obstáculo y `.`, una casilla libre; cualquier otra letra se escribe en su casilla. Un sitio es [columna, fila].
//   `piezas`: los caracteres que son fichas (con fondo). `damero`: casillas claras y oscuras. `ejes`: numera columnas y filas.
// neuronal: una red neuronal. `capas`: los nombres de cada neurona; `pesos`: textos de las conexiones, `'0.1-2': '0,5'` (de la
//   neurona 1 de la capa 0 a la neurona 2 de la capa siguiente); `sesgos`: `'1.0': '−1'`; `notas`: una por capa, debajo.
// conceptos: cajas y flechas con nombre (redes semánticas, ontologías y redes bayesianas).
//   { tipo: conceptos, nodos: { obra: { en: [0, 0], nombre: Obra|Work } }, arcos: ['cuadro -> obra: es un|is a'],
//     tablas: [{ en: [2, 0], titulo: P(A), filas: [['sí', '0,2']] }] }
// mapa: un grafo con pesos y heurística, escrito como en `figures/grafos/dibujo.js` ({ tipo: mapa, vertices, aristas, … }).
// recorrido: un algoritmo por pasos (`ai/components/Recorrido.astro`). `columnas` y, en cada paso, su figura, su fila y su texto.
import { z } from 'astro/zod';

const place = z.tuple([z.number(), z.number()]);
const word = z.union([z.string(), z.number()]);
const common = { descripcion: z.string().optional() };

/** @type {z.ZodType<any>} */
const node = z.lazy(() =>
	z.strictObject({
		n: z.string().optional(),
		e: z.string().optional(),
		x: z.string().optional(),
		t: z.enum(['max', 'min', 'azar']).optional(),
		v: word.optional(),
		p: z.array(z.number()).optional(),
		marca: z.boolean().optional(),
		quita: z.boolean().optional(),
		gris: z.boolean().optional(),
		h: z.array(node).optional(),
	}),
);

export const gameNode = node;
const treeSchema = z.strictObject({ tipo: z.literal('arbol'), ...common, raiz: node, niveles: z.array(z.string()).optional(), forma: z.enum(['circulo', 'caja']).optional(), separacion: z.number().optional(), alto: z.number().optional() });

const boardSchema = z.strictObject({
	tipo: z.literal('tablero'),
	...common,
	filas: z.array(z.string()).min(1),
	camino: z.array(place).optional(),
	notas: z.record(z.string(), word).optional(),
	marcas: z.array(place).optional(),
	piezas: z.string().optional(),
	damero: z.boolean().optional(),
	ejes: z.boolean().optional(),
	lado: z.number().optional(),
});

const netSchema = z.strictObject({
	tipo: z.literal('neuronal'),
	...common,
	capas: z.array(z.array(z.string()).min(1)).min(2),
	pesos: z.record(z.string(), word).optional(),
	sesgos: z.record(z.string(), word).optional(),
	valores: z.record(z.string(), word).optional(),
	notas: z.array(z.string()).optional(),
	resalta: z.array(z.string()).optional(),
	separacion: z.number().optional(),
	fila: z.number().optional(),
});

const conceptsSchema = z.strictObject({
	tipo: z.literal('conceptos'),
	...common,
	nodos: z.record(z.string(), z.strictObject({ en: place, nombre: z.string(), forma: z.enum(['caja', 'ovalo', 'ejemplar']).optional(), marca: z.boolean().optional() })),
	arcos: z.array(z.string()).optional(),
	tablas: z.array(z.strictObject({ en: place, titulo: z.string().optional(), cabecera: z.array(z.string()).optional(), filas: z.array(z.array(word)).min(1) })).optional(),
	columna: z.number().optional(),
	fila: z.number().optional(),
});

const text = z.union([z.string(), z.object({ es: z.string(), en: z.string() })]);
const mapSchema = z.strictObject({
	tipo: z.literal('mapa'),
	vertices: z.record(z.string(), place),
	aristas: z.string().optional(),
	dirigido: z.boolean().optional(),
	resaltar: z.string().optional(),
	marcar: z.string().optional(),
	etiquetas: z.record(z.string(), z.union([text, z.number()])).optional(),
	heuristica: z.record(z.string(), z.number()).optional(),
	pesosEn: z.record(z.string(), z.number()).optional(),
	descripcion: text.optional(),
});

const drawable = z.discriminatedUnion('tipo', [treeSchema, boardSchema, netSchema, conceptsSchema, mapSchema]);

const walkSchema = z.strictObject({
	tipo: z.literal('recorrido'),
	...common,
	columnas: z.array(z.string()).optional(),
	pasos: z.array(z.strictObject({ figura: z.union([drawable, z.strictObject({ grafica: z.any() })]).optional(), fila: z.array(word).optional(), texto: z.string() })).min(2),
});

export const aiFigureSchema = z.discriminatedUnion('tipo', [treeSchema, boardSchema, netSchema, conceptsSchema, mapSchema, walkSchema]);
