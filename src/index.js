// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import en from './i18n/en.json' with { type: 'json' };
import es from './i18n/es.json' with { type: 'json' };
import { conceptLinksIntegration } from './concepts/markdown.js';
import { EXERCISE_FRAGMENTS } from './exercises/schema.js';
import { SEARCH_PAGE } from './concepts/search.js';
import programmingEn from './programming/i18n/en.json' with { type: 'json' };
import programmingEs from './programming/i18n/es.json' with { type: 'json' };
import { mathIntegration } from './math/index.js';
import sqlEn from './sql/i18n/en.json' with { type: 'json' };
import sqlEs from './sql/i18n/es.json' with { type: 'json' };
import aiEn from './ai/i18n/en.json' with { type: 'json' };
import aiEs from './ai/i18n/es.json' with { type: 'json' };
import architectureEn from './architecture/i18n/en.json' with { type: 'json' };
import architectureEs from './architecture/i18n/es.json' with { type: 'json' };
import hciEn from './hci/i18n/en.json' with { type: 'json' };
import hciEs from './hci/i18n/es.json' with { type: 'json' };
import systemEn from './system/i18n/en.json' with { type: 'json' };
import systemEs from './system/i18n/es.json' with { type: 'json' };
import digitalEn from './digital/i18n/en.json' with { type: 'json' };
import digitalEs from './digital/i18n/es.json' with { type: 'json' };
import physicsEn from './physics/i18n/en.json' with { type: 'json' };
import physicsEs from './physics/i18n/es.json' with { type: 'json' };
import writingEn from './writing/i18n/en.json' with { type: 'json' };
import writingEs from './writing/i18n/es.json' with { type: 'json' };
import { pageItem, sectionItems } from './sidebar.js';
import { CONCEPT_INDEX, GITHUB_ORG, PAGE_SECTIONS, PROJECT_NAME, SECTIONS, SITE, SUBJECT_MANIFEST, TEAM_ANCHOR } from './project.js';

export * from './project.js';

/** Idiomas: español en la raíz (referencia) e inglés en /en/. */
export const LOCALES = {
	root: { label: 'Español', lang: 'es' },
	en: { label: 'English', lang: 'en' },
};

const SUBJECT_MODULE_ID = 'virtual:csp/subject';
const HEADER_CONTROLS_ID = 'virtual:csp/header-controls';
const EXERCISE_TYPES_ID = 'virtual:csp/exercise-types';
const FIGURES_ID = 'virtual:csp/figures';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const PROGRAMMING_PATH = '@computer-science-practice/toolkit/programming';
/** Lo que añade la opción `programming`. */
const PROGRAMMING = {
	exerciseTypes: {
		salida: `${PROGRAMMING_PATH}/components/exercises/Output.astro`,
		completar: `${PROGRAMMING_PATH}/components/exercises/Gaps.astro`,
		corregir: `${PROGRAMMING_PATH}/components/exercises/Program.astro`,
		escribir: `${PROGRAMMING_PATH}/components/exercises/Program.astro`,
	},
	notInExams: ['escribir'],
	figures: `${PROGRAMMING_PATH}/figures/index.js`,
};

/** Lo que añade la opción `sql`. */
const SQL_TYPE = '@computer-science-practice/toolkit/sql/Sql.astro';

const DIGITAL_PATH = '@computer-science-practice/toolkit/digital';
/** Lo que añade la opción `digital`. */
const DIGITAL = {
	exerciseTypes: {
		numero: `${DIGITAL_PATH}/components/Number.astro`,
		funcion: `${DIGITAL_PATH}/components/Function.astro`,
		tabla: `${DIGITAL_PATH}/components/Table.astro`,
		calculo: '@computer-science-practice/toolkit/ai/components/Values.astro',
		ensamblador: `${DIGITAL_PATH}/components/Assembly.astro`,
		codigo: `${DIGITAL_PATH}/components/Code.astro`,
		'completar-codigo': `${DIGITAL_PATH}/components/CodeGaps.astro`,
	},
	// Escribir un programa lleva demasiado tiempo para un examen o para la práctica rápida.
	slow: ['ensamblador', 'codigo'],
};

