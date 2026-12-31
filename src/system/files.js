// @ts-check
// El disco inventado de la terminal (`shell.js`): un árbol de inodos con permisos, dueño, enlaces y fechas, todo en memoria.

/** @typedef {{ type: 'f' | 'd' | 'l'; mode: number; user: string; group: string; time: number; ino: number; links: number; data: string; entries: Map<string, Node> }} Node */

export const HOME = '/home/ana';
export const USER = 'ana';
export const GROUP = 'radio';
/** La fecha de lo que se crea (los archivos de partida son un poco más antiguos). */
export const NOW = Date.UTC(2026, 9, 5, 10, 30) / 1000;

/** Un fallo de una llamada al sistema, con el texto que da Linux. */
export class SystemError extends Error {
	/** @param {string} code */
	constructor(code) {
		super(/** @type {Record<string, string>} */ (ERRORS)[code] ?? code);
		this.code = code;
	}
}
const ERRORS = {
	ENOENT: 'No such file or directory',
	EACCES: 'Permission denied',
	EPERM: 'Operation not permitted',
	EEXIST: 'File exists',
	ENOTDIR: 'Not a directory',
	EISDIR: 'Is a directory',
	ENOTEMPTY: 'Directory not empty',
	ELOOP: 'Too many levels of symbolic links',
};

const LETTERS = 'rwxrwxrwx';
/** 0o644 → rw-r--r--, con s, S, t y T para los bits especiales. @param {number} mode */
export function letters(mode) {
	const bits = [...LETTERS].map((l, i) => (mode & (1 << (8 - i)) ? l : '-'));
	for (const [bit, at, on, off] of /** @type {[number, number, string, string][]} */ ([[0o4000, 2, 's', 'S'], [0o2000, 5, 's', 'S'], [0o1000, 8, 't', 'T']])) if (mode & bit) bits[at] = bits[at] === 'x' ? on : off;
	return bits.join('');
}

/** Los bytes de un texto. */
export const bytes = (/** @type {string} */ text) => new TextEncoder().encode(text).length;

export class Files {
	constructor() {
		this.next = 2;
		this.clock = NOW;
		this.umask = 0o022;
		this.root = this.node('d', 0o755);
		this.root.links = 2;
	}

	/** @param {Node['type']} type @param {number} mode @param {string} [user] @returns {Node} */
	node(type, mode, user = USER) {
		return { type, mode, user, group: user === USER ? GROUP : user, time: this.clock, ino: this.next++, links: type === 'd' ? 2 : 1, data: '', entries: new Map() };
	}

	/** Una copia entera, para ejecutar sin tocar el original. */
	clone() {
		const copy = new Files();
		Object.assign(copy, { next: this.next, clock: this.clock, umask: this.umask });
		const seen = new Map();
		const walk = (/** @type {Node} */ n) => {
			if (seen.has(n)) return seen.get(n);
			const m = { ...n, entries: new Map() };
			seen.set(n, m);
			for (const [name, child] of n.entries) m.entries.set(name, walk(child));
			return m;
		};
		copy.root = walk(this.root);
		return copy;
	}

	/** ¿Puede el usuario? `want`: 4 leer, 2 escribir, 1 ejecutar o atravesar. @param {Node} n @param {number} want */
	can(n, want) {
		const shift = n.user === USER ? 6 : n.group === GROUP ? 3 : 0;
		return ((n.mode >> shift) & want) === want;
	}

	/** @param {string} path @param {string} cwd */
	split(path, cwd) {
		return `${path.startsWith('/') ? '' : cwd}/${path}`.split('/').filter((p) => p && p !== '.');
	}

	/**
	 * El inodo de una ruta y la carpeta que lo contiene. `follow`: si el último es un enlace simbólico, se sigue.
	 * @param {string} path @param {string} cwd
	 * @returns {{ node: Node | undefined; parent: Node; name: string; real: string[] }}
	 */
	find(path, cwd, follow = true, depth = 0) {
		if (path === '') throw new SystemError('ENOENT');
		if (depth > 40) throw new SystemError('ELOOP');
		/** @type {Node[]} */
		const trail = [this.root];
		/** @type {string[]} */
		const real = [];
		const parts = this.split(path, cwd);
		let node = /** @type {Node | undefined} */ (this.root);
		for (let i = 0; i < parts.length; i++) {
			const here = trail[trail.length - 1];
			if (parts[i] === '..') {
				if (trail.length > 1) trail.pop(), real.pop();
				node = trail[trail.length - 1];
				continue;
			}
			if (here.type !== 'd') throw new SystemError('ENOTDIR');
			if (!this.can(here, 1)) throw new SystemError('EACCES');
			node = here.entries.get(parts[i]);
			const last = i === parts.length - 1;
			if (!node) {
				if (!last) throw new SystemError('ENOENT');
				return { node: undefined, parent: here, name: parts[i], real: [...real, parts[i]] };
			}
			if (node.type === 'l' && (!last || follow || path.endsWith('/'))) return this.find([node.data, ...parts.slice(i + 1)].join('/'), `/${real.join('/')}`, follow, depth + 1);
			if (!last && node.type !== 'd') throw new SystemError('ENOTDIR');
			trail.push(node);
			real.push(parts[i]);
		}
		if (path.endsWith('/') && node?.type !== 'd') throw new SystemError('ENOTDIR');
		return { node, parent: trail[trail.length - 2] ?? this.root, name: real[real.length - 1] ?? '/', real };
	}

	/** El inodo, que tiene que existir. @param {string} path @param {string} cwd */
	get(path, cwd, follow = true) {
		const { node } = this.find(path, cwd, follow);
		if (!node) throw new SystemError('ENOENT');
		return node;
	}

