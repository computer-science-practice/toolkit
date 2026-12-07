// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import en from './i18n/en.json' with { type: 'json' };
import es from './i18n/es.json' with { type: 'json' };

/** Dirección de la web. Es el único sitio donde aparece. */
export const SITE = 'https://computer-science-practice.github.io';

/** Nombre visible del proyecto. Es un nombre propio: no se traduce. */
export const PROJECT_NAME = 'Computer Science Practice';

/** Ancla de la portada que abre la ventana emergente con el equipo del proyecto. */
export const TEAM_ANCHOR = 'equipo';

/** Organización de GitHub donde vive cada repositorio. */
export const GITHUB_ORG = 'computer-science-practice';

/** Los cinco tipos de contenido, en el orden fijo de la navegación. */
export const SECTIONS = /** @type {const} */ ([
	'temario',
	'conceptos',
	'resumen',
	'ejercicios',
	'recursos',
]);

/** Idiomas: español en la raíz (referencia) e inglés en /en/. */
export const LOCALES = {
	root: { label: 'Español', lang: 'es' },
	en: { label: 'English', lang: 'en' },
};

const SUBJECT_MODULE_ID = 'virtual:csp/subject';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * @typedef {object} SubjectOptions
 * @property {string} slug Nombre del repositorio: español, minúsculas, sin tildes y con guiones.
 * @property {{ es: string; en: string }} name Nombre de la asignatura en los dos idiomas.
 * @property {Partial<import('@astrojs/starlight/types').StarlightUserConfig>} [starlight]
 *   Opciones libres de Starlight (p. ej. `customCss`). Las partes fijas no se pueden cambiar.
 * @property {import('astro').AstroUserConfig} [astro] Opciones libres de Astro.
 */

/**
 * Configuración completa de una asignatura: la usa su `astro.config.mjs`.
 * @param {SubjectOptions} options
 */
export function defineSubject({ slug, name, starlight: free = {}, astro = {} }) {
	if (!SLUG_PATTERN.test(slug)) {
		throw new Error(`slug «${slug}» no válido: minúsculas, sin tildes y con guiones.`);
	}
	if (!name?.es || !name?.en) {
		throw new Error('name necesita el nombre de la asignatura en español (es) e inglés (en).');
	}

	const subject = { slug, name, sections: SECTIONS, teamAnchor: TEAM_ANCHOR, repository: `https://github.com/${GITHUB_ORG}/${slug}` };

	return defineConfig({
		...astro,
		site: SITE,
		base: `/${slug}`,
		vite: {
			...astro.vite,
			plugins: [...(astro.vite?.plugins ?? []), subjectModule(subject)],
		},
		integrations: [
			starlight({
				...free,
				title: PROJECT_NAME,
				defaultLocale: 'root',
				locales: LOCALES,
				sidebar: SECTIONS.map((section) => ({
					label: es[`csp.section.${section}`],
					translations: { en: en[`csp.section.${section}`] },
					items: [{ autogenerate: { directory: section } }],
				})),
				editLink: { baseUrl: `${subject.repository}/edit/main/` },
				pagefind: false,
				credits: false,
				components: {
					...free.components,
					Header: '@computer-science-practice/toolkit/components/Header.astro',
					Footer: '@computer-science-practice/toolkit/components/Footer.astro',
				},
				plugins: [...(free.plugins ?? []), translations()],
			}),
			...(astro.integrations ?? []),
		],
	});
}

/** Textos de la interfaz del toolkit, disponibles en los componentes con `Astro.locals.t`. */
function translations() {
	return {
		name: '@computer-science-practice/toolkit',
		hooks: {
			'i18n:setup'(/** @type {any} */ { injectTranslations }) {
				injectTranslations({ es, en });
			},
			'config:setup'() {},
		},
	};
}

/**
 * Módulo virtual con los datos de la asignatura, para los componentes.
 * @param {object} subject
 */
function subjectModule(subject) {
	const resolvedId = `\0${SUBJECT_MODULE_ID}`;
	return {
		name: 'csp-subject',
		/** @param {string} id */
		resolveId(id) {
			if (id === SUBJECT_MODULE_ID) return resolvedId;
		},
		/** @param {string} id */
		load(id) {
			if (id === resolvedId) return `export default ${JSON.stringify(subject)};`;
		},
	};
}