const SYSTEM_PATH = '@computer-science-practice/toolkit/system';
/** Lo que añade la opción `system`, además de los números, las tablas y los huecos de `digital`. */
const SYSTEM = {
	exerciseTypes: {
		orden: `${SYSTEM_PATH}/components/Command.astro`,
		muestra: `${SYSTEM_PATH}/components/Output.astro`,
		ordenar: '@computer-science-practice/toolkit/architecture/components/Order.astro',
	},
	figures: '@computer-science-practice/toolkit/figures/redes/figure.js',
};

const PHYSICS_PATH = '@computer-science-practice/toolkit/physics';
/** Lo que añade la opción `physics`. */
const PHYSICS = {
	exerciseTypes: {
		magnitud: `${PHYSICS_PATH}/components/Quantity.astro`,
		circuito: `${PHYSICS_PATH}/components/Quantity.astro`,
	},
	figures: `${PHYSICS_PATH}/figures/figure.js`,
};

const AI_PATH = '@computer-science-practice/toolkit/ai';
/** Lo que añade la opción `ai`. */
const AI = {
	exerciseTypes: {
		tabla: `${DIGITAL_PATH}/components/Table.astro`,
		calculo: `${AI_PATH}/components/Values.astro`,
		'arbol-juego': `${AI_PATH}/components/GameTree.astro`,
	},
	figures: `${AI_PATH}/figures/figure.js`,
};

const ARCHITECTURE_PATH = '@computer-science-practice/toolkit/architecture';
/** Lo que añade la opción `architecture`. */
const ARCHITECTURE = {
	exerciseTypes: {
		clasificar: `${ARCHITECTURE_PATH}/components/Classify.astro`,
		ordenar: `${ARCHITECTURE_PATH}/components/Order.astro`,
	},
	figures: `${ARCHITECTURE_PATH}/figures/figure.js`,
};

const HCI_PATH = '@computer-science-practice/toolkit/hci';
/** Lo que añade la opción `hci`, además de los ejercicios y las figuras de `architecture`, que activa. */
const HCI = {
	exerciseTypes: { 'encontrar-fallos': `${HCI_PATH}/components/Faults.astro` },
	// En los exámenes, dos preguntas de escribir al final, que no cuentan para la nota.
	openInExams: 2,
};

const WRITING_PATH = '@computer-science-practice/toolkit/writing';

