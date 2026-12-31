// @ts-check
// Datos del proyecto. Los usan las asignaturas y la portada; no dependen de Starlight.

/** Dirección de la web. Es el único sitio donde aparece. */
export const SITE = 'https://computer-science-practice.github.io';

/** Nombre visible del proyecto. Es un nombre propio: no se traduce. */
export const PROJECT_NAME = 'Computer Science Practice';

/** Organización de GitHub donde vive cada repositorio. */
export const GITHUB_ORG = 'computer-science-practice';

/** Etiqueta (topic) de GitHub que marca un repositorio como asignatura. */
export const SUBJECT_TOPIC = 'asignatura';

/** Archivo público con los datos de cada asignatura, que la portada lee al compilar. */
export const SUBJECT_MANIFEST = 'subject.json';

/** Archivo público con los conceptos de cada asignatura, para el buscador. La portada los junta. */
export const CONCEPT_INDEX = 'conceptos.json';

/** Correo de contacto del proyecto. Es el único sitio donde aparece. */
export const CONTACT_EMAIL = 'computersciencepractice.team@gmail.com';

/** Ancla de la portada que abre la ventana emergente con el equipo del proyecto. */
export const TEAM_ANCHOR = 'equipo';

/** Las secciones comunes de las asignaturas, en el orden de la navegación. Se pueden ampliar. */
export const SECTIONS = /** @type {const} */ ([
	'temario',
	'conceptos',
	'resumen',
	'ejercicios',
	'practica-rapida',
	'examen-final',
	'simulador',
	'instrucciones',
	'equivalencias',
	'terminal',
	'ordenes',
	'herramientas',
	'tablas',
	'plantillas',
	'python',
	'proyectos',
	'recursos',
	'referencias',
]);

/** Secciones de una sola página: en el menú son un enlace, no un grupo. */
export const PAGE_SECTIONS = /** @type {readonly string[]} */ (['conceptos', 'practica-rapida', 'examen-final', 'simulador', 'instrucciones', 'equivalencias', 'terminal', 'ordenes', 'herramientas', 'tablas', 'plantillas', 'python', 'proyectos', 'recursos', 'referencias']);
