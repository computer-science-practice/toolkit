// @ts-check
// Tipos de ejercicio de los circuitos y los computadores (opción `digital` de `defineSubject`). En `src/content.config.ts`:
//
//   import { digitalExercises } from '@computer-science-practice/toolkit/digital';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema(digitalExercises) }),
import { z } from 'astro/zod';
import { exerciseFields, text } from '../exercises/schema.js';

/** Escribir un número en una base. `cifras`: tiene que llevar justo esas (los 8 bits de una codificación). */
export const numberExercise = z
	.object({
		tipo: z.literal('numero'),
		...exerciseFields,
		base: z.union([z.literal(2), z.literal(8), z.literal(10), z.literal(16)]),
		solucion: z.string().min(1),
		cifras: z.number().int().positive().optional(),
		/** Lo que va detrás del campo: `°C`, `bits`… */
		unidad: text.optional(),
	})
	.strict();

/**
 * Escribir una función lógica: vale cualquier expresión equivalente. `forma`: `libre`, `suma` (una suma de productos),
 * `canonica` (la suma de mintérminos) o `minima` (una suma de productos mínima). `indiferentes`: filas que dan igual.
 */
export const functionExercise = z
	.object({
		tipo: z.literal('funcion'),
		...exerciseFields,
		variables: z.array(z.string().regex(/^[a-zA-Z]+\d*$/)).min(1).max(6),
		/** El nombre de la función, para la etiqueta del campo. */
		nombre: z.string().default('f'),
		solucion: z.string().min(1),
		forma: z.enum(['libre', 'suma', 'canonica', 'minima']).default('libre'),
		indiferentes: z.array(z.number().int().min(0)).default([]),
	})
	.strict();

const cellKind = z.enum(['bit', 'bin', 'hex', 'dec', 'texto', 'num', 'lista', 'conjunto']);

/**
 * Completar una tabla. Una casilla es un texto; `?1`, un hueco con su solución (ver `table.js`). `casillas` dice qué se
 * escribe: `bit` (una sola cifra), `bin`, `hex`, `dec`, `texto`, `num` (un número, con un 1 % de margen si no es entero), `lista` (nombres en
 * orden) o `conjunto` (en cualquier orden); con una lista, una por columna. `onda` dibuja las filas de
 * bits como un cronograma. `titulos`: la primera columna es la cabecera de cada fila.
 */
export const tableExercise = z
	.object({
		tipo: z.literal('tabla'),
		...exerciseFields,
		columnas: z.array(z.union([z.string(), text])).min(1),
		filas: z.array(z.array(z.union([z.string(), text])).min(1)).min(1),
		casillas: z.union([cellKind, z.array(cellKind)]).default('bit'),
		titulos: z.boolean().default(false),
		onda: z.boolean().default(false),
	})
	.strict()
	.refine((t) => t.filas.every((row) => row.length === t.columnas.length), 'Todas las filas tienen que tener tantas casillas como columnas.')
	.refine((t) => t.filas.some((row) => row.some((cell) => typeof cell === 'string' && cell.startsWith('?'))), 'La tabla no tiene ningún hueco.');

const memory = z.record(z.string(), z.union([z.number().int(), z.array(z.number().int()).min(1)]));

/** Escribir un programa para el procesador inventado (ver `cpu.js`), que se comprueba con varios datos. */
export const assemblyExercise = z
	.object({
		tipo: z.literal('ensamblador'),
		...exerciseFields,
		/** De dónde se parte: suele llevar ya los datos, con sus etiquetas. */
		inicio: text,
		solucion: text,
		/** Lo que se pone en la memoria (por etiqueta) antes de cada prueba y lo que tiene que quedar. */
		casos: z.array(z.object({ datos: memory.optional(), espera: memory }).strict()).min(1),
		/** Cuántas instrucciones puede tener como mucho. */
		maximo: z.number().int().positive().optional(),
	})
	.strict();

export const digitalExercises = [numberExercise, functionExercise, tableExercise, assemblyExercise];
export { digitalFigureSchema } from './figures/schema.js';