/**
 * @typedef {object} SubjectOptions
 * @property {string} slug Nombre del repositorio: español, minúsculas, sin tildes y con guiones.
 * @property {{ es: string; en: string }} name Nombre de la asignatura en los dos idiomas.
 * @property {{ es: string; en: string }} description Descripción corta en los dos idiomas, para la portada.
 * @property {string} [headerControls] Componente propio de la asignatura para el encabezado (y el
 *   menú móvil), con la ruta desde la raíz del proyecto: p. ej. `./src/components/HeaderControls.astro`.
 * @property {Record<string, string>} [exerciseTypes] Tipos de ejercicio propios de la asignatura:
 *   para cada `tipo`, el componente de su respuesta, con la ruta desde la raíz del proyecto
 *   (p. ej. `{ formalizacion: './src/components/exercises/Formalization.astro' }`) o dentro de un
 *   paquete (`@computer-science-practice/toolkit/components/exercises/MathAnswer.astro`).
 * @property {string[]} [notInExams] Tipos de ejercicio que no salen en los exámenes (ni en los de tema ni en
 *   el final), p. ej. porque llevan demasiado tiempo. En la práctica salen igual.
 * @property {string} [figures] Módulo de la asignatura que dibuja las figuras de los ejercicios (el
 *   campo `figura` del enunciado y de las opciones de test), con la ruta desde la raíz del proyecto
 *   o dentro de un paquete: su `export default (figura, { lang, where }) => html` devuelve el HTML de la figura.
 * @property {boolean} [calculator] Calculadora científica en las páginas de ejercicios y exámenes
 *   (un botón flotante la abre). Desactivada si no se dice.
 * @property {boolean} [programming] Asignatura de programación: los tipos de ejercicio con programas (`salida`,
 *   `completar`, `corregir` y `escribir`, que no sale en los exámenes), sus figuras y los textos del intérprete.
 *   Los componentes de las páginas están en `programming/components/` y los programas, en `src/programs/`.
 * @property {boolean} [sql] El tipo de ejercicio `sql`: escribir SQL, que se ejecuta con PostgreSQL en el navegador
 *   (`@electric-sql/pglite`, que instala la asignatura). No sale en los exámenes.
 * @property {boolean} [writing] El tipo de ejercicio `redactar`: escribir un texto, revisarlo con unos criterios y copiarlo
 *   para que lo corrija una IA. No sale en los exámenes ni en la práctica rápida. También pone las figuras `{ texto: … }` y
 *   su estilo, que usa el componente `writing/Texto.astro`.
 * @property {boolean} [digital] Asignatura de circuitos y computadores: los tipos de ejercicio `numero`, `calculo`, `funcion`, `tabla`,
 *   `completar-codigo`, `ensamblador` y `codigo` (estos dos no salen en los exámenes ni en la práctica rápida), y los simuladores
 *   del procesador inventado (`digital/components/Simulator.astro`) y de x86-64 (`digital/components/X86.astro`). Las figuras son diagramas (`figures/uml/figure.js` o `figures/redes/figure.js`).
 * @property {boolean} [physics] Asignatura de física: los tipos de ejercicio `magnitud` (un número con su unidad) y `circuito`
 *   (varios a la vez), y las figuras de circuitos eléctricos, campos, rayos, ondas y semiconductores, además de las gráficas.
 * @property {boolean} [ai] Asignatura de inteligencia artificial: los tipos de ejercicio `tabla` (seguir un algoritmo), `calculo` (uno o
 *   varios números) y `arbol-juego` (minimax y poda alfa-beta), y las figuras de árboles, tableros, redes y mapas.
 * @property {boolean} [architecture] Asignatura de arquitectura de software: los tipos de ejercicio `clasificar` y `ordenar`, el de escribir para
 *   justificar una decisión (activa `writing`), y las figuras de mapas de arquitectura, hexágonos y publicación.
 * @property {boolean} [hci] Asignatura de interacción persona-ordenador: el tipo de ejercicio `encontrar-fallos` (en una pantalla dibujada), además de
 *   los de `architecture`, que activa; las figuras de pantallas y recorridos, y las páginas de herramientas (`hci/components/`). Los de escribir salen
 *   marcados "Sin nota", y los exámenes llevan dos al final, que no cuentan para la nota.
 * @property {boolean} [system] Asignatura de sistemas operativos: los tipos de ejercicio `orden` (escribir una orden o un guion de shell, que se
 *   ejecuta en la página), `muestra` y `ordenar`, además de los de `digital`, que activa. La terminal es `system/components/Terminal.astro`.
 * @property {Record<string, { es: string; en: string }>} [sectionNames] Otro nombre en el menú para una sección (p. ej. `{ tablas:
 *   { es: 'Tablas', en: 'Tables' } }`).
 * @property {import('./sidebar.js').SubjectPart[]} [parts] Bloques en que se agrupan los temas en
 *   el menú (p. ej. "Lógica de enunciados" y "Lógica de predicados"). Las páginas `tema-<n>` de cada sección se reparten por
 *   bloques sin cambiar sus direcciones; las secciones sin temas no cambian.
 * @property {Partial<import('@astrojs/starlight/types').StarlightUserConfig>} [starlight]
 *   Opciones libres de Starlight (p. ej. `customCss`). Las partes fijas no se pueden cambiar.
 * @property {import('astro').AstroUserConfig} [astro] Opciones libres de Astro.
 */

