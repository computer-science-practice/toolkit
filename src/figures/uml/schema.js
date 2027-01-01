// @ts-check
// Cómo se escribe un diagrama de UML (un YAML por diagrama). Los textos van en los dos idiomas,
// "español|inglés"; sin barra, valen para los dos. Sin `tipo`, es un diagrama de clases:
//
//   entidades:
//     cliente: { nombre: Cliente|Customer, en: [0, 0], atributos: [id {id}, nombre|name] }
//     bici: { nombre: Bici|Bike, en: [1, 0] }
//   relaciones:
//     - { de: cliente, a: bici, m: ['1', '0..*'], nombre: tiene ▸|owns ▸ }
import { z } from 'astro/zod';
import { aiFigureSchema } from '../../ai/figures/schema.js';
import { architectureFigureSchema } from '../../architecture/figures/schema.js';
import { hciFigureSchema } from '../../hci/figures/schema.js';
import { systemFigureSchema } from '../../system/figures/schema.js';
import { digitalFigureSchema } from '../../digital/figures/schema.js';
import { physicsFigureSchema } from '../../physics/figures/schema.js';
import { networkFigureSchema } from '../redes/schema.js';
import { businessFigureSchema } from '../empresa/schema.js';

const place = z.tuple([z.number(), z.number()]);
// Un atributo o una operación: el texto tal cual se ve, o con marcas.
const member = z.union([z.string(), z.strictObject({ texto: z.string(), estatico: z.boolean().optional(), abstracto: z.boolean().optional() })]);

const classSchema = z.strictObject({
	// Cada entidad (o clase, u objeto), con su sitio en la cuadrícula: [columna, fila].
	entidades: z.record(
		z.string(),
		z.strictObject({
			nombre: z.string(),
			en: place,
			atributos: z.array(member).optional(),
			// Con `operaciones`, aunque estén vacías, la caja tiene tres partes.
			operaciones: z.array(member).optional(),
			abstracta: z.boolean().optional(),
			// Sin los signos: `interface`, `enumeration`…
			estereotipo: z.string().optional(),
			// Clase parametrizada: `T`, `K, V`…
			parametros: z.string().optional(),
			// Un objeto: el nombre (`ana: Persona`) va subrayado y los atributos llevan su valor.
			objeto: z.boolean().optional(),
		}),
	),
	relaciones: z
		.array(
			z.union([
				// De dos entidades, o de una consigo misma. `m`: las multiplicidades, en el orden de `de` y `a`.
				// `flecha`: hacia qué extremo se puede navegar. Una `dependencia` va discontinua, con flecha hacia `a`.
				// `codo`, cuando no comparten fila ni columna: `v` sale en vertical; `derecha` rodea las cajas por ese lado.
				z.strictObject({ de: z.string(), a: z.string(), m: z.tuple([z.string(), z.string()]).optional(), nombre: z.string().optional(), roles: z.tuple([z.string(), z.string()]).optional(), tipo: z.enum(['composicion', 'agregacion', 'dependencia']).optional(), flecha: z.enum(['a', 'de', 'ambas']).optional(), asociativa: z.string().optional(), codo: z.enum(['v', 'derecha']).optional() }),
				// De tres o más, con un rombo en `en`.
				z.strictObject({ entre: z.array(z.strictObject({ entidad: z.string(), m: z.string(), rol: z.string().optional(), codo: z.literal('v').optional() })), en: place, nombre: z.string().optional(), asociativa: z.string().optional() }),
			]),
		)
		.optional(),
	// Generalización; con `realizacion`, una interfaz y las clases que la implementan.
	jerarquias: z.array(z.strictObject({ general: z.string(), especificas: z.array(z.string()), restriccion: z.string().optional(), desvio: z.number().optional(), realizacion: z.boolean().optional() })).optional(),
	// Restricción entre dos relaciones, por su posición en la lista.
	vinculos: z.array(z.strictObject({ entre: z.tuple([z.number(), z.number()]), texto: z.string(), flecha: z.boolean().optional() })).optional(),
	notas: z.array(z.strictObject({ texto: z.string(), en: place, a: z.string().optional() })).optional(),
});

// `tipo: casos-de-uso`: el sistema (un rectángulo con su nombre), los actores, a un lado, y los casos
// dentro, en la cuadrícula (`en`) o, sin ella, uno debajo de otro.
//
//   tipo: casos-de-uso
//   sistema: Biblioteca|Library
//   actores:
//     socio: { nombre: Socio|Member }                  ← `lado: derecha` para ponerlo a la derecha
//   casos:
//     pedir: { nombre: Pedir un libro|Borrow a book }
//     entrar: { nombre: Identificarse|Log in }
//   relaciones:
//     - { actor: socio, caso: pedir }
//     - { de: pedir, a: entrar, tipo: include }        ← `extend`, con `condicion` opcional
const useCaseSchema = z.strictObject({
	tipo: z.literal('casos-de-uso'),
	sistema: z.string().optional(),
	actores: z.record(z.string(), z.strictObject({ nombre: z.string(), lado: z.enum(['izquierda', 'derecha']).optional(), fila: z.number().optional() })).optional(),
	casos: z.record(z.string(), z.strictObject({ nombre: z.string(), en: place.optional() })),
	relaciones: z.array(z.union([z.strictObject({ actor: z.string(), caso: z.string() }), z.strictObject({ de: z.string(), a: z.string(), tipo: z.enum(['include', 'extend']), condicion: z.string().optional() })])).optional(),
	// Generalización entre actores (o entre casos).
	jerarquias: z.array(z.strictObject({ general: z.string(), especificas: z.array(z.string()) })).optional(),
});

