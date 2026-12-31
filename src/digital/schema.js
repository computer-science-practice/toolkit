// @ts-check
// Tipos de ejercicio de los circuitos y los computadores (opción `digital` de `defineSubject`). En `src/content.config.ts`:
//
//   import { digitalExercises } from '@computer-science-practice/toolkit/digital';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema(digitalExercises) }),
import { z } from 'astro/zod';
import { valuesExercise } from '../ai/values.js';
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

const cellKind = z.enum(['bit', 'bin', 'hex', 'dec', 'texto', 'num', 'valor', 'lista', 'conjunto']);

/**
 * Completar una tabla. Una casilla es un texto; `?1`, un hueco con su solución (ver `table.js`). `casillas` dice qué se
 * escribe: `bit` (una sola cifra), `bin`, `hex`, `dec`, `texto`, `num` (un número, con un 1 % de margen si no es entero), `lista` (nombres en
 * orden), `conjunto` (en cualquier orden) o `valor` (un entero, en decimal o en hexadecimal con `0x`); con una lista, una por columna. `onda` dibuja las filas de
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
	.refine((t) => t.filas.some((row) => row.some((cell) => (typeof cell === 'string' ? cell : cell.es).startsWith('?'))), 'La tabla no tiene ningún hueco.');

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

const integer = z.union([z.number().int(), z.string().regex(/^-?(\d+|0x[\da-fA-F]+)$/)]);
const buffer = z.union([z.strictObject({ db: z.array(integer) }), z.strictObject({ dw: z.array(integer) }), z.strictObject({ dd: z.array(integer) }), z.strictObject({ dq: z.array(integer) }), z.strictObject({ txt: z.string() })]);
const registers = z.record(z.string(), integer);
/** Un caso con el que se prueba un código de x86-64: con qué empieza y qué se espera (ver `Case` en `x86.js`). */
const x86Case = z.strictObject({
	args: z.array(z.union([integer, z.strictObject({ int: z.number().int() }), buffer])).optional(),
	registros: registers.optional(),
	datos: memory.optional(),
	entrada: z.string().optional(),
	espera: z.strictObject({ devuelve: integer.optional(), args: z.record(z.string(), buffer).optional(), registros: registers.optional(), datos: memory.optional(), salida: z.string().optional(), codigo: z.number().int().optional() }),
});
const x86Rules = {
	/** La etiqueta de la subrutina que se llama; sin ella, se ejecuta el programa entero o las líneas sueltas. */
	subrutina: z.string().optional(),
	/** Cuántos bytes tiene lo que devuelve: 8 (`long`, punteros), 4 (`int`) o 1 (`char`). */
	devuelve: z.union([z.literal(8), z.literal(4), z.literal(1)]).default(8),
	casos: z.array(x86Case).default([]),
};

/** Escribir código de x86-64: una subrutina, un programa o unas líneas. Se ejecuta con cada caso (`checkCode`). */
export const x86Exercise = z
	.object({
		tipo: z.literal('codigo'),
		...exerciseFields,
		inicio: text,
		solucion: text,
		...x86Rules,
		casos: z.array(x86Case).min(1),
		/** Cuántas instrucciones puede tener como mucho, cuáles no se pueden usar y cuáles hacen falta. */
		maximo: z.number().int().positive().optional(),
		sin: z.array(z.string()).optional(),
		con: z.array(z.string()).optional(),
	})
	.strict();

/**
 * Completar los huecos de un código en ensamblador, `<<rax|eax>>` (varias respuestas, con `|`). `c`: el mismo código en C, al
 * lado. Con `casos` (solo x86-64) vale cualquier otra cosa con la que funcione.
 */
export const codeGapsExercise = z
	.object({
		tipo: z.literal('completar-codigo'),
		...exerciseFields,
		codigo: z.union([z.string(), text]),
		c: z.union([z.string(), text]).optional(),
		/** El nombre de lo que va al lado, si no es C. */
		rotulos: z.tuple([z.string(), z.string()]).default(['C', 'x86-64']),
		...x86Rules,
	})
	.strict()
	.refine((e) => /<<.+?>>/.test(typeof e.codigo === 'string' ? e.codigo : e.codigo.es), 'El código no tiene ningún hueco.');

export const digitalExercises = [numberExercise, valuesExercise, functionExercise, tableExercise, assemblyExercise, x86Exercise, codeGapsExercise];
export { digitalFigureSchema } from './figures/schema.js';