/**
 * Configuración completa de una asignatura: la usa su `astro.config.mjs`.
 * @param {SubjectOptions} options
 */
export function defineSubject({ slug, name, description, headerControls, exerciseTypes = {}, notInExams = [], figures, calculator = false, programming = false, sql = false, writing = false, digital = false, physics = false, ai = false, architecture = false, system = false, hci = false, sectionNames = {}, parts = [], starlight: free = {}, astro = {} }) {
	if (programming) {
		exerciseTypes = { ...PROGRAMMING.exerciseTypes, ...exerciseTypes };
		notInExams = [...PROGRAMMING.notInExams, ...notInExams];
		figures ??= PROGRAMMING.figures;
	}
	if (sql) {
		exerciseTypes = { sql: SQL_TYPE, ...exerciseTypes };
		// Hay que pulsar "Ejecutar", y descarga PostgreSQL.
		notInExams = ['sql', ...notInExams];
	}
	if (hci) {
		architecture = true;
		exerciseTypes = { ...HCI.exerciseTypes, ...exerciseTypes };
	}
	if (architecture) {
		exerciseTypes = { ...ARCHITECTURE.exerciseTypes, ...exerciseTypes };
		figures ??= ARCHITECTURE.figures;
		writing = true;
	}
	if (writing) {
		exerciseTypes = { redactar: `${WRITING_PATH}/Writing.astro`, ...exerciseTypes };
		notInExams = ['redactar', ...notInExams];
		figures ??= `${WRITING_PATH}/figure.js`;
	}
	if (system) {
		digital = true;
		exerciseTypes = { ...SYSTEM.exerciseTypes, ...exerciseTypes };
		figures ??= SYSTEM.figures;
	}
	if (digital) {
		exerciseTypes = { ...DIGITAL.exerciseTypes, ...exerciseTypes };
		notInExams = [...DIGITAL.slow, ...notInExams];
	}
	if (physics) {
		exerciseTypes = { ...PHYSICS.exerciseTypes, ...exerciseTypes };
		figures ??= PHYSICS.figures;
	}
	if (ai) {
		exerciseTypes = { ...AI.exerciseTypes, ...exerciseTypes };
		figures ??= AI.figures;
	}
	if (!SLUG_PATTERN.test(slug)) {
		throw new Error(`slug "${slug}" no válido: minúsculas, sin tildes y con guiones.`);
	}
	if (!name?.es || !name?.en) {
		throw new Error('name necesita el nombre de la asignatura en español (es) e inglés (en).');
	}
	if (!description?.es || !description?.en) {
		throw new Error('description necesita una descripción corta en español (es) e inglés (en).');
	}
	for (const part of parts) {
		if (!part.label?.es || !part.label?.en || !part.topics?.length) {
			throw new Error('Cada bloque de parts necesita label en español (es) e inglés (en) y la lista de topics.');
		}
	}

	// Logo de la asignatura: `public/favicon.svg` (icono de la pestaña y de su tarjeta en la portada)
	// y, si está, `public/apple-touch-icon.png` (180 px, para la pantalla de inicio del móvil).
	const publicDir = resolve(projectRoot(astro.root), 'public');
	const icon = existsSync(resolve(publicDir, 'favicon.svg')) ? 'favicon.svg' : undefined;
	const touchIcon = existsSync(resolve(publicDir, 'apple-touch-icon.png'));

	const subject = { slug, name, description, icon, hasHeaderControls: Boolean(headerControls), calculator, notInExams, notInQuick: [...(writing ? ['redactar'] : []), ...(digital ? DIGITAL.slow : [])], openInExams: hci ? HCI.openInExams : 0, sections: SECTIONS, parts, teamAnchor: TEAM_ANCHOR, repository: `https://github.com/${GITHUB_ORG}/${slug}` };

	return defineConfig({
		...astro,
		site: SITE,
		base: `/${slug}`,
		vite: {
			...astro.vite,
			// PGlite busca sus ficheros al lado del suyo: Vite no tiene que juntarlo.
			...(sql ? { optimizeDeps: { ...astro.vite?.optimizeDeps, exclude: [...(astro.vite?.optimizeDeps?.exclude ?? []), '@electric-sql/pglite'] } } : {}),
			plugins: [...(astro.vite?.plugins ?? []), subjectModule(subject), headerControlsModule(headerControls), exerciseTypesModule(exerciseTypes), figuresModule(figures)],
		},
		integrations: [
			starlight({
				...free,
				title: PROJECT_NAME,
				head: [
					...(free.head ?? []),
					...(touchIcon
						? [{ tag: /** @type {const} */ ('link'), attrs: { rel: 'apple-touch-icon', href: `/${slug}/apple-touch-icon.png` } }]
						: []),
				],
				customCss: [
					'@computer-science-practice/toolkit/styles/motion.css',
					'@computer-science-practice/toolkit/styles/concepts.css',
					'@computer-science-practice/toolkit/styles/math.css',
					...(writing ? ['@computer-science-practice/toolkit/styles/writing.css'] : []),
					...(digital ? ['uml', 'redes', 'digital'].map((sheet) => `@computer-science-practice/toolkit/styles/${sheet}.css`) : []),
					...(system ? ['@computer-science-practice/toolkit/styles/figures.css'] : []),
					...(physics ? ['@computer-science-practice/toolkit/styles/uml.css', '@computer-science-practice/toolkit/styles/figures.css', '@computer-science-practice/toolkit/styles/physics.css'] : []),
					...(ai ? ['uml', 'figures', 'grafos', 'physics', 'ai'].map((sheet) => `@computer-science-practice/toolkit/styles/${sheet}.css`) : []),
					...(architecture ? ['uml', 'redes', 'figures', 'architecture'].map((sheet) => `@computer-science-practice/toolkit/styles/${sheet}.css`) : []),
					...(architecture ? ['codigo', 'figuras'].map((sheet) => `${PROGRAMMING_PATH}/styles/${sheet}.css`) : []),
					...(hci ? ['@computer-science-practice/toolkit/styles/hci.css'] : []),
					...(free.customCss ?? []),
				],
				defaultLocale: 'root',
				locales: LOCALES,
				sidebar: SECTIONS.flatMap((section) => {
					const names = { label: sectionNames[section]?.es ?? es[`csp.section.${section}`], translations: { en: sectionNames[section]?.en ?? en[`csp.section.${section}`] } };
					const docs = resolve(projectRoot(astro.root), 'src/content/docs');
					if (PAGE_SECTIONS.includes(section)) return pageItem(section, names, docs);
					// Plegados: al entrar solo se abre el grupo de la página actual.
					const items = sectionItems(section, parts, docs);
					return items.length > 0 ? [{ ...names, items, collapsed: true }] : [];
				}),
				pagefind: false,
				credits: false,
				components: {
					...free.components,
					Header: '@computer-science-practice/toolkit/components/Header.astro',
					Footer: '@computer-science-practice/toolkit/components/Footer.astro',
					MobileMenuFooter: '@computer-science-practice/toolkit/components/MobileMenuFooter.astro',
				},
				plugins: [...(free.plugins ?? []), translations({ programming, sql, writing, digital, physics, ai, architecture, system, hci })],
			}),
			subjectManifest(),
			conceptPages(),
			searchPage(),
			exerciseFragments(),
			conceptLinksIntegration(slug),
			mathIntegration(),
			straightQuotes(),
			...(astro.integrations ?? []),
		],
	});
}

