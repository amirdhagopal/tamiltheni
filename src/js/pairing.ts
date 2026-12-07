import { Word } from '../types/index';

/**
 * Builds a balanced partner index mapping for Theni 2 dual-word slides.
 *
 * Pairing rules (in priority order):
 * 1. Never pair a word with itself or a duplicate English/Tamil word from another round.
 * 2. Prefer pairing words from different categories when multiple categories are available.
 * 3. Draw from a shuffled pool without replacement before recycling so every word gets
 *    balanced coverage as Card 2, and avoid repeating the previous slide's Card 2 word.
 */
export function buildPartnerMap(words: Word[], rng: () => number = Math.random): Map<number, number> {
    const map = new Map<number, number>();
    const len = words.length;

    if (len === 0) return map;
    if (len === 1) {
        map.set(0, 0);
        return map;
    }

    const normEn = words.map((w) => (w.word_en || '').trim().toLowerCase());
    const normTa = words.map((w) => (w.word_ta || '').trim());
    const cats = words.map((w) => (w.category || '').trim().toLowerCase());

    const shuffleIndices = (arr: number[]): number[] => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    };

    const allIndices = Array.from({ length: len }, (_, i) => i);
    let unusedPool = shuffleIndices(allIndices);
    let prevPartnerIndex = -1;

    const isDistinctWord = (i: number, j: number) => j !== i && normEn[j] !== normEn[i] && normTa[j] !== normTa[i];

    const isCrossCategory = (i: number, j: number) => cats[j] !== '' && cats[i] !== '' && cats[j] !== cats[i];

    const pickFrom = (pool: number[], predicate: (j: number) => boolean): number | undefined => {
        const idx = pool.findIndex(predicate);
        if (idx === -1) return undefined;
        return pool[idx];
    };

    for (let i = 0; i < len; i++) {
        if (unusedPool.length === 0) {
            unusedPool = shuffleIndices(allIndices);
        }

        // Tier 1: Unused pool + distinct word + cross-category + not same as previous slide's partner
        let chosen = pickFrom(
            unusedPool,
            (j) => isDistinctWord(i, j) && isCrossCategory(i, j) && j !== prevPartnerIndex
        );

        // Tier 2: Unused pool + distinct word + cross-category
        if (chosen === undefined) {
            chosen = pickFrom(unusedPool, (j) => isDistinctWord(i, j) && isCrossCategory(i, j));
        }

        // Tier 3: Unused pool + distinct word + not same as previous slide's partner
        if (chosen === undefined) {
            chosen = pickFrom(unusedPool, (j) => isDistinctWord(i, j) && j !== prevPartnerIndex);
        }

        // Tier 4: Unused pool + distinct word
        if (chosen === undefined) {
            chosen = pickFrom(unusedPool, (j) => isDistinctWord(i, j));
        }

        // Tier 5: Full list (shuffled) + distinct word + cross-category + not previous partner
        if (chosen === undefined) {
            const fullShuffled = shuffleIndices(allIndices);
            chosen =
                pickFrom(
                    fullShuffled,
                    (j) => isDistinctWord(i, j) && isCrossCategory(i, j) && j !== prevPartnerIndex
                ) ??
                pickFrom(fullShuffled, (j) => isDistinctWord(i, j) && isCrossCategory(i, j)) ??
                pickFrom(fullShuffled, (j) => isDistinctWord(i, j) && j !== prevPartnerIndex) ??
                pickFrom(fullShuffled, (j) => isDistinctWord(i, j)) ??
                pickFrom(fullShuffled, (j) => j !== i) ??
                i;
        }

        // Remove chosen from unusedPool if present
        const poolPos = unusedPool.indexOf(chosen);
        if (poolPos !== -1) {
            unusedPool.splice(poolPos, 1);
        }

        map.set(i, chosen);
        prevPartnerIndex = chosen;
    }

    return map;
}
