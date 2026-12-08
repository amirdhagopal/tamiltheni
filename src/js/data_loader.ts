import { Word, Theni5Word } from '../types/index';
import { getDataBasePath, loadManifest, TheniLevel } from './manifest';

interface DatasetRegistry {
    theni14: Record<string, string>;
    theni5: Record<string, string>;
}

let cachedRegistry: DatasetRegistry | null = null;
const datasetCache = new Map<string, unknown[]>();
const levelCache = new Map<string, unknown[]>();

async function loadRegistry(basePath: string, fetchFn: typeof fetch, useCache: boolean): Promise<DatasetRegistry> {
    if (useCache && cachedRegistry) return cachedRegistry;
    const res = await fetchFn(`${basePath}/datasets/registry.json`);
    if (!res.ok) {
        throw new Error(`Failed to load dataset registry (${res.status})`);
    }
    const registry = (await res.json()) as DatasetRegistry;
    if (useCache) {
        cachedRegistry = registry;
    }
    return registry;
}

async function fetchDatasetFile<T>(
    filename: string,
    basePath: string,
    fetchFn: typeof fetch,
    useCache: boolean
): Promise<T[]> {
    const key = `${basePath}::${filename}`;
    if (useCache && datasetCache.has(key)) {
        return datasetCache.get(key) as T[];
    }

    const res = await fetchFn(`${basePath}/datasets/${filename}`);
    if (!res.ok) {
        console.warn(`[DataLoader] Failed to load dataset "${filename}" (${res.status}).`);
        return [];
    }
    const rows = (await res.json()) as T[];
    if (useCache) {
        datasetCache.set(key, rows);
    }
    return rows;
}

async function loadLevelWords<T>(
    level: TheniLevel,
    bucket: 'theni14' | 'theni5',
    options?: { listId?: string; basePath?: string; fetchFn?: typeof fetch }
): Promise<T[]> {
    const useCache = !options?.fetchFn && !options?.basePath;
    const fetchFn = options?.fetchFn ?? fetch;
    const basePath = options?.basePath ?? getDataBasePath();
    const manifest = await loadManifest(
        options?.listId,
        useCache ? undefined : { basePath: options?.basePath, fetchFn: options?.fetchFn }
    );

    const cacheKey = `${manifest.id}::${level}`;
    if (useCache && levelCache.has(cacheKey)) {
        return levelCache.get(cacheKey) as T[];
    }

    const registry = await loadRegistry(basePath, fetchFn, useCache);
    const roundMap = registry[bucket] ?? {};
    const roundKeys = manifest.levels[level] ?? [];

    const filenames: string[] = [];
    for (const roundKey of roundKeys) {
        const filename = roundMap[roundKey];
        if (!filename) {
            console.warn(`[DataLoader] Round "${roundKey}" listed in manifest "${manifest.id}" not found in registry.`);
            continue;
        }
        filenames.push(filename);
    }

    const chunks = await Promise.all(filenames.map((f) => fetchDatasetFile<T>(f, basePath, fetchFn, useCache)));
    const combined = chunks.flat();

    if (useCache) {
        levelCache.set(cacheKey, combined);
    }
    return combined;
}

/**
 * Loads Theni 1, 2, or 3 & 4 words for the active manifest (configured via `?list=<id>`).
 */
export async function loadTheniWords(
    level: 'theni1' | 'theni2' | 'theni34' = 'theni1',
    options?: { listId?: string; basePath?: string; fetchFn?: typeof fetch }
): Promise<Word[]> {
    return loadLevelWords<Word>(level, 'theni14', options);
}

/**
 * Loads Theni 5 words for the active manifest (configured via `?list=<id>`).
 */
export async function loadTheni5Words(options?: {
    listId?: string;
    basePath?: string;
    fetchFn?: typeof fetch;
}): Promise<Theni5Word[]> {
    return loadLevelWords<Theni5Word>('theni5', 'theni5', options);
}

export function clearDataLoaderCache(): void {
    cachedRegistry = null;
    datasetCache.clear();
    levelCache.clear();
}