/**
 * Carpeta raíz del proyecto, como la entiende Astro.
 * @param {string | URL | undefined} root
 */
function projectRoot(root) {
	if (root instanceof URL) return fileURLToPath(root);
	return resolve(process.cwd(), root ?? '.');
}

/**
 * Un módulo de la asignatura (`./src/…`, desde la raíz del proyecto) o de un paquete, tal cual.
 * @param {string} root
 * @param {string} path
 */
function modulePath(root, path) {
	return path.startsWith('.') || path.startsWith('/') ? resolve(root, path) : path;
}

/** Las comillas salen rectas, como se escriben: el procesador de Markdown (Sätteri) las cambiaría por curvas. */
function straightQuotes() {
	return {
		name: 'csp-straight-quotes',
		hooks: {
			/** @param {any} options */
			async 'astro:config:setup'({ config }) {
				const { isSatteriProcessor } = await import('@astrojs/markdown-satteri');
				const processor = config.markdown?.processor;
				if (processor && isSatteriProcessor(processor)) processor.options.features = { ...processor.options.features, smartPunctuation: false };
			},
		},
	};
}

/** Textos de la interfaz del toolkit, disponibles en los componentes con `Astro.locals.t`. @param {{ programming: boolean; sql: boolean; writing: boolean; digital: boolean; physics: boolean; ai: boolean; architecture: boolean; system: boolean; hci: boolean }} options */
function translations({ programming, sql, writing, digital, physics, ai, architecture, system, hci }) {
	return {
		name: '@computer-science-practice/toolkit',
		hooks: {
			'i18n:setup'(/** @type {any} */ { injectTranslations }) {
				injectTranslations({
					es: { ...es, ...(programming ? programmingEs : {}), ...(sql ? sqlEs : {}), ...(writing ? writingEs : {}), ...(digital || ai ? digitalEs : {}), ...(physics ? physicsEs : {}), ...(digital || ai ? aiEs : {}), ...(architecture || system ? architectureEs : {}), ...(system ? systemEs : {}), ...(hci ? hciEs : {}) },
					en: { ...en, ...(programming ? programmingEn : {}), ...(sql ? sqlEn : {}), ...(writing ? writingEn : {}), ...(digital || ai ? digitalEn : {}), ...(physics ? physicsEn : {}), ...(digital || ai ? aiEn : {}), ...(architecture || system ? architectureEn : {}), ...(system ? systemEn : {}), ...(hci ? hciEn : {}) },
				});
			},
			'config:setup'() {},
		},
	};
}

