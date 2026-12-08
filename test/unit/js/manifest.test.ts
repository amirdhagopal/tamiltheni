import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    clearManifestCache,
    getDefaultListUrl,
    getRequestedListId,
    loadManifest,
    normalizeListId,
    withListParam,
} from '../../../src/js/manifest';
import { clearDataLoaderCache, loadTheni5Words, loadTheniWords } from '../../../src/js/data_loader';

function createMockFetch(files: Record<string, unknown>): typeof fetch {
    return vi.fn(async (input: string | URL) => {
        const url = String(input);
        const matchKey = Object.keys(files).find((k) => url.endsWith(k));
        if (!matchKey) {
            return { ok: false, status: 404, json: async () => ({}) } as Response;
        }
        return {
            ok: true,
            status: 200,
            json: async () => files[matchKey],
        } as Response;
    }) as unknown as typeof fetch;
}

describe('Manifest resolver & data loader', () => {
    beforeEach(() => {
        clearManifestCache();
        clearDataLoaderCache();
    });

    describe('URL & ID helpers', () => {
        it('normalizes valid list IDs and rejects unsafe/empty inputs', () => {
            expect(normalizeListId(null)).toBe('master');
            expect(normalizeListId('')).toBe('master');
            expect(normalizeListId('  Peoria  ')).toBe('peoria');
            expect(normalizeListId('school_2026-a')).toBe('school_2026-a');
            expect(normalizeListId('../secrets')).toBe('master');
            expect(normalizeListId('bad/path')).toBe('master');
        });

        it('reads ?list= from query strings with master default', () => {
            expect(getRequestedListId('')).toBe('master');
            expect(getRequestedListId('?foo=bar')).toBe('master');
            expect(getRequestedListId('?list=peoria')).toBe('peoria');
            expect(getRequestedListId('?list=..%2Fevil')).toBe('master');
        });

        it('propagates ?list= only for non-master lists and strips cleanly on reset', () => {
            expect(withListParam('html/theni1.html', 'master')).toBe('html/theni1.html');
            expect(withListParam('html/theni1.html', 'peoria')).toBe('html/theni1.html?list=peoria');
            expect(withListParam('../index.html#top', 'peoria')).toBe('../index.html?list=peoria#top');
            expect(getDefaultListUrl('https://example.org/tamiltheni/html/theni1.html?list=peoria&x=1')).toBe(
                '/tamiltheni/html/theni1.html?x=1'
            );
        });
    });

    describe('loadManifest', () => {
        const mockFiles: Record<string, unknown> = {
            '/manifests/master.json': {
                id: 'master',
                label: 'Official Published',
                title: 'தமிழ்த் தேனி 2026',
                subtitle: 'Official Subtitle',
                levels: {
                    theni1: ['2026 - முதன்மை'],
                    theni2: ['2026 - முதன்மை'],
                    theni34: ['2026 - முதன்மை'],
                    theni5: ['2026 - முதன்மை', '2025 - முதன்மை'],
                },
            },
            '/manifests/peoria.json': {
                id: 'peoria',
                label: 'Peoria Tamil School',
                title: 'பியோரியா தமிழ்ப் பள்ளி',
                extends: 'master',
                levels: {
                    theni1: ['2026 - முதன்மை', '2025 - சமன்முறிவு'],
                    theni5: ['2026 - சமன்முறிவு'],
                },
            },
            '/manifests/cycle_a.json': { id: 'cycle_a', extends: 'cycle_b', levels: { theni1: ['2026 - முதன்மை'] } },
            '/manifests/cycle_b.json': { id: 'cycle_b', extends: 'cycle_a', levels: { theni1: ['2025 - சமன்முறிவு'] } },
        };

        it('loads master manifest by default', async () => {
            const fetchFn = createMockFetch(mockFiles);
            const manifest = await loadManifest('master', { basePath: '/assets/data', fetchFn });

            expect(manifest.id).toBe('master');
            expect(manifest.isDefault).toBe(true);
            expect(manifest.levels.theni1).toEqual(['2026 - முதன்மை']);
            expect(manifest.levels.theni5).toEqual(['2026 - முதன்மை', '2025 - முதன்மை']);
        });

        it('merges parent rounds via extends without duplicates', async () => {
            const fetchFn = createMockFetch(mockFiles);
            const manifest = await loadManifest('peoria', { basePath: '/assets/data', fetchFn });

            expect(manifest.id).toBe('peoria');
            expect(manifest.isDefault).toBe(false);
            expect(manifest.title).toBe('பியோரியா தமிழ்ப் பள்ளி');
            expect(manifest.levels.theni1).toEqual(['2026 - முதன்மை', '2025 - சமன்முறிவு']);
            expect(manifest.levels.theni2).toEqual(['2026 - முதன்மை']);
            expect(manifest.levels.theni5).toEqual(['2026 - முதன்மை', '2025 - முதன்மை', '2026 - சமன்முறிவு']);
        });

        it('falls back safely to master when requested list does not exist', async () => {
            const fetchFn = createMockFetch(mockFiles);
            const manifest = await loadManifest('nonexistent', { basePath: '/assets/data', fetchFn });

            expect(manifest.id).toBe('master');
            expect(manifest.isDefault).toBe(true);
        });

        it('guards against cyclic extends without infinite recursion', async () => {
            const fetchFn = createMockFetch(mockFiles);
            const manifest = await loadManifest('cycle_a', { basePath: '/assets/data', fetchFn });

            expect(manifest.id).toBe('cycle_a');
            expect(manifest.levels.theni1).toContain('2026 - முதன்மை');
        });
    });

    describe('manifest-scoped data loading', () => {
        const mockFiles: Record<string, unknown> = {
            '/manifests/master.json': {
                id: 'master',
                levels: {
                    theni1: ['2026 - முதன்மை'],
                    theni5: ['2026 - முதன்மை'],
                },
            },
            '/manifests/peoria.json': {
                id: 'peoria',
                extends: 'master',
                levels: {
                    theni1: ['2025 - சமன்முறிவு'],
                    theni5: ['2026 - சமன்முறிவு'],
                },
            },
            '/datasets/registry.json': {
                theni14: {
                    '2026 - முதன்மை': 'theni14_2026_mudhanmai.json',
                    '2025 - சமன்முறிவு': 'theni14_2025_samanmurivu.json',
                },
                theni5: {
                    '2026 - முதன்மை': 'theni5_2026_mudhanmai.json',
                    '2026 - சமன்முறிவு': 'theni5_2026_samanmurivu.json',
                },
            },
            '/datasets/theni14_2026_mudhanmai.json': [{ id: 1, word_en: 'ear', word_ta: 'காது', year: 2026 }],
            '/datasets/theni14_2025_samanmurivu.json': [{ id: 2, word_en: 'tiger', word_ta: 'புலி', year: 2025 }],
            '/datasets/theni5_2026_mudhanmai.json': [{ id: 1, word: 'உடம்பு', year: 2026 }],
            '/datasets/theni5_2026_samanmurivu.json': [{ id: 2, word: 'மழை', year: 2026 }],
        };

        it('loads only master datasets by default and never fetches tie-breaker files', async () => {
            const fetchFn = createMockFetch(mockFiles);
            const words = await loadTheniWords('theni1', { listId: 'master', basePath: '/assets/data', fetchFn });

            expect(words).toHaveLength(1);
            expect(words[0].word_en).toBe('ear');
            expect((fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0])).not.toContain(
                '/assets/data/datasets/theni14_2025_samanmurivu.json'
            );
        });

        it('loads combined master + school datasets for peoria list', async () => {
            const fetchFn = createMockFetch(mockFiles);
            const words1 = await loadTheniWords('theni1', { listId: 'peoria', basePath: '/assets/data', fetchFn });
            const words5 = await loadTheni5Words({ listId: 'peoria', basePath: '/assets/data', fetchFn });

            expect(words1.map((w) => w.word_en)).toEqual(['ear', 'tiger']);
            expect(words5.map((w) => w.word)).toEqual(['உடம்பு', 'மழை']);
        });
    });
});
