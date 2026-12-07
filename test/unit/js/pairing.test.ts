import { describe, it, expect } from 'vitest';
import { buildPartnerMap } from '../../../src/js/pairing';
import { Word } from '../../../src/types/index';

const makeWord = (id: number, word_en: string, word_ta: string, category: string, round = 'முதன்மை'): Word => ({
    id,
    word_en,
    word_ta,
    category,
    category_ta: category,
    difficulty: 'D1',
    round,
});

// Deterministic PRNG (mulberry32) so tests are 100% repeatable
const createRng = (seed: number) => {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

describe('buildPartnerMap', () => {
    it('returns an empty map for an empty word list', () => {
        expect(buildPartnerMap([]).size).toBe(0);
    });

    it('maps index 0 to 0 when only one word is available', () => {
        const words = [makeWord(1, 'Apple', 'ஆப்பிள்', 'Fruits')];
        const map = buildPartnerMap(words, createRng(1));
        expect(map.get(0)).toBe(0);
    });

    it('never pairs a word with itself or a duplicate English/Tamil word from another round', () => {
        const words = [
            makeWord(1, 'Apple', 'ஆப்பிள்', 'Fruits', 'முதன்மை'),
            makeWord(2, 'apple', 'ஆப்பிள்', 'Fruits', 'சமன்முறிவு'),
            makeWord(3, 'Tiger', 'புலி', 'Animals', 'முதன்மை'),
            makeWord(4, 'Cat', 'புலி', 'Animals', 'சமன்முறிவு'), // duplicate Tamil
            makeWord(5, 'Rose', 'ரோஜா', 'Flowers', 'முதன்மை'),
            makeWord(6, 'Lotus', 'தாமரை', 'Flowers', 'முதன்மை'),
        ];

        for (let seed = 1; seed <= 20; seed++) {
            const map = buildPartnerMap(words, createRng(seed));
            for (let i = 0; i < words.length; i++) {
                const j = map.get(i)!;
                expect(j).not.toBe(i);
                expect(words[j].word_en.toLowerCase()).not.toBe(words[i].word_en.toLowerCase());
                expect(words[j].word_ta).not.toBe(words[i].word_ta);
            }
        }
    });

    it('prefers cross-category pairs when multiple balanced categories exist', () => {
        const words = [
            makeWord(1, 'Apple', 'ஆப்பிள்', 'Fruits'),
            makeWord(2, 'Mango', 'மாம்பழம்', 'Fruits'),
            makeWord(3, 'Banana', 'வாழைப்பழம்', 'Fruits'),
            makeWord(4, 'Lion', 'சிங்கம்', 'Animals'),
            makeWord(5, 'Tiger', 'புலி', 'Animals'),
            makeWord(6, 'Elephant', 'யானை', 'Animals'),
            makeWord(7, 'Rose', 'ரோஜா', 'Flowers'),
            makeWord(8, 'Jasmine', 'மல்லிகை', 'Flowers'),
            makeWord(9, 'Lotus', 'தாமரை', 'Flowers'),
        ];

        const map = buildPartnerMap(words, createRng(42));
        let crossCategoryCount = 0;
        for (let i = 0; i < words.length; i++) {
            const j = map.get(i)!;
            if (words[i].category !== words[j].category) {
                crossCategoryCount++;
            }
        }
        expect(crossCategoryCount).toBe(words.length);
    });

    it('gives balanced non-repeating partner coverage and avoids consecutive duplicates', () => {
        const words = Array.from({ length: 12 }, (_, idx) =>
            makeWord(idx + 1, `Word${idx + 1}`, `சொல்${idx + 1}`, idx % 2 === 0 ? 'CatA' : 'CatB')
        );

        const map = buildPartnerMap(words, createRng(7));
        const seenPartners = new Set<number>();
        let prev = -1;

        for (let i = 0; i < words.length; i++) {
            const partner = map.get(i)!;
            expect(partner).not.toBe(i);
            expect(partner).not.toBe(prev);
            seenPartners.add(partner);
            prev = partner;
        }

        // Drawing without replacement ensures full coverage across the deck
        expect(seenPartners.size).toBe(words.length);
    });

    it('falls back gracefully when all words share a single category', () => {
        const words = [
            makeWord(1, 'Apple', 'ஆப்பிள்', 'Fruits'),
            makeWord(2, 'Mango', 'மாம்பழம்', 'Fruits'),
            makeWord(3, 'Banana', 'வாழைப்பழம்', 'Fruits'),
            makeWord(4, 'Grapes', 'திராட்சை', 'Fruits'),
        ];

        const map = buildPartnerMap(words, createRng(99));
        for (let i = 0; i < words.length; i++) {
            const j = map.get(i)!;
            expect(j).not.toBe(i);
            expect(words[j].word_en).not.toBe(words[i].word_en);
        }
    });
});