// `tipo: actividades` o `tipo: estados`: nodos en la cuadrícula y flujos entre ellos. Los carriles
// ocupan una columna cada uno, o las que digan `columnas`. Los nodos son, sin `tipo`, acciones (en uno
// de estados, estados); si no, `inicio`, `fin`, `fin-flujo`, `decision` (también para unir caminos) o
// `paralelo` (la barra que bifurca o une).
//
//   tipo: actividades
//   carriles: [Huésped|Guest, Sistema|System]
//   nodos:
//     inicio: { tipo: inicio, en: [0, 0] }
//     fechas: { texto: Elegir fechas|Choose dates, en: [0, 1] }
//     hay: { tipo: decision, en: [1, 2] }
//   flujos:
//     - [inicio, fechas]
//     - { de: hay, a: fechas, guarda: no hay sitio|not available }   ← `evento` en uno de estados;
//                                                                     `por: izquierda`, el bucle por ese lado
//
// `tipo: asm`: una máquina de estados algorítmica. Sus nodos son, sin `tipo`, operaciones (una caja con lo que se hace en ese
// estado, en varias líneas con \n); si no, `pregunta`. La `guarda` de lo que sale de una pregunta es su respuesta: 0 o 1.
const flowSchema = z.union([
	z.tuple([z.string(), z.string()]),
	z.strictObject({ de: z.string(), a: z.string(), guarda: z.string().optional(), evento: z.string().optional(), por: z.enum(['izquierda', 'derecha']).optional() }),
]);
const activitySchema = z.strictObject({
	tipo: z.enum(['actividades', 'estados', 'asm']),
	carriles: z.array(z.union([z.string(), z.strictObject({ nombre: z.string(), columnas: z.number().int().min(1).optional() })])).optional(),
	nodos: z.record(z.string(), z.strictObject({ tipo: z.enum(['accion', 'estado', 'inicio', 'fin', 'fin-flujo', 'decision', 'paralelo', 'operacion', 'pregunta']).optional(), texto: z.string().optional(), en: place })),
	flujos: z.array(flowSchema),
});

// `tipo: secuencia`: los participantes, de izquierda a derecha, y los mensajes, en orden. Un mensaje es, sin
// `tipo`, una llamada; si no, una `respuesta` (discontinua), `crear` (el participante nace ahí) o `destruir`.
// Con `pierde: true`, el mensaje no llega: acaba en un aspa y quien tenía que recibirlo no hace nada.
// Las barras de activación salen solas. Un marco agrupa mensajes: `opt`, `loop` (una parte) o `alt` (varias).
//
//   tipo: secuencia
//   participantes:
//     cliente: { nombre: Cliente|Customer, actor: true }
//     taquilla: ":Taquilla|:BoxOffice"
//   mensajes:
//     - { de: cliente, a: taquilla, texto: comprar(2)|buy(2) }
//     - marco: alt
//       partes:
//         - { guarda: hay sitio|seats left, mensajes: [{ de: taquilla, a: cliente, texto: entradas|tickets, tipo: respuesta }] }
//         - { guarda: si no|else, mensajes: [{ de: taquilla, a: cliente, texto: aviso|warning, tipo: respuesta }] }
const messageSchema = z.strictObject({ de: z.string(), a: z.string(), texto: z.string().optional(), tipo: z.enum(['respuesta', 'asincrono', 'crear', 'destruir']).optional(), pierde: z.literal(true).optional() });
/** @type {z.ZodType<any>} */
const stepSchema = z.lazy(() => z.union([messageSchema, z.strictObject({ marco: z.enum(['alt', 'opt', 'loop']), partes: z.array(z.strictObject({ guarda: z.string().optional(), mensajes: z.array(stepSchema).min(1) })).min(1) })]));
const sequenceSchema = z.strictObject({
	tipo: z.literal('secuencia'),
	participantes: z.record(z.string(), z.union([z.string(), z.strictObject({ nombre: z.string(), actor: z.boolean().optional() })])),
	mensajes: z.array(stepSchema).min(1),
});

// Las figuras de redes (`figures/redes/schema.js`), de empresa, de circuitos (`digital/figures/schema.js`), de física (`physics/figures/schema.js`), de inteligencia artificial (`ai/figures/schema.js`), de arquitectura (`architecture/figures/schema.js`), de sistemas operativos (`system/figures/schema.js`) y las pantallas (`hci/figures/schema.js`) caben en la misma colección.
export const diagramSchema = z.union([classSchema, useCaseSchema, activitySchema, sequenceSchema, networkFigureSchema, businessFigureSchema, digitalFigureSchema, physicsFigureSchema, aiFigureSchema, architectureFigureSchema, systemFigureSchema, hciFigureSchema]);
