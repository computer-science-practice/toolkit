// @ts-check
// Cómo se escriben las figuras de circuitos (un YAML por figura, o el campo `figura` de un ejercicio). Los textos van en los
// dos idiomas, "español|inglés"; sin barra, valen para los dos. La `descripcion` es lo que oye quien no ve el dibujo: la
// mayoría la calculan solas, y solo hay que escribirla en los circuitos con bloques.
import { z } from 'astro/zod';

const place = z.tuple([z.number(), z.number()]);

// `tipo: circuito`. Con `funciones`, las puertas y su sitio salen solos de cada expresión; una función puede usar las
// anteriores, y con `salidas` se dice cuáles se dibujan como salida (las demás ponen su nombre en el cable):
//
//   tipo: circuito
//   variables: [a, b, c]
//   funciones: { x: a b, f: x + c' }
//   salidas: [f]
//   negadas: true                  ← una puerta seguida de NOT se dibuja como NAND, NOR o XNOR
//
// Con `piezas` y `cables`, a mano. Cada pieza va en `en: [columna, altura]`; la altura, en unidades de 26 px:
//
//   piezas:
//     x: { tipo: entrada, nombre: X, en: [0, 0] }
//     r1: { tipo: bloque, nombre: R1, izquierda: ['e:E'], derecha: ['s:S'], abajo: ['load:load=l1'], reloj: true, en: [1, 0] }
//     m: { tipo: bloque, forma: mux, izquierda: ['i0:0', 'i1:1'], derecha: ['q:'], abajo: ['s:'], en: [2, 0] }
//     g: { tipo: and, entradas: 3, negadas: [2], en: [3, 0] }        ← pines 1, 2, 3 y q
//   cables: [{ de: x, a: r1.e, bits: 8 }, r1.s > m.i0, { de: m.q, a: g.1, texto: suma }]
//
// Con `flecha: true`, el cable acaba en punta. Entre dos piezas de una misma columna, de un pin de abajo a uno de arriba, va derecho.
// Un pin es `id:Texto`, y `id:Texto=señal` pone fuera el nombre de la señal que le llega, sin cable.
const pins = z.array(z.string()).optional();
const circuitSchema = z.strictObject({
	tipo: z.literal('circuito'),
	descripcion: z.string().optional(),
	variables: z.array(z.string()).optional(),
	funciones: z.record(z.string(), z.string()).optional(),
	salidas: z.array(z.string()).optional(),
	negadas: z.boolean().optional(),
	/** Dibuja también las variables que no usa ninguna función. */
	todas: z.boolean().optional(),
	piezas: z
		.record(
			z.string(),
			z.strictObject({
				tipo: z.enum(['entrada', 'salida', 'bloque', 'and', 'or', 'not', 'nand', 'nor', 'xor', 'xnor', 'buffer']),
				en: place,
				nombre: z.string().optional(),
				entradas: z.number().int().min(2).max(8).optional(),
				negadas: z.array(z.number().int()).optional(),
				forma: z.enum(['mux', 'alu']).optional(),
				izquierda: pins,
				derecha: pins,
				arriba: pins,
				abajo: pins,
				reloj: z.boolean().optional(),
				ancho: z.number().positive().optional(),
				alto: z.number().positive().optional(),
			}),
		)
		.optional(),
	cables: z.array(z.union([z.string().regex(/^\S+ > \S+$/), z.strictObject({ de: z.string(), a: z.string(), bits: z.number().int().positive().optional(), texto: z.string().optional(), flecha: z.boolean().optional() })])).optional(),
}).refine((c) => (c.funciones ? c.variables && !c.piezas : c.piezas && c.descripcion), 'Un circuito lleva `funciones` y `variables`, o `piezas`, `cables` y `descripcion`.');

// `tipo: karnaugh`: de 2 a 4 variables. Las casillas, por su número de fila en la tabla de verdad.
//
//   { tipo: karnaugh, variables: [a, b, c, d], unos: [0, 2, 5], indiferentes: [7], grupos: [a'b'd', bd] }
const karnaughSchema = z.strictObject({
	tipo: z.literal('karnaugh'),
	descripcion: z.string().optional(),
	variables: z.array(z.string()).min(2).max(4),
	unos: z.array(z.number().int()),
	indiferentes: z.array(z.number().int()).optional(),
	grupos: z.array(z.string()).optional(),
	/** Deja en blanco los ceros. */
	vacio: z.boolean().optional(),
});

// `tipo: cronograma`: el tiempo, en ciclos. Cada señal, un valor por `paso` (un ciclo, si no se dice); `.` repite el
// anterior y `?` es "no se sabe". `desfase` retrasa los cambios: 0.3, un 30 % de ciclo. `bus: true`, valores de varios bits.
//
//   tipo: cronograma
//   ciclos: 4
//   tiempos: true                                    ← numera los ciclos (o una lista de nombres)
//   senales: [{ nombre: D, v: '0110', desfase: 0.3 }, { nombre: R1, bus: true, v: [0A, ., FF, 12] }]
const timingSchema = z.strictObject({
	tipo: z.literal('cronograma'),
	descripcion: z.string().optional(),
	ciclos: z.number().int().min(1),
	escala: z.number().positive().optional(),
	reloj: z.boolean().optional(),
	marcas: z.boolean().optional(),
	tiempos: z.union([z.literal(true), z.array(z.string())]).optional(),
	senales: z.array(z.strictObject({ nombre: z.string(), v: z.union([z.string(), z.array(z.string())]), bus: z.boolean().optional(), paso: z.number().positive().optional(), desfase: z.number().optional() })).min(1),
});

// `tipo: grafo`: un grafo de estados. Moore lleva la salida en el estado; Mealy, en cada arco. Empieza en el primero, o en
// `inicial` (`false`, sin flecha de comienzo). `en: [columna, fila]` coloca a mano; si no, en círculo.
//
//   { tipo: grafo, estados: { E0: { salida: '0' }, E1: { salida: '1' } }, arcos: [{ de: E0, a: E1, si: '1' }] }
const stateSchema = z.strictObject({
	tipo: z.literal('grafo'),
	descripcion: z.string().optional(),
	inicial: z.union([z.string(), z.literal(false)]).optional(),
	estados: z.record(z.string(), z.strictObject({ salida: z.string().optional(), en: place.optional() })),
	arcos: z.array(z.strictObject({ de: z.string(), a: z.string(), si: z.string().optional(), salida: z.string().optional() })),
});

export const digitalFigureSchema = z.union([circuitSchema, karnaughSchema, timingSchema, stateSchema]);
