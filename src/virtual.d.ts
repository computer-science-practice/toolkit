declare module 'virtual:csp/subject' {
	const subject: {
		slug: string;
		name: { es: string; en: string };
		authors: string[];
		sections: readonly string[];
		repository: string;
	};
	export default subject;
}
