// @ts-check
// Figuras de Interacción Persona-Ordenador (un YAML por figura, como los diagramas de UML). Los textos van en los dos idiomas,
// "español|inglés". La descripción para quien no ve el dibujo sale sola de los datos.
import { z } from 'astro/zod';
import { ICONS } from './icons.js';

// `tipo: pantalla`: una pantalla dibujada, de móvil u ordenador, con sus elementos de arriba abajo. Tiene colores propios, siempre
// los mismos (es una pantalla, no la página): así un contraste es el que se dice.
//
//   tipo: pantalla
//   aparato: movil                              ← o `ordenador`
//   nombre: Pedir cita|Book an appointment      ← lo que pone en la barra de arriba
//   partes:
//     - { tipo: titulo, texto: ¿Qué día?|Which day? }
//     - { tipo: campo, id: dia, etiqueta: Día|Day, ejemplo: 14/03/2027 }
//     - { tipo: fila, partes: [{ tipo: boton, texto: Cancelar|Cancel, estilo: secundario }, { tipo: boton, texto: Seguir|Continue }] }
//
// `fallos: true` avisa de que los fallos son a propósito. `contraste` y `medidas` dicen el contraste de cada texto y el tamaño de
// cada control en la descripción (y en la lista de "encontrar los fallos").
export const PART_TYPES = /** @type {const} */ (['titulo', 'texto', 'enlace', 'boton', 'campo', 'desplegable', 'casilla', 'opcion', 'interruptor', 'icono', 'lista', 'tabla', 'imagen', 'mensaje', 'pestanas', 'migas', 'menu', 'pasos', 'progreso', 'linea', 'espacio', 'fila', 'tarjeta', 'dialogo']);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/** @type {z.ZodType<any>} */
const part = z.lazy(() =>
	z.strictObject({
		tipo: z.enum(PART_TYPES),
		/** Para señalarlo (en "encontrar los fallos"). */
		id: z.string().regex(/^[a-z0-9-]+$/).optional(),
		texto: z.string().optional(),
		/** Campo: lo que pone encima, lo escrito, el ejemplo en gris dentro, la ayuda y el error debajo. */
		etiqueta: z.string().optional(),
		valor: z.string().optional(),
		ejemplo: z.string().optional(),
		ayuda: z.string().optional(),
		error: z.string().optional(),
		marcada: z.boolean().optional(),
		/** Botón: principal (si no se dice), secundario, texto o peligro. Mensaje: info (si no se dice), error, exito o aviso. */
		estilo: z.enum(['principal', 'secundario', 'texto', 'peligro', 'apagado', 'info', 'error', 'exito', 'aviso']).optional(),
		icono: z.enum(/** @type {[string, ...string[]]} */ (Object.keys(ICONS))).optional(),
		color: color.optional(),
		fondo: color.optional(),
		tam: z.number().min(6).max(40).optional(),
		negrita: z.boolean().optional(),
		alto: z.number().positive().optional(),
		ancho: z.number().positive().optional(),
		alinea: z.enum(['izquierda', 'centro', 'derecha', 'extremos']).optional(),
		items: z.array(z.string()).min(1).optional(),
		/** Posición (desde 0) de lo elegido; en `pasos`, del paso actual; en `progreso`, el tanto por ciento. */
		activa: z.number().optional(),
		cabeceras: z.array(z.string()).optional(),
		filas: z.array(z.array(z.string())).optional(),
		partes: z.array(part).optional(),
		foco: z.boolean().optional(),
		/** Algo más para la descripción y la lista: "sin etiqueta para el lector de pantalla". */
		dato: z.string().optional(),
	}),
);

const screenFields = {
	aparato: z.enum(['movil', 'ordenador']).default('movil'),
	nombre: z.string().optional(),
	atras: z.boolean().optional(),
	fondo: color.optional(),
	partes: z.array(part).min(1),
	boceto: z.boolean().optional(),
	fallos: z.boolean().optional(),
	contraste: z.boolean().optional(),
	medidas: z.boolean().optional(),
	descripcion: z.string().optional(),
};
export const screenSchema = z.strictObject({ tipo: z.literal('pantalla'), ...screenFields });

// `tipo: pantallas`: dos o tres juntas, con su rótulo: antes y después, o dos versiones.
const screensSchema = z.strictObject({ tipo: z.literal('pantallas'), pantallas: z.array(z.strictObject({ rotulo: z.string(), ...screenFields })).min(2).max(3) });

// `tipo: recorrido-persona`: lo que hace, piensa y siente una persona, paso a paso. `siente` va de −2 (muy mal) a 2 (muy bien).
//
//   tipo: recorrido-persona
//   persona: Amparo, 78 años|Amparo, 78
//   objetivo: Cambiar su cita|Changing her appointment
//   fases: [{ nombre: Buscar|Search, hace: Abre la aplicación|Opens the app, piensa: ¿Dónde están mis citas?|Where are my appointments?, siente: -1, mejora: Las citas, al abrir|Appointments on opening }]
const journeySchema = z.strictObject({
	tipo: z.literal('recorrido-persona'),
	persona: z.string(),
	objetivo: z.string(),
	fases: z.array(z.strictObject({ nombre: z.string(), hace: z.string(), piensa: z.string().optional(), siente: z.number().int().min(-2).max(2), mejora: z.string().optional() })).min(2).max(6),
});

export const hciFigureSchema = z.union([screenSchema, screensSchema, journeySchema]);
