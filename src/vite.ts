import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { THEME_ASSET_DIR } from './index';

// Vite's types are structural, so describing only what we use keeps vite out of this
// package's dependencies.
interface ThemePlugin {
    name: string;
    config(): { define: Record<string, string> };
    configureServer(server: {
        middlewares: {
            use(handler: (req: { url?: string }, res: ServerResponse, next: () => void) => void): void;
        };
    }): void;
    generateBundle(): void;
    emitFile?: unknown;
}

interface ServerResponse {
    setHeader(name: string, value: string): void;
    end(body?: string): void;
}

export interface MemobitThemesOptions {
    /** Project root, used to locate the installed package. Defaults to the current directory. */
    root?: string;
}

const readThemeFiles = (root: string): Map<string, string> => {
    const require = createRequire(join(root, 'noop.js'));

    let themesDir;

    try {
        themesDir = join(dirname(require.resolve('@memobit/themes/package.json')), 'dist', 'themes');
    } catch {
        return new Map();
    }

    const themes = new Map<string, string>();

    for (const file of readdirSync(themesDir)) {
        if (file.endsWith('.css')) {
            themes.set(file.slice(0, -4), readFileSync(join(themesDir, file), 'utf8'));
        }
    }

    return themes;
};

/**
 * Publishes each theme as a standalone stylesheet the app fetches when that theme is
 * selected, instead of shipping all 64 in the bundle.
 *
 * Every app carried ~618 KB of theme CSS though exactly one is ever active, because the
 * themes were imported as a single aggregate. This emits them as separate assets at a
 * predictable path and hands the library a name-to-URL map through a compile-time global,
 * which ThemeContext uses to load one on demand.
 *
 * The global is the reason this fails open: an app without this plugin leaves it
 * undefined, the library falls back to assuming the aggregate stylesheet was imported the
 * old way, and nothing changes for that app.
 */
export const memobitThemes = (options: MemobitThemesOptions = {}): ThemePlugin => {
    const { root = process.cwd() } = options;
    const themes = readThemeFiles(root);

    return {
        name: 'memobit-themes',

        // Paths are relative to the JS bundle, not the site root, and ThemeContext resolves
        // them against import.meta.url. Nothing at build time can know the public prefix:
        // these apps are served by a PHP backend that emits its own index.html pointing at
        // ./public/assets/, so Vite's base is / while the real URL is /public/. Deriving the
        // prefix from the loaded bundle is correct wherever the app ends up mounted, and it
        // works in dev too, since the middleware below matches the segment anywhere.
        //
        // The filenames are fixed, and hosts cache static files for days, so a fixed URL kept
        // serving a theme's old CSS after a fix shipped. The content hash in the query gives a
        // changed theme a new URL, while an unchanged one keeps its cached copy.
        config() {
            const urls = Object.fromEntries(
                [...themes].map(([name, css]) => [name, `../${THEME_ASSET_DIR}/${name}.css?v=${createHash('sha256').update(css).digest('hex').slice(0, 10)}`])
            );

            return { define: { __MEMOBIT_THEME_URLS__: JSON.stringify(urls) } };
        },

        // Dev has no emitted assets, so serve the same paths straight from the package.
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const path = (req.url ?? '').split('?')[0];
                const marker = `/${THEME_ASSET_DIR}/`;
                const at = path.indexOf(marker);

                // Matched anywhere rather than at the start, so a base-prefixed URL still
                // resolves in dev the same way it does in a built app.
                if (at === -1 || !path.endsWith('.css')) {
                    next();

                    return;
                }

                const css = themes.get(path.slice(at + marker.length, -4));

                if (css === undefined) {
                    next();

                    return;
                }

                res.setHeader('Content-Type', 'text/css');
                res.end(css);
            });
        },

        // Fixed filenames, so the URLs baked into the global above stay correct.
        generateBundle(this: { emitFile(file: { type: 'asset'; fileName: string; source: string }): void }) {
            for (const [name, source] of themes) {
                this.emitFile({ type: 'asset', fileName: `${THEME_ASSET_DIR}/${name}.css`, source });
            }
        },
    };
};

interface VersionPlugin {
    name: string;
    config(config: unknown, env: { command: 'build' | 'serve'; isPreview?: boolean }): { define: Record<string, string> };
    configureServer(server: {
        middlewares: {
            use(handler: (req: { url?: string }, res: ServerResponse, next: () => void) => void): void;
        };
    }): void;
    generateBundle(this: { emitFile(file: { type: 'asset'; fileName: string; source: string }): void }): void;
}

export interface MemobitVersionOptions {
    /** App root: holds `.build-number` and is where git is asked for the commit. Defaults to the current directory. */
    root?: string;
    /** Used instead of asking git, for a build that has no git (a Docker image). Empty or `unknown` falls back to git. */
    commit?: string;
}

/** What `version.json` holds. `app` is the build number, the same value as `__APP_VERSION__`. */
export interface MemobitVersionManifest {
    app: string;
    commit: string;
    buildDate: string;
}

export const VERSION_MANIFEST_FILE = 'version.json';

const readBuildNumber = (path: string): number => {
    try {
        const value = Number(readFileSync(path, 'utf8').trim());

        return Number.isInteger(value) && value > 0 ? value : 0;
    } catch {
        return 0;
    }
};

// A dev-server start raises the number, and a build ships the number the last dev session ran, so the build
// matches what was tested. A project that never ran dev starts at 1 on its first build.
const nextBuildNumber = (root: string, raise: boolean): number => {
    const path = join(root, '.build-number');
    const current = readBuildNumber(path);

    if (!raise && current > 0) {
        return current;
    }

    const next = current + 1;

    writeFileSync(path, `${next}\n`);

    return next;
};

const readCommit = (root: string): string => {
    try {
        return execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
            .toString()
            .trim();
    } catch {
        return 'unknown';
    }
};

/**
 * Stamps the app with its build number, commit and build date, and publishes them as `version.json`.
 *
 * The values reach the app through the `__APP_VERSION__`, `__APP_COMMIT__` and `__APP_BUILD_DATE__` globals.
 * The build also writes `version.json` next to `index.html`, and the dev server answers `/version.json` with
 * the same JSON, so a tool can read an app's version from disk, from its dev server or from the live site
 * without searching its bundles.
 */
export const memobitVersion = (options: MemobitVersionOptions = {}): VersionPlugin => {
    const { root = process.cwd(), commit } = options;
    let manifest: MemobitVersionManifest = { app: '0', commit: 'unknown', buildDate: '' };

    return {
        name: 'memobit-version',

        config(_config, { command, isPreview }) {
            // `vite preview` serves an existing build, so it must not raise the number.
            const app = String(nextBuildNumber(root, command === 'serve' && !isPreview));

            manifest = { app, commit: commit && commit !== 'unknown' ? commit : readCommit(root), buildDate: new Date().toISOString() };

            return {
                define: {
                    __APP_VERSION__: JSON.stringify(manifest.app),
                    __APP_COMMIT__: JSON.stringify(manifest.commit),
                    __APP_BUILD_DATE__: JSON.stringify(manifest.buildDate),
                },
            };
        },

        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                if ((req.url ?? '').split('?')[0] !== `/${VERSION_MANIFEST_FILE}`) {
                    next();

                    return;
                }

                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Cache-Control', 'no-store');
                res.end(JSON.stringify(manifest));
            });
        },

        generateBundle() {
            this.emitFile({ type: 'asset', fileName: VERSION_MANIFEST_FILE, source: `${JSON.stringify(manifest, null, 4)}\n` });
        },
    };
};
