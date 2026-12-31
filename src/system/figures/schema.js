// @ts-check
// Figuras de los sistemas operativos: en la colección `diagramas` y en el campo `figura: { diagrama: … }`. Los textos pueden ir
// en los dos idiomas, `es|en`. El reparto del procesador y los marcos de página se dibujan con `ciclos`; el mapa de memoria y
// las capas, con `pila`, y la traducción de direcciones, con `traduccion` (`digital/figures/schema.js`).
import { z } from 'astro/zod';

const tone = z.number().int().min(0).max(5).optional();
const place = z.tuple([z.number(), z.number()]);

// `tipo: procesos`: quién ha creado a quién. `nota` va debajo del nombre.
//
//   { tipo: procesos, raiz: { nombre: bash, nota: '1200', hijos: [{ nombre: ls }, { nombre: wc }] } }
const treeNode = z.strictObject({
	nombre: z.string(),
	nota: z.string().optional(),
	tono: tone,
	get hijos() {
		return z.array(treeNode).optional();
	},
});
const treeSchema = z.strictObject({ tipo: z.literal('procesos'), descripcion: z.string().optional(), raiz: treeNode });

// `tipo: archivo`: del nombre al inodo y a los bloques del disco. Cada entrada, `[nombre, inodo]`.
//
//   { tipo: archivo, carpetas: [{ nombre: musica, entradas: [[rock.txt, '12']] }], inodos: [{ n: '12', datos: ['rw-r--r--'], bloques: ['40', '41'] }] }
const fileSchema = z
	.strictObject({
		tipo: z.literal('archivo'),
		descripcion: z.string().optional(),
		carpetas: z.array(z.strictObject({ nombre: z.string(), entradas: z.array(z.tuple([z.string(), z.string()])).min(1) })).default([]),
		inodos: z.array(z.strictObject({ n: z.string(), datos: z.array(z.string()).default([]), bloques: z.array(z.string()).default([]), tono: tone })).min(1),
	})
	.refine((d) => d.carpetas.every((f) => f.entradas.every(([, n]) => d.inodos.some((i) => i.n === n) || n === '—')), 'Una entrada lleva a un inodo que no está.');

// `tipo: esperas`: qué recurso tiene cada proceso (flecha del recurso al proceso) y cuál pide (del proceso al recurso).
// `en`, columna y fila. Un recurso puede tener varias copias.
//
//   { tipo: esperas, procesos: { P1: [0, 0], P2: [2, 0] }, recursos: { A: { en: [1, 0], copias: 2 } }, arcos: [[P1, A], [A, P2]] }
const waitSchema = z
	.strictObject({
		tipo: z.literal('esperas'),
		descripcion: z.string().optional(),
		procesos: z.record(z.string(), place),
		recursos: z.record(z.string(), z.strictObject({ en: place, copias: z.number().int().min(1).max(4).default(1) })).default({}),
		arcos: z.array(z.tuple([z.string(), z.string()])).min(1),
	})
	.refine((d) => d.arcos.flat().every((n) => n in d.procesos || n in d.recursos), 'Un arco lleva a algo que no está.');

export const systemFigureSchema = z.union([treeSchema, fileSchema, waitSchema]);
