import { Fragment } from 'preact';
import { useState, useEffect, useLayoutEffect, useMemo, useCallback } from 'preact/hooks';
import confetti from 'canvas-confetti';
import { Controls } from './Controls';
import { SpeakButton } from './SpeakButton';
import { AudioManager } from '../audio_manager';
import { useTheniModule } from '../hooks/useTheniModule';
import { Timer } from '../timer';
import { loadTheni5Words } from '../data_loader';
import { Theni5Word } from '../../types/index';

// Subtle pastel background colors for each year
const YEAR_COLORS: Record<string, string> = {
    '2027': '#dce8f8', // soft sky
    '2026': '#e8e0f0', // soft lavender
    '2025': '#d9f0e0', // soft mint
    '2024': '#f0e0d9', // soft peach
    சமன்முறிவு: '#f0f0d9', // soft gold
};

export default function Theni5App() {
    const WORDS_PER_PAGE = 5;
    const [allWords, setAllWords] = useState<Theni5Word[]>([]);

    useEffect(() => {
        loadTheni5Words().then(setAllWords);
    }, []);

    // Compute available Year-Round combinations from data
    const availableYearRounds = useMemo(() => {
        const combos = new Set<string>();
        allWords.forEach((w) => {
            const yr = String(w.year);
            const rd = w.round || 'முதன்மை';
            combos.add(`${yr} - ${rd}`);
        });
        return [...combos].sort((a, b) => {
            // Sort by year descending, then round ascending
            const [yearA, roundA] = a.split(' - ');
            const [yearB, roundB] = b.split(' - ');
            const na = Number(yearA),
                nb = Number(yearB);
            if (na !== nb) return nb - na;
            return roundA.localeCompare(roundB);
        });
    }, [allWords]);

    const [selectedYearRounds, setSelectedYearRounds] = useState<string[]>(availableYearRounds);
    const [showColor, setShowColor] = useState(true);

    useEffect(() => {
        setSelectedYearRounds(availableYearRounds);
    }, [availableYearRounds]);

    // Compute available categories from words matching selected year-round combos
    const availableCategories = useMemo(() => {
        const cats = new Set<string>();
        allWords
            .filter((w) => {
                const combo = `${String(w.year)} - ${w.round || 'முதன்மை'}`;
                return selectedYearRounds.includes(combo);
            })
            .forEach((w) => w.category?.forEach((c) => cats.add(c)));
        return [...cats].sort();
    }, [allWords, selectedYearRounds]);

    const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

    // Auto-select all categories when available categories change
    useEffect(() => {
        setSelectedCategories(availableCategories);
    }, [availableCategories]);

    // 1. Concatenate words from selected years (latest first), filter by category, assign virtual serial positions
    const yearScopedWords = useMemo(() => {
        // Sort selected combos by year descending, round ascending
        const sortedCombos = [...selectedYearRounds].sort((a, b) => {
            const [yearA, roundA] = a.split(' - ');
            const [yearB, roundB] = b.split(' - ');
            const na = Number(yearA),
                nb = Number(yearB);
            if (na !== nb) return nb - na;
            return roundA.localeCompare(roundB);
        });
        let vs = 1;
        const result: (Theni5Word & { vs: number })[] = [];
        for (const combo of sortedCombos) {
            const [year, round] = combo.split(' - ');
            const comboWords = allWords
                .filter((w) => String(w.year) === year && (w.round || 'முதன்மை') === round)
                .filter((w) => w.category?.some((c) => selectedCategories.includes(c)))
                .sort((a, b) => a.id - b.id);
            for (const w of comboWords) {
                result.push({ ...w, vs: vs++ });
            }
        }
        return result;
    }, [allWords, selectedYearRounds, selectedCategories]);

    const totalWordsInScope = yearScopedWords.length;

    const [rangeStart, setRangeStart] = useState(1);
    const [rangeEnd, setRangeEnd] = useState(totalWordsInScope || 250);

    // Update rangeEnd when scope changes
    useEffect(() => {
        setRangeEnd(totalWordsInScope || 250);
        setRangeStart(1);
    }, [totalWordsInScope]);

    // 2. Filter by range using virtual serial positions
    const filteredWords = useMemo(() => {
        return yearScopedWords.filter((w) => w.vs >= rangeStart && w.vs <= rangeEnd);
    }, [yearScopedWords, rangeStart, rangeEnd]);

    // Module Hook
    const {
        shuffle,
        setShuffle,
        currentIndex: currentPage,
        setCurrentIndex: setCurrentPage,
        audioEnabled,
        setAudioEnabled,
        showTimer,
        setShowTimer,
        resetSelection,
    } = useTheniModule({
        allWords: filteredWords, // Pass filtered list to hook
        initialTimerDuration: 60,
        disableProgressUpdate: true,
        disableShortcuts: true,
    });

    // 2. Shuffle second
    const processedWords = useMemo(() => {
        const words = [...filteredWords];
        if (shuffle) {
            for (let i = words.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [words[i], words[j]] = [words[j], words[i]];
            }
        }
        return words;
    }, [filteredWords, shuffle]);

    const totalPages = Math.ceil(processedWords.length / WORDS_PER_PAGE);

    // 3. Paginate
    const currentWords = useMemo(() => {
        const start = currentPage * WORDS_PER_PAGE;
        return processedWords.slice(start, start + WORDS_PER_PAGE);
    }, [currentPage, processedWords]);

    // Reset page synchronously on scope/shuffle changes so fast subsequent input isn't overwritten
    useLayoutEffect(() => {
        setCurrentPage(0);
    }, [shuffle, rangeStart, rangeEnd, selectedYearRounds, selectedCategories]);

    // - [x] Standardize SVG stroke-width for primary icons <!-- id: 23 -->
    // - [/] UI Refinements (Feedback V2) <!-- id: 24 -->
    //     - [ ] Remove Navigation Background Bar (Glass Island) <!-- id: 25 -->
    //     - [ ] Add bottom padding to slide content to prevent button overlap <!-- id: 26 -->
    useEffect(() => {
        const progress = totalPages > 0 ? ((currentPage + 1) / totalPages) * 100 : 0;
        const bar = document.getElementById('progressBar');
        if (bar) bar.style.width = `${progress}%`;
    }, [currentPage, totalPages]);

    const handleApplyRange = useCallback((s: number, e: number) => {
        setRangeStart(s);
        setRangeEnd(e);
    }, []);

    const handleToggleYearRound = useCallback((combo: string) => {
        setSelectedYearRounds((prev) => (prev.includes(combo) ? prev.filter((c) => c !== combo) : [...prev, combo]));
    }, []);

    const handleToggleAllYearRounds = useCallback(() => {
        setSelectedYearRounds((prev) => (prev.length === availableYearRounds.length ? [] : [...availableYearRounds]));
    }, [availableYearRounds]);

    const handleToggleCategory = useCallback((cat: string) => {
        setSelectedCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
    }, []);

    const handleToggleAllCategories = useCallback(() => {
        setSelectedCategories((prev) => (prev.length === availableCategories.length ? [] : [...availableCategories]));
    }, [availableCategories]);

    const handleGoFirst = useCallback(() => {
        setCurrentPage(0);
        document.dispatchEvent(new CustomEvent('requestPanelCollapse'));
    }, [setCurrentPage]);

    const handleGoLast = useCallback(() => {
        setCurrentPage(Math.max(0, totalPages - 1));
        document.dispatchEvent(new CustomEvent('requestPanelCollapse'));
    }, [setCurrentPage, totalPages]);

    const triggerConfetti = useCallback(() => {
        const count = 200;
        const defaults = {
            origin: { y: 0.7 },
            colors: ['#6a539d', '#9c88ff', '#ffffff'],
        };

        function fire(particleRatio: number, opts: confetti.Options) {
            confetti({
                ...defaults,
                ...opts,
                particleCount: Math.floor(count * particleRatio),
            });
        }

        fire(0.25, { spread: 26, startVelocity: 55 });
        fire(0.2, { spread: 60 });
        fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
        fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
        fire(0.1, { spread: 120, startVelocity: 45 });
    }, []);

    const handleNext = useCallback(() => {
        if (currentPage < totalPages - 1) {
            setCurrentPage(currentPage + 1);
            document.dispatchEvent(new CustomEvent('requestPanelCollapse'));
            if (currentPage + 2 === totalPages && totalPages > 1) {
                triggerConfetti();
            }
        } else if (totalPages > 0) {
            triggerConfetti();
        }
    }, [currentPage, totalPages, setCurrentPage, triggerConfetti]);

    const handlePrev = useCallback(() => {
        if (currentPage > 0) {
            setCurrentPage(currentPage - 1);
            document.dispatchEvent(new CustomEvent('requestPanelCollapse'));
        }
    }, [currentPage, setCurrentPage]);

    // Stop any playing Tamil pronunciation on page change or unmount
    useEffect(() => {
        return () => AudioManager.stop();
    }, [currentPage]);

    useEffect(() => {
        if (!audioEnabled) AudioManager.stop();
    }, [audioEnabled]);

    // Global Click Trigger for Final Page
    useEffect(() => {
        const isLastPage = totalPages > 0 && currentPage === totalPages - 1;
        if (!isLastPage) return;

        const handleGlobalClick = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (!target.closest('.navigation, .control-panel, .speak-btn, .word-row-card')) {
                triggerConfetti();
            }
        };

        window.addEventListener('click', handleGlobalClick);
        return () => window.removeEventListener('click', handleGlobalClick);
    }, [currentPage, totalPages, triggerConfetti]);

    const timerText =
        totalPages > 0
            ? `Page ${currentPage + 1} of ${totalPages} (${filteredWords.length} words in range${shuffle ? ' - shuffled' : ''})`
            : 'No words in range';

    const handleReset = useCallback(() => {
        resetSelection();
        setRangeStart(1);
        setRangeEnd(totalWordsInScope || 250);
        setSelectedYearRounds([...availableYearRounds]);
        setSelectedCategories([...availableCategories]);
        Timer.restart();
    }, [resetSelection, totalWordsInScope, availableYearRounds, availableCategories]);

    // Keyboard Shortcuts
    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (
                target &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.isContentEditable)
            ) {
                return;
            }
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (document.querySelector('.keyboard-help-modal.show')) return;
            if ((e.key === ' ' || e.key === 'Enter') && target?.closest('.speak-btn')) return;

            switch (e.key) {
                case 'ArrowLeft':
                    handlePrev();
                    break;
                case 'ArrowRight':
                case ' ':
                case 'Enter':
                    if (e.key === ' ') e.preventDefault();
                    handleNext();
                    break;
                case 'Home':
                case '[':
                    handleGoFirst();
                    break;
                case 'End':
                case ']':
                    handleGoLast();
                    break;
                case 's':
                case 'S':
                    setShuffle((prev) => !prev);
                    break;
                case 'r':
                case 'R':
                    handleReset();
                    break;
                case 't':
                case 'T':
                    setShowTimer((prev) => !prev);
                    break;
                case 'k':
                case 'K':
                    setShowColor((prev) => !prev);
                    break;
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [handlePrev, handleNext, handleGoFirst, handleGoLast, handleReset, setShuffle, setShowTimer, setShowColor]);

    return (
        <Fragment>
            <Controls
                categories={availableCategories}
                selectedCategories={selectedCategories}
                onToggleCategory={handleToggleCategory}
                onToggleAllCategories={handleToggleAllCategories}
                reset={handleReset}
                shuffle={shuffle}
                setShuffle={setShuffle}
                rangeStart={rangeStart}
                rangeEnd={rangeEnd}
                maxRange={totalWordsInScope || 250}
                onApplyRange={handleApplyRange}
                availableYearRounds={availableYearRounds}
                selectedYearRounds={selectedYearRounds}
                onToggleYearRound={handleToggleYearRound}
                onToggleAllYearRounds={handleToggleAllYearRounds}
                audioEnabled={audioEnabled}
                setAudioEnabled={setAudioEnabled}
                showTimer={showTimer}
                setShowTimer={setShowTimer}
                showColor={showColor}
                setShowColor={setShowColor}
                yearColors={YEAR_COLORS}
                timerLabel="Timer (1m)"
                progressText={timerText}
            />

            {/* Progress Bar Container */}
            <div className="progress-bar-container">
                <div id="progressBar" className="progress-bar" style={{ width: '0%' }}></div>
            </div>

            <div
                className="slide-container"
                onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (!target.closest('.navigation, .control-panel, .speak-btn')) {
                        const panel = document.getElementById('controlPanel');
                        const wasPanelOpen = panel?.classList.contains('open');
                        document.dispatchEvent(new CustomEvent('requestPanelCollapse'));

                        if (wasPanelOpen) return;

                        if (!target.closest('.word-row-card')) {
                            if (currentPage === totalPages - 1 && totalPages > 0) {
                                triggerConfetti();
                            } else {
                                handleNext();
                            }
                        }
                    }
                }}
                style={{ cursor: 'pointer' }}
            >
                <div className="words-list-centered">
                    {currentWords.length > 0 ? (
                        currentWords.map((wordItem, index) => (
                            <div
                                className="word-row-card word-item speak-trigger"
                                key={`${wordItem.year}-${wordItem.id}`}
                                onClick={(e) => {
                                    const panel = document.getElementById('controlPanel');
                                    if (panel && panel.classList.contains('open')) return;
                                    if ((e.target as HTMLElement).closest('.speak-btn')) return;
                                    if (audioEnabled) {
                                        AudioManager.speak(wordItem.word, 'ta-IN', {
                                            id: `t5-${wordItem.year}-${wordItem.id}`,
                                        });
                                    }
                                }}
                                style={
                                    showColor && YEAR_COLORS[String(wordItem.year)]
                                        ? { backgroundColor: YEAR_COLORS[String(wordItem.year)] }
                                        : undefined
                                }
                            >
                                <div className="card-index">{index + 1}</div>
                                {audioEnabled && (
                                    <SpeakButton
                                        id={`t5-${wordItem.year}-${wordItem.id}`}
                                        text={wordItem.word}
                                        lang="ta-IN"
                                        label={`Listen to Tamil pronunciation of ${wordItem.word}`}
                                        variant="compact"
                                        size="sm"
                                        className="card-speak-btn"
                                    />
                                )}
                                <div className="word-text-ta" lang="ta">
                                    {wordItem.word}
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="empty-state">
                            <div className="empty-icon">🔍</div>
                            <h3>No words found in this range.</h3>
                            <p>Try selecting a different word range in settings.</p>
                        </div>
                    )}
                </div>

                <div className="navigation">
                    <button
                        id="firstBtn"
                        className="nav-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleGoFirst();
                        }}
                        disabled={currentPage === 0}
                        title="First Page"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="3.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <line x1="7" y1="20" x2="7" y2="4"></line>
                            <polyline points="17 4 9 12 17 20"></polyline>
                        </svg>
                    </button>
                    <button
                        id="prevBtn"
                        className="nav-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            handlePrev();
                        }}
                        disabled={currentPage === 0}
                        title="Previous Page"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="3.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <polyline points="15 18 9 12 15 6"></polyline>
                        </svg>
                    </button>

                    <span className="slide-counter" id="counter">
                        {totalPages > 0 ? currentPage + 1 : 0} / {totalPages}
                    </span>

                    <button
                        id="nextBtn"
                        className="nav-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleNext();
                        }}
                        disabled={currentPage >= totalPages - 1 || totalPages === 0}
                        title="Next Page"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="3.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </button>
                    <button
                        id="lastBtn"
                        className="nav-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleGoLast();
                        }}
                        disabled={currentPage >= totalPages - 1 || totalPages === 0}
                        title="Last Page"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="3.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <line x1="17" y1="20" x2="17" y2="4"></line>
                            <polyline points="7 20 15 12 7 4"></polyline>
                        </svg>
                    </button>
                </div>
            </div>
        </Fragment>
    );
}
