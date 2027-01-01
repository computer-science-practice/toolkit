declare module 'virtual:csp/subject' {
	const subject: {
		slug: string;
		name: { es: string; en: string };
		description: { es: string; en: string };
		icon?: string;
		hasHeaderControls: boolean;
		calculator: boolean;
		notInExams: string[];
		notInQuick: string[];
		/** Preguntas de escribir al final de cada examen, que no cuentan para la nota. */
		openInExams: number;
		sections: readonly string[];
		parts: { label: { es: string; en: string }; topics: number[] }[];
		repository: string;
		teamAnchor: string;
	};
	export default subject;
}

declare module 'virtual:csp/header-controls' {
	const HeaderControls: (props: Record<string, unknown>) => unknown;
	export default HeaderControls;
}

declare module 'virtual:csp/exercise-types' {
	const types: Record<string, (props: Record<string, unknown>) => unknown>;
	export default types;
}

declare module 'virtual:csp/figures' {
	/** HTML de la figura de un ejercicio (`where` dice de dónde sale, para los errores). */
	const figure: (spec: unknown, options: { lang: 'es' | 'en'; where: string }) => string;
	export default figure;
}