/**
 * Publica la ficha de la asignatura (`subject.json`) para la portada, y la lista de sus conceptos
 * (`conceptos.json`) para el buscador.
 */
function subjectManifest() {
	return {
		name: 'csp-subject-manifest',
		hooks: {
			'astro:config:setup'(/** @type {any} */ { injectRoute }) {
				injectRoute({
					pattern: `/${SUBJECT_MANIFEST}`,
					entrypoint: '@computer-science-practice/toolkit/routes/subject.json.js',
				});
				injectRoute({
					pattern: `/${CONCEPT_INDEX}`,
					entrypoint: '@computer-science-practice/toolkit/routes/concepts.json.js',
				});
			},
		},
	};
}

/** Página de cada ficha de concepto, en los dos idiomas: /conceptos/<id>/ y /en/conceptos/<id>/. */
function conceptPages() {
	return {
		name: 'csp-concept-pages',
		hooks: {
			'astro:config:setup'(/** @type {any} */ { injectRoute }) {
				injectRoute({
					pattern: '/[...lang]/conceptos/[concepto]',
					entrypoint: '@computer-science-practice/toolkit/routes/concept.astro',
				});
			},
		},
	};
}

/** Página de resultados del buscador de conceptos, en los dos idiomas: /buscar/ y /en/buscar/. */
function searchPage() {
	return {
		name: 'csp-search-page',
		hooks: {
			'astro:config:setup'(/** @type {any} */ { injectRoute }) {
				injectRoute({
					pattern: `/[...lang]/${SEARCH_PAGE}`,
					entrypoint: '@computer-science-practice/toolkit/routes/search.astro',
				});
			},
		},
	};
}

/**
 * Cada ejercicio suelto (/_ejercicios/<tema>/<nombre>/), para que el examen traiga solo las
 * preguntas que salen. No son páginas para leer: se quitan del mapa del sitio, igual que la página
 * de resultados del buscador, que sin búsqueda está vacía. El mapa lo hace una
 * integración que Starlight añade al final; la que lo limpia se añade aquí, detrás de ella.
 */
