// @ts-check
// Los programas de las páginas: cada asignatura tiene los suyos en `src/programs/`, en `<nombre>.pseudo`,
// `<nombre>.c` y, si leen datos, `<nombre>.in`, con varios casos separados por `---`. Si cambian con el idioma,
// `<nombre>.es.c` y `<nombre>.en.c`.

/** @type {Record<string, string>} */
// @ts-ignore: `import.meta.glob` es de Vite, que solo lo reconoce escrito tal cual.
const files = import.meta.glob('/src/programs/**/*.{pseudo,c,in}', { query: '?raw', import: 'default', eager: true });

/**
 * El archivo de un programa, en el idioma de la página si lo hay.
 * @param {string} name `tema-5/media` @param {'pseudo' | 'c' | 'in'} extension @param {'es' | 'en'} lang
 * @returns {string | undefined}
 */
export const programFile = (name, extension, lang) => files[`/src/programs/${name}.${lang}.${extension}`] ?? files[`/src/programs/${name}.${extension}`];

/** Lo que lee un programa: si hay varios casos para las pruebas, el primero. @param {string} name @param {'es' | 'en'} lang */
export const programInput = (name, lang) => programFile(name, 'in', lang)?.split('---\n')[0];
