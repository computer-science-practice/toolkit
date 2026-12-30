// @ts-check
// Cómo se escriben las figuras de arquitectura de software (un YAML por figura, como los diagramas de UML). Los textos van en los
// dos idiomas, "español|inglés"; sin barra, valen para los dos. La descripción para quien no ve el dibujo sale sola de los datos;
// `descripcion` va delante, si hace falta decir algo más.
import { z } from 'astro/zod';

const place = z.tuple([z.number(), z.number()]);

// `tipo: arquitectura`: las piezas de un sistema en una cuadrícula ([columna, fila], admite medios) y lo que se dicen entre ellas.
//
//   tipo: arquitectura
//   piezas:
//     web: { tipo: pantalla, nombre: Web de venta|Sales site, en: [0, 0] }
//     billetes: { nombre: Billetes|Tickets, en: [1, 0], nota: 3 copias|3 copies }
//     datos: { tipo: base, nombre: Billetes|Tickets, en: [1, 1] }
//   areas:
//     - { nombre: Venta|Sales, piezas: [billetes, datos] }           ← `tipo: proceso`, lo que se despliega junto
//   llamadas:
//     - { de: web, a: billetes, texto: comprar|buy }
//     - { de: billetes, a: cola, tipo: mensaje }                     ← discontinua: no se espera la respuesta
//
// Tipos de pieza: `servicio` (si no se dice), `modulo`, `base` (de datos), `cola` (de mensajes), `puerta` (de entrada), `pantalla` (la
// web o la aplicación), `usuario` y `externo` (de otra empresa). `resalta` la marca y `falla` la tacha. Una llamada puede pasar `por`
// otros puntos de la cuadrícula, ir en los dos sentidos (`ambas`) o no llegar (`falla`).
const mapSchema = z.strictObject({
	tipo: z.literal('arquitectura'),
	descripcion: z.string().optional(),
	columna: z.number().positive().optional(),
	fila: z.number().positive().optional(),
	piezas: z.record(z.string(), z.strictObject({ tipo: z.enum(['servicio', 'modulo', 'base', 'cola', 'puerta', 'pantalla', 'usuario', 'externo']).optional(), nombre: z.string(), nota: z.string().optional(), en: place, resalta: z.boolean().optional(), falla: z.boolean().optional() })),
	areas: z.array(z.strictObject({ nombre: z.string(), piezas: z.array(z.string()).min(1), tipo: z.enum(['area', 'proceso']).optional() })).optional(),
	llamadas: z.array(z.strictObject({ de: z.string(), a: z.string(), texto: z.string().optional(), tipo: z.enum(['llamada', 'mensaje']).optional(), ambas: z.boolean().optional(), falla: z.boolean().optional(), por: z.array(place).optional() })).optional(),
	// Sin leyenda aunque haya mensajes.
	leyenda: z.boolean().optional(),
});

// `tipo: hexagono`: el negocio en el centro, los puertos en el borde y los adaptadores fuera.
//
//   tipo: hexagono
//   centro: Venta de billetes|Ticket sales
//   entrada: [{ puerto: Comprar billete|Buy ticket, adaptador: Controlador REST|REST controller }]
//   salida: [{ puerto: Guardar billete|Save ticket, adaptador: Repositorio SQL|SQL repository }]
//   flechas: dependencias                                              ← quién conoce a quién; si no, quién llama a quién
const port = z.strictObject({ puerto: z.string(), adaptador: z.string(), resalta: z.boolean().optional() });
const hexagonSchema = z.strictObject({ tipo: z.literal('hexagono'), descripcion: z.string().optional(), centro: z.string(), entrada: z.array(port).min(1).max(4), salida: z.array(port).min(1).max(4), flechas: z.enum(['llamadas', 'dependencias']).optional() });

// `tipo: linea-publicacion`: los pasos desde que se guarda un cambio hasta los usuarios.
//
//   tipo: linea-publicacion
//   pasos: [{ nombre: Compilar|Build, estado: bien }, { nombre: Pruebas|Tests, estado: mal }, { nombre: Publicar|Release, estado: parado }]
//   tramos: [{ nombre: Integración continua|Continuous integration, desde: 0, hasta: 1 }]
const pipelineSchema = z.strictObject({
	tipo: z.literal('linea-publicacion'),
	descripcion: z.string().optional(),
	porFila: z.number().int().min(2).max(7).optional(),
	pasos: z.array(z.strictObject({ nombre: z.string(), nota: z.string().optional(), estado: z.enum(['bien', 'mal', 'parado', 'manual']).optional() })).min(2),
	tramos: z.array(z.strictObject({ nombre: z.string(), desde: z.number().int(), hasta: z.number().int() })).optional(),
});

// `tipo: versiones`: cómo conviven dos versiones mientras se publica. En cada momento, las copias en marcha ('1', '2'; '2-' está en
// marcha sin usuarios) y qué tanto por ciento de los usuarios ve la versión 2.
//
//   tipo: versiones
//   momentos:
//     - { nombre: Antes|Before, copias: ['1', '1', '1'], nuevos: 0 }
//     - { nombre: Prueba|Trial, copias: ['1', '1', '2'], nuevos: 5 }
const versionsSchema = z.strictObject({ tipo: z.literal('versiones'), descripcion: z.string().optional(), momentos: z.array(z.strictObject({ nombre: z.string(), copias: z.array(z.string().regex(/^[12]-?$/)).min(1).max(8), nuevos: z.number().min(0).max(100) })).min(1).max(5) });

export const architectureFigureSchema = z.union([mapSchema, hexagonSchema, pipelineSchema, versionsSchema]);
