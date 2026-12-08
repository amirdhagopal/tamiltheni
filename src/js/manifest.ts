/**
 * Word List Manifest Resolver for TamilTheni
 *
 * Internally organizes word-list configurations as manifests under
 * `assets/data/manifests/<id>.json`, selected via the user-friendly `?list=<id>` URL parameter.
 *
 * - Default (no `?list=` or invalid ID): loads `master` (official published lists only).
 * - Custom list (e.g., `?list=peoria`): loads `peoria.json`, supporting `extends` inheritance,
 *   per-level `Year - Round` lists, and optional header/home branding.
 */

export type TheniLevel = 'theni1' | 'theni2' | 'theni34' | 'theni5';

export interface WordListManifest {
    id: string;
    label?: string;
    title?: string;
    subtitle?: string;
    extends?: string;
    levels?: Partial<Record<TheniLevel, string[]>>;
}

export interface ResolvedManifest {
    id: string;
    label: string;
    title: string;
    subtitle: string;
    isDefault: boolean;
    levels: Record<TheniLevel, string[]>;
}

export const DEFAULT_MANIFEST_ID = 'master';
const VALID_LIST_ID_RE = /^[a-z0-9_-]{1,40}$/;
const ALL_LEVELS: TheniLevel[] = ['theni1', 'theni2', 'theni34', 'theni5'];

const manifestCache = new Map<string, ResolvedManifest>();

/**
 * Validates and normalizes a requested list ID. Invalid or missing values resolve to `master`.
 */
export function normalizeListId(raw: string | null | undefined): string {
    if (!raw) return DEFAULT_MANIFEST_ID;
    const cleaned = raw.trim().toLowerCase();
    return VALID_LIST_ID_RE.test(cleaned) ? cleaned : DEFAULT_MANIFEST_ID;
}

/**
 * Reads the requested list ID from a query string (defaults to `window.location.search`).
 */
export function getRequestedListId(search?: string): string {
    const query = search !== undefined ? search : typeof window !== 'undefined' ? window.location.search : '';
    if (!query) return DEFAULT_MANIFEST_ID;
    const params = new URLSearchParams(query);
    return normalizeListId(params.get('list'));
}

/**
 * Appends `?list=<id>` to an internal navigation link when a non-master list is active.
 * Keeps links completely clean when the default `master` list is active.
 */
export function withListParam(href: string, listId?: string): string {
    const activeId = normalizeListId(listId ?? getRequestedListId());
    if (activeId === DEFAULT_MANIFEST_ID) return href;

    const [pathAndQuery, hash] = href.split('#');
    const [path, existingQuery] = pathAndQuery.split('?');
    const params = new URLSearchParams(existingQuery || '');
    params.set('list', activeId);
    const suffix = hash ? `#${hash}` : '';
    return `${path}?${params.toString()}${suffix}`;
}

/**
 * Returns the current page URL with `?list` removed (switches back to the default `master` list).
 */
export function getDefaultListUrl(locationHref?: string): string {
    const href = locationHref ?? (typeof window !== 'undefined' ? window.location.href : '');
    if (!href) return './';
    try {
        const url = new URL(href);
        url.searchParams.delete('list');
        return url.pathname + url.search + url.hash;
    } catch {
        return './';
    }
}

export function getDataBasePath(): string {
    const isHtmlSubdir = typeof window !== 'undefined' && window.location.pathname.includes('/html/');
    return `${isHtmlSubdir ? '../' : './'}assets/data`;
}

function mergeUnique(base: string[], extra: string[]): string[] {
    const seen = new Set(base);
    const out = [...base];
    for (const item of extra) {
        if (!seen.has(item)) {
            seen.add(item);
            out.push(item);
        }
    }
    return out;
}

