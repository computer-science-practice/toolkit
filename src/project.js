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

/** Ancla de la portada que abre la ventana emergente con el equipo del proyecto. */
export const TEAM_ANCHOR = 'equipo';

/** Los cinco tipos de contenido, en el orden fijo de la navegación. */
export const SECTIONS = /** @type {const} */ ([
	'temario',
	'conceptos',
	'resumen',
	'ejercicios',
	'recursos',
]);
