/**
 * Guards the properties that make this package publishable and verifiable,
 * rather than the behaviour of the node. These are the things an n8n
 * verification reviewer checks, and the things a careless edit would quietly
 * break.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CREDENTIALS_NAME } from '../nodes/shared/Config';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const read = (path: string) => readFileSync(path, 'utf8');

const manifest = readJson(join(ROOT, 'package.json'));
/** `invoice-parser` for `@sharpapi/n8n-nodes-invoice-parser`. */
const slug = String(manifest.name).replace(/^@sharpapi\/n8n-nodes-/, '');

const nodeClasses = readdirSync(join(ROOT, 'nodes')).filter((entry) => entry !== 'shared');
const nodeClass = nodeClasses[0];
const nodeDir = join(ROOT, 'nodes', nodeClass);
const source = read(join(nodeDir, `${nodeClass}.node.ts`));
const codex = readJson(join(nodeDir, `${nodeClass}.node.json`));

const credentialsDir = join(ROOT, 'credentials');
/** Named after the node, so no two SharpAPI packages define the same credential type. */
const credentialClass = `${nodeClass}Api`;
const credentialSource = read(join(credentialsDir, `${credentialClass}.credentials.ts`));
const credentialName = credentialSource.match(/\bname = '([^']+)'/)?.[1];

/** Asserts a file declares a themed icon pair and that both files sit beside it. */
function expectThemedIcon(declaring: string, dir: string, label: string) {
	const declared = declaring.match(
		/icon(?:: Icon)?\s*[:=]\s*\{ light: 'file:([^']+)', dark: 'file:([^']+)' \}/,
	);

	expect(declared, `${label} does not declare a themed icon`).not.toBeNull();

	const [, light, dark] = declared as RegExpMatchArray;
	expect(light).not.toBe(dark); // n8n rejects light and dark pointing at one file
	expect(readdirSync(dir)).toContain(light);
	expect(readdirSync(dir)).toContain(dark);
}

/** Asserts every SVG in a directory has a square viewBox, so n8n does not distort it. */
function expectSquareSvgs(dir: string) {
	const svgs = readdirSync(dir).filter((file) => file.endsWith('.svg'));
	expect(svgs.length).toBeGreaterThan(0);

	for (const svg of svgs) {
		const viewBox = read(join(dir, svg)).match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
		expect(viewBox, `${svg} has no viewBox`).not.toBeNull();
		expect(viewBox?.[1], `${svg} is not square`).toBe(viewBox?.[2]);
	}
}

it('ships exactly one regular node, as n8n verification requires', () => {
	expect(nodeClasses).toHaveLength(1);
	expect(manifest.n8n.nodes).toEqual([`dist/nodes/${nodeClass}/${nodeClass}.node.js`]);
});

it('is an MIT licensed community package', () => {
	expect(manifest.keywords).toContain('n8n-community-node-package');
	expect(manifest.license).toBe('MIT');
	expect(manifest.private).toBeUndefined();
});

it('declares no runtime dependencies', () => {
	expect(manifest.dependencies ?? {}).toEqual({});
});

it('keeps n8n-workflow as a peer dependency only', () => {
	expect(manifest.peerDependencies).toHaveProperty('n8n-workflow');
	expect(manifest.devDependencies).toHaveProperty('n8n-workflow');
});

it('publishes dist only, publicly, from a repository of its own', () => {
	expect(manifest.files).toEqual(['dist']);
	expect(manifest.publishConfig.access).toBe('public');
	// Provenance ties the package to the repository that built it, and npm
	// rejects a publish whose repository.url names another one.
	expect(manifest.repository.url).toBe(`git+https://github.com/sharpapi/n8n-nodes-${slug}.git`);
	expect(manifest.repository.directory).toBeUndefined();
});

it('copies the codex into dist on build', () => {
	// n8n-node build only copies **/*.{png,svg}, so without this the codex
	// never ships and the aliases have no effect once published.
	expect(manifest.scripts.build).toBe('n8n-node build && node copy-codex.mjs');
});

it('exposes the release script the publish workflow calls, with default tags', () => {
	expect(manifest.scripts.release).toBe('n8n-node release');
	// A .release-it.json would be the place to rename tags, and publish.yml
	// only listens for bare X.Y.Z ones.
	expect(existsSync(join(ROOT, '.release-it.json'))).toBe(false);
});

it('ships the publish workflow n8n-node scaffolds', () => {
	// Provenance is mandatory for nodes published after 2026-05-01, and
	// `n8n-node release` only sets NPM_CONFIG_PROVENANCE when it detects CI,
	// so publishing has to run in Actions on a tag push.
	const workflow = read(join(ROOT, '.github/workflows/publish.yml'));

	expect(workflow).toContain('id-token: write');
	expect(workflow).toContain('npm run release');
	expect(workflow).toContain("'*.*.*'");
	expect(workflow).not.toContain('npx release-it');
});

it('keeps build metadata out of the published tarball', () => {
	const tsconfig = readJson(join(ROOT, 'tsconfig.json'));
	expect(tsconfig.compilerOptions.incremental).toBeUndefined();
	expect(tsconfig.compilerOptions.declaration).toBe(false);
});

describe('credential', () => {
	it('has a name no other SharpAPI package uses', () => {
		// n8n refuses to install a package that defines a credential type another
		// installed package already has.
		expect(credentialName).toBe(credentialClass[0].toLowerCase() + credentialClass.slice(1));
		expect(manifest.n8n.credentials).toEqual([`dist/credentials/${credentialClass}.credentials.js`]);
		expect(source).toContain(`name: '${credentialName}'`);
		expect(CREDENTIALS_NAME).toBe(credentialName);
	});

	it('declares themed icons that both exist, with square SVGs', () => {
		expectThemedIcon(credentialSource, credentialsDir, `${credentialClass}.credentials.ts`);
		expectSquareSvgs(credentialsDir);
	});
});

describe('node', () => {
	it('declares themed icons that both exist, with square SVGs', () => {
		expectThemedIcon(source, nodeDir, `${nodeClass}.node.ts`);
		expectSquareSvgs(nodeDir);
	});

	it('ships a codex file naming the node it documents, with search aliases', () => {
		expect(codex.node).toBe(`${manifest.name}.${source.match(/\bname: '([^']+)'/)?.[1]}`);
		expect(codex.codexVersion).toBeDefined();
		expect(codex.resources.primaryDocumentation[0].url).toMatch(/^https:\/\//);
		// Verified in a running n8n 2.32.6: aliases are the only search terms
		// besides the display name.
		expect(codex.alias.length).toBeGreaterThan(0);
	});

	it('links an example workflow from its README that uses the published node type', () => {
		const readme = read(join(ROOT, 'README.md'));
		const example = `${slug}.json`;

		expect(readme).toContain(
			`https://github.com/sharpapi/n8n-nodes-${slug}/blob/main/examples/${example}`,
		);
		const types = readJson(join(ROOT, 'examples', example)).nodes.map(
			(node: { type: string }) => node.type,
		);
		expect(types).toContain(codex.node);
	});
});
