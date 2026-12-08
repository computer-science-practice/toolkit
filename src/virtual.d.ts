declare module 'virtual:csp/subject' {
	const subject: {
		slug: string;
		name: { es: string; en: string };
		description: { es: string; en: string };
		hasHeaderControls: boolean;
		sections: readonly string[];
		repository: string;
		teamAnchor: string;
	};
	export default subject;
}

declare module 'virtual:csp/header-controls' {
	const HeaderControls: (props: Record<string, unknown>) => unknown;
	export default HeaderControls;
}