	/** @param {Node} parent @param {string} name @param {Node} node */
	link(parent, name, node) {
		if (!this.can(parent, 3)) throw new SystemError('EACCES');
		parent.entries.set(name, node);
		parent.time = this.clock;
		if (node.type === 'd') parent.links++;
	}

	/** @param {Node} parent @param {string} name */
	unlink(parent, name) {
		if (!this.can(parent, 3)) throw new SystemError('EACCES');
		const node = /** @type {Node} */ (parent.entries.get(name));
		parent.entries.delete(name);
		parent.time = this.clock;
		if (node.type === 'd') parent.links--;
		else node.links--;
	}

	/** @param {string} path @param {string} cwd */
	read(path, cwd) {
		const node = this.get(path, cwd);
		if (node.type === 'd') throw new SystemError('EISDIR');
		if (!this.can(node, 4)) throw new SystemError('EACCES');
		return node.data;
	}

	/** Abre para escribir, creándolo si no está. @param {string} path @param {string} cwd @param {boolean} append */
	open(path, cwd, append) {
		const at = this.find(path, cwd);
		let node = at.node;
		if (!node) {
			node = this.node('f', 0o666 & ~this.umask);
			this.link(at.parent, at.name, node);
		} else if (node.type === 'd') throw new SystemError('EISDIR');
		else if (!this.can(node, 2)) throw new SystemError('EACCES');
		if (!append) node.data = '';
		node.time = this.clock;
		return node;
	}

	/** @param {string} path @param {string} cwd */
	mkdir(path, cwd, mode = 0o777 & ~this.umask) {
		const at = this.find(path.replace(/(.)\/+$/, '$1'), cwd, false);
		if (at.node) throw new SystemError('EEXIST');
		const node = this.node('d', mode);
		this.link(at.parent, at.name, node);
		return node;
	}

	/**
	 * Los archivos de partida: `{ 'musica/lista.txt': 'uno\n', 'copias/': '', 'ultima': '-> musica/lista.txt', 'nota.txt 600': … }`.
	 * Las rutas son relativas a la carpeta de Ana; el modo, en octal, va detrás de un espacio.
	 * @param {Record<string, string>} tree
	 */
	fill(tree) {
		const umask = this.umask;
		this.umask = 0;
		const modes = [];
		let k = 0;
		for (const [key, data] of Object.entries(tree)) {
			const [, path, mode] = /** @type {RegExpExecArray} */ (/^(.*?)(?: ([0-7]{3,4}))?$/.exec(key));
			const full = path.startsWith('/') ? path : `${HOME}/${path}`;
			this.clock = NOW - 86400 * 3 + 60 * k++;
			const parts = full.split('/').filter(Boolean);
			for (let i = 1; i < parts.length; i++) if (!this.find(`/${parts.slice(0, i).join('/')}`, '/').node) this.mkdir(`/${parts.slice(0, i).join('/')}`, '/', 0o755);
			let node;
			if (full.endsWith('/')) node = this.find(full.slice(0, -1), '/').node ?? this.mkdir(full.slice(0, -1), '/', 0o755);
			else if (data.startsWith('-> ')) {
				const at = this.find(full, '/', false);
				node = this.node('l', 0o777);
				node.data = data.slice(3);
				this.link(at.parent, at.name, node);
			} else {
				node = this.open(full, '/', false);
				node.data = data;
				node.mode = 0o644;
			}
			if (mode) modes.push(() => (node.mode = parseInt(mode, 8)));
		}
		for (const set of modes) set();
		this.umask = umask;
		this.clock = NOW;
		return this;
	}

	/** Todo lo que hay bajo una carpeta, para comparar dos discos: ruta → tipo, permisos y contenido. */
	snapshot(path = HOME) {
		/** @type {Record<string, string>} */
		const all = {};
		const hard = new Map();
		const walk = (/** @type {Node} */ n, /** @type {string} */ at) => {
			for (const [name, m] of [...n.entries].sort(([a], [b]) => (a < b ? -1 : 1))) {
				const p = at ? `${at}/${name}` : name;
				let twin = '';
				if (m.type === 'f' && m.links > 1) {
					twin = hard.get(m) ?? '';
					if (!twin) hard.set(m, p);
				}
				all[p] = `${m.type}${m.type === 'l' ? '' : (m.mode & 0o7777).toString(8)}${twin ? ` = ${twin}` : ''}${m.type === 'd' ? '' : `\n${m.data}`}`;
				if (m.type === 'd') walk(m, p);
			}
		};
		walk(this.get(path, '/'), '');
		return all;
	}
}

/** Un disco recién hecho, con la carpeta de Ana y los archivos que se digan. @param {Record<string, string>} [tree] */
export function newFiles(tree = {}) {
	const files = new Files();
	for (const [path, mode] of /** @type {[string, number][]} */ ([['/home', 0o755], ['/tmp', 0o1777], ['/etc', 0o755], ['/dev', 0o755]])) files.mkdir(path, '/', mode);
	files.mkdir(HOME, '/', 0o755);
	for (const path of ['/etc/passwd', '/etc/shadow', '/dev/null']) files.open(path, '/', false);
	files.get('/etc/passwd', '/').data = 'root:x:0:0:root:/root:/bin/bash\nana:x:1000:1000:Ana:/home/ana:/bin/bash\nleo:x:1001:1000:Leo:/home/leo:/bin/bash\n';
	files.get('/etc/shadow', '/').mode = 0o640;
	files.get('/dev/null', '/').mode = 0o666;
	for (const path of ['/', '/home', '/tmp', '/etc', '/dev', '/etc/passwd', '/etc/shadow', '/dev/null']) Object.assign(files.get(path, '/'), { user: 'root', group: 'root' });
	return files.fill(tree);
}