function exerciseFragments() {
	return {
		name: 'csp-exercise-fragments',
		hooks: {
			'astro:config:setup'(/** @type {any} */ { injectRoute, updateConfig }) {
				injectRoute({
					pattern: `/[...lang]/${EXERCISE_FRAGMENTS}/[tema]/[nombre]`,
					entrypoint: '@computer-science-practice/toolkit/routes/exercise.astro',
				});
				updateConfig({
					integrations: [
						{
							name: 'csp-exercise-fragments-sitemap',
							hooks: {
								'astro:build:done'(/** @type {{ dir: URL }} */ { dir }) {
									const folder = fileURLToPath(dir);
									const fragment = new RegExp(`<url><loc>[^<]*/(?:${EXERCISE_FRAGMENTS}/[^<]*|${SEARCH_PAGE}/)</loc>.*?</url>`, 'g');
									for (const name of readdirSync(folder)) {
										if (!/^sitemap-\d+\.xml$/.test(name)) continue;
										const path = resolve(folder, name);
										writeFileSync(path, readFileSync(path, 'utf8').replace(fragment, ''));
									}
								},
							},
						},
					],
				});
			},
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

/**
 * Módulo virtual con los componentes de los tipos de ejercicio propios de la asignatura.
 * @param {Record<string, string>} types
 */
function exerciseTypesModule(types) {
	const resolved = `\0${EXERCISE_TYPES_ID}`;
	let root = process.cwd();
	return {
		name: 'csp-exercise-types',
		/** @param {{ root: string }} config */
		configResolved(config) {
			root = config.root;
		},
		/** @param {string} id */
		resolveId(id) {
			if (id === EXERCISE_TYPES_ID) return resolved;
		},
		/** @param {string} id */
		load(id) {
			if (id !== resolved) return;
			const entries = Object.entries(types);
			const imports = entries.map(([, path], i) => `import T${i} from ${JSON.stringify(modulePath(root, path))};`);
			const map = entries.map(([type], i) => `${JSON.stringify(type)}: T${i}`);
			return `${imports.join('\n')}\nexport default { ${map.join(', ')} };`;
		},
	};
}

/**
 * Módulo virtual con la función que dibuja las figuras de los ejercicios. Si la asignatura no
 * tiene, una que avisa de que un ejercicio usa una figura que nadie sabe dibujar.
 * @param {string | undefined} path Ruta desde la raíz del proyecto.
 */
function figuresModule(path) {
	const resolved = `\0${FIGURES_ID}`;
	let root = process.cwd();
	return {
		name: 'csp-figures',
		/** @param {{ root: string }} config */
		configResolved(config) {
			root = config.root;
		},
		/** @param {string} id */
		resolveId(id) {
			if (id === FIGURES_ID) return resolved;
		},
		/** @param {string} id */
		load(id) {
			if (id !== resolved) return;
			if (path) return `export { default } from ${JSON.stringify(modulePath(root, path))};`;
			return `export default (_figure, { where }) => { throw new Error(\`\${where}: hay una figura, pero la asignatura no dice cómo dibujarlas (opción figures).\`); };`;
		},
	};
}

/**
 * Módulo virtual con los controles propios de la asignatura para el encabezado. Si no tiene,
 * un componente vacío.
 * @param {string | undefined} path Ruta desde la raíz del proyecto.
 */
function headerControlsModule(path) {
	let root = process.cwd();
	const empty = fileURLToPath(new URL('./components/NoHeaderControls.astro', import.meta.url));
	return {
		name: 'csp-header-controls',
		/** @param {{ root: string }} config */
		configResolved(config) {
			root = config.root;
		},
		/** @param {string} id */
		resolveId(id) {
			if (id === HEADER_CONTROLS_ID) return path ? resolve(root, path) : empty;
		},
	};
}