async function fetchRawManifest(id: string, basePath: string, fetchFn: typeof fetch): Promise<WordListManifest | null> {
    try {
        const res = await fetchFn(`${basePath}/manifests/${id}.json`);
        if (!res.ok) return null;
        const data = (await res.json()) as WordListManifest;
        if (!data || typeof data !== 'object') return null;
        return data;
    } catch {
        return null;
    }
}

async function resolveManifestChain(
    id: string,
    basePath: string,
    fetchFn: typeof fetch,
    visited: Set<string>
): Promise<ResolvedManifest | null> {
    if (visited.has(id)) {
        console.warn(`[Manifest] Cyclic extends detected involving "${id}".`);
        return null;
    }
    visited.add(id);

    const raw = await fetchRawManifest(id, basePath, fetchFn);
    if (!raw) return null;

    let parent: ResolvedManifest | null = null;
    if (raw.extends) {
        const parentId = normalizeListId(raw.extends);
        parent = await resolveManifestChain(parentId, basePath, fetchFn, visited);
    }

    const mergedLevels: Record<TheniLevel, string[]> = {
        theni1: [],
        theni2: [],
        theni34: [],
        theni5: [],
    };

    for (const level of ALL_LEVELS) {
        const baseRounds = parent?.levels[level] ?? [];
        const ownRounds = Array.isArray(raw.levels?.[level]) ? raw.levels[level]! : [];
        mergedLevels[level] = mergeUnique(baseRounds, ownRounds);
    }

    const resolvedId = normalizeListId(raw.id || id);
    return {
        id: resolvedId,
        label: raw.label || parent?.label || resolvedId,
        title: raw.title || parent?.title || 'தமிழ்த் தேனி 2026',
        subtitle: raw.subtitle || parent?.subtitle || 'தமிழ்த் தேனி பயிற்சித் தளம் — Tamil Theni Practice',
        isDefault: resolvedId === DEFAULT_MANIFEST_ID,
        levels: mergedLevels,
    };
}

const FALLBACK_MASTER: ResolvedManifest = {
    id: DEFAULT_MANIFEST_ID,
    label: 'Official Published',
    title: 'தமிழ்த் தேனி 2026',
    subtitle: 'தமிழ்த் தேனி பயிற்சித் தளம் — Tamil Theni Practice',
    isDefault: true,
    levels: {
        theni1: ['2026 - முதன்மை'],
        theni2: ['2026 - முதன்மை'],
        theni34: ['2026 - முதன்மை'],
        theni5: ['2026 - முதன்மை', '2025 - முதன்மை', '2024 - முதன்மை'],
    },
};

/**
 * Loads and resolves the active manifest (defaulting to `master`, and falling back safely to
 * `master` if a requested custom list ID does not exist or fails validation).
 */
export async function loadManifest(
    requestedId?: string,
    options?: { basePath?: string; fetchFn?: typeof fetch }
): Promise<ResolvedManifest> {
    const id = normalizeListId(requestedId ?? getRequestedListId());
    const cached = manifestCache.get(id);
    if (cached && !options?.fetchFn && !options?.basePath) {
        return cached;
    }

    const fetchFn = options?.fetchFn ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
    if (!fetchFn) {
        return FALLBACK_MASTER;
    }

    const basePath = options?.basePath ?? getDataBasePath();
    let resolved = await resolveManifestChain(id, basePath, fetchFn, new Set<string>());

    if (!resolved && id !== DEFAULT_MANIFEST_ID) {
        console.warn(`[Manifest] Word list "${id}" not found; falling back to "${DEFAULT_MANIFEST_ID}".`);
        resolved = await resolveManifestChain(DEFAULT_MANIFEST_ID, basePath, fetchFn, new Set<string>());
    }

    const result = resolved ?? FALLBACK_MASTER;
    if (!options?.fetchFn && !options?.basePath) {
        manifestCache.set(id, result);
        manifestCache.set(result.id, result);
    }
    return result;
}

export function clearManifestCache(): void {
    manifestCache.clear();
}
