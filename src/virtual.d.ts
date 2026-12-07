declare module 'virtual:csp/subject' {
	const subject: {
		slug: string;
		name: { es: string; en: string };
		description: { es: string; en: string };
		sections: readonly string[];
		repository: string;
		teamAnchor: string;
	};
	export default subject;
}
