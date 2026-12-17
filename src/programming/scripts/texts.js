// @ts-check
/** Los textos del intérprete, en el idioma de la página: solo se descarga el que hace falta. @type {Promise<Record<string, string>> | undefined} */
let loading;
/** @returns {Promise<Record<string, string>>} */
export const loadTexts = () =>
	(loading ??= (document.documentElement.lang.startsWith('en') ? import('../i18n/en.json') : import('../i18n/es.json')).then((module) => module.default));
