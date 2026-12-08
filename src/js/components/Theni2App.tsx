import { Fragment } from 'preact';
import { useState, useEffect, useMemo, useCallback } from 'preact/hooks';
import { Word } from '../../types/index';
import { loadTheniWords } from '../data_loader';
import { Utils } from '../utils';
import { AudioManager } from '../audio_manager';
import { buildPartnerMap } from '../pairing';
import { SentenceConstructorAgent } from '../agents/sentence_agent';
import { useTheniModule } from '../hooks/useTheniModule';
import { Controls } from './Controls';
import { SpeakButton } from './SpeakButton';
import confetti from 'canvas-confetti';

const sentenceAgent = new SentenceConstructorAgent();

const Card = ({
    word,
    side,
    show,
    audioEnabled,
}: {
    word: Word | null;
    side: 1 | 2;
    show: boolean;
    audioEnabled: boolean;
}) => {
    const [imgSrc, setImgSrc] = useState<string>('https://placehold.co/300x180?text=Loading...');

    useEffect(() => {
        if (!word) {
            setImgSrc('');
            return;
        }

        const keyword = word.image_word || word.word_en.toLowerCase();
        const path = Utils.getImagePath(keyword);

        const img = new Image();
        img.onload = () => setImgSrc(path);
        img.onerror = () => setImgSrc(`https://placehold.co/300x180?text=${encodeURIComponent(word.word_en)}`);
        img.src = path;
    }, [word]);

    if (!word) return <div class="dual-word-card" />;

    const cleanEn = AudioManager.cleanTextForSpeech(word.word_en);
    const cleanTa = AudioManager.cleanTextForSpeech(word.word_ta);

    return (
        <div className={`dual-word-card ${show ? 'revealed' : ''}`} id={`card${side}`}>
            <div className="card-header-badges">
                <span className="card-badge category-label">{word.category}</span>
                <span className="card-badge category-label-ta">{word.category_ta}</span>
                <span className="card-badge difficulty-label">{word.difficulty}</span>
            </div>
            <div className="card-image">
                <img id={`card${side}Img`} src={imgSrc} alt={word.word_en} />
            </div>
            <div className="card-word-row speak-trigger">
                <div className="word-en" id={`card${side}En`}>
                    {word.word_en}
                </div>
                {audioEnabled && (
                    <SpeakButton
                        id={`t2-card${side}-en-${word.id}`}
                        text={word.word_en}
                        lang="en-US"
                        label={`Listen to English word ${cleanEn} on card ${side}`}
                        variant="english"
                        size="sm"
                    />
                )}
            </div>
            <div className="card-word-row speak-trigger">
                <div className="word-ta" id={`card${side}Ta`} lang="ta">
                    {word.word_ta}
                </div>
                {audioEnabled && (
                    <SpeakButton
                        id={`t2-card${side}-ta-${word.id}`}
                        text={word.word_ta}
                        lang="ta-IN"
                        label={`Listen to Tamil pronunciation of ${cleanTa} on card ${side}`}
                        variant="tamil"
                        size="sm"
                        hidden={!show}
                    />
                )}
            </div>
        </div>
    );
};

export default function Theni2App() {
    const [allWords, setAllWords] = useState<Word[]>([]);

    useEffect(() => {
        loadTheniWords('theni2').then(setAllWords);
    }, []);
    const [apiKey, setApiKey] = useState(() => localStorage.getItem('GEMINI_API_KEY') || '');

    // AI State
    const [aiStatus, setAiStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [aiResult, setAiResult] = useState<{ tamil: string; en: string } | null>(null);
    const [lastAiError, setLastAiError] = useState('');

    // Persist API Key
    useEffect(() => {
        localStorage.setItem('GEMINI_API_KEY', apiKey);
    }, [apiKey]);

    const clearAi = useCallback(() => {
        setAiStatus('idle');
        setAiResult(null);
        setLastAiError('');
    }, []);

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

    // Module Hook
    const {
        categories,
        selectedCategories,
        difficulty,
        setDifficulty,
        shuffle,
        setShuffle,
        currentIndex,
        revealed,
        setRevealed,
        audioEnabled,
        setAudioEnabled,
        showTimer,
        setShowTimer,
        filteredWords,
        currentWord,
        handleNext: baseHandleNext,
        handlePrev,
        handleGoFirst,
        handleGoLast,
        toggleCategory,
        toggleAllCategories,
        toggleYear,
        toggleAllYears,
        toggleRound,
        toggleAllRounds,
        toggleYearRound,
        toggleAllYearRounds,
        availableYears,
        availableRounds,
        availableYearRounds,
        selectedYears,
        selectedRounds,
        selectedYearRounds,
        resetSelection,
        isLast,
    } = useTheniModule({
        allWords,
        initialTimerDuration: 20,
        onFilterChange: clearAi,
        onIndexChange: clearAi,
        onLastSlideAction: triggerConfetti,
    });

    const partnerMap = useMemo(() => buildPartnerMap(filteredWords), [filteredWords]);

    const partnerIndex = currentWord ? (partnerMap.get(currentIndex) ?? 0) : 0;
    const partnerWord = filteredWords[partnerIndex];

    const generateSentence = useCallback(async () => {
        if (!currentWord || !partnerWord || aiStatus === 'loading') return;
        setAiStatus('loading');
        try {
            const result = await sentenceAgent.generateSentence(currentWord, partnerWord, apiKey);
            setAiResult(result);
            setAiStatus('success');
        } catch (e: unknown) {
            setLastAiError(e instanceof Error ? e.message : String(e));
            setAiStatus('error');
        }
    }, [currentWord, partnerWord, apiKey, aiStatus]);

    // Module-specific Keyboard Shortcut: G to Generate Sentence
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

            if (e.key === 'g' || e.key === 'G') {
                void generateSentence();
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [generateSentence]);

    const handleNext = useCallback(() => {
        if (!isLast) {
            baseHandleNext();
        } else {
            triggerConfetti();
        }
    }, [isLast, baseHandleNext, triggerConfetti]);

    const handleAction = useCallback(() => {
        const panel = document.getElementById('controlPanel');
        if (panel && panel.classList.contains('open')) {
            document.dispatchEvent(new CustomEvent('requestPanelCollapse'));
            return;
        }

        if (!revealed) {
            setRevealed(true);
            if (isLast) {
                triggerConfetti();
            }
        } else {
            handleNext();
        }
    }, [revealed, setRevealed, handleNext, isLast, triggerConfetti]);

    // Global Click Trigger for Final Slide
    useEffect(() => {
        if (!isLast || !revealed) return;

        const handleGlobalClick = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (!target.closest('.navigation, .mic-button-inline, .control-panel, .ai-section, .speak-btn')) {
                triggerConfetti();
            }
        };

        window.addEventListener('click', handleGlobalClick);
        return () => window.removeEventListener('click', handleGlobalClick);
    }, [isLast, revealed, triggerConfetti]);

    // Progress Bar Logic
    useEffect(() => {
        const progress = filteredWords.length > 0 ? ((currentIndex + 1) / filteredWords.length) * 100 : 0;
        const bar = document.getElementById('progressBar');
        if (bar) bar.style.width = `${progress}%`;
    }, [currentIndex, filteredWords.length]);

    // Dual-word Audio Playback: English pair on slide display, Tamil pair on reveal
    useEffect(() => {
        if (!audioEnabled || !currentWord || !partnerWord) {
            AudioManager.stop();
            return;
        }

        const delayMs = revealed ? 150 : 500;
        const timer = setTimeout(() => {
            if (revealed) {
                AudioManager.speakSequence([
                    {
                        text: currentWord.word_ta,
                        lang: 'ta-IN',
                        id: `t2-card1-ta-${currentWord.id}`,
                        delayAfterMs: 350,
                    },
                    {
                        text: partnerWord.word_ta,
                        lang: 'ta-IN',
                        id: `t2-card2-ta-${partnerWord.id}`,
                    },
                ]);
            } else {
                AudioManager.speakSequence([
                    {
                        text: currentWord.word_en,
                        lang: 'en-US',
                        id: `t2-card1-en-${currentWord.id}`,
                        delayAfterMs: 350,
                    },
                    {
                        text: partnerWord.word_en,
                        lang: 'en-US',
                        id: `t2-card2-en-${partnerWord.id}`,
                    },
                ]);
            }
        }, delayMs);

        return () => {
            clearTimeout(timer);
            AudioManager.stop();
        };
    }, [currentIndex, partnerIndex, revealed, audioEnabled, currentWord, partnerWord]);

    return (
        <Fragment>
            <Controls
                categories={categories}
                selectedCategories={selectedCategories}
                onToggleCategory={toggleCategory}
                onToggleAllCategories={toggleAllCategories}
                availableYearRounds={availableYearRounds}
                selectedYearRounds={selectedYearRounds}
                onToggleYearRound={toggleYearRound}
                onToggleAllYearRounds={toggleAllYearRounds}
                availableYears={availableYears}
                selectedYears={selectedYears}
                onToggleYear={toggleYear}
                onToggleAllYears={toggleAllYears}
                availableRounds={availableRounds}
                selectedRounds={selectedRounds}
                onToggleRound={toggleRound}
                onToggleAllRounds={toggleAllRounds}
                difficulty={difficulty}
                setDifficulty={setDifficulty}
                shuffle={shuffle}
                setShuffle={setShuffle}
                reset={resetSelection}
                audioEnabled={audioEnabled}
                setAudioEnabled={setAudioEnabled}
                showTimer={showTimer}
                setShowTimer={setShowTimer}
                timerLabel="Timer (20s)"
                progressText={`${currentIndex + 1}/${filteredWords.length} slides - Filter: ${difficulty} ${shuffle ? '(Shuffled)' : ''}`}
                apiKey={apiKey}
                setApiKey={setApiKey}
            />

            {/* Progress Bar Container */}
            <div className="progress-bar-container">
                <div id="progressBar" className="progress-bar" style={{ width: '0%' }}></div>
            </div>

            <div className="slide-container">
                <div className="ai-section">
                    <button className="ai-btn" id="aiBtn" onClick={generateSentence} disabled={aiStatus === 'loading'}>
                        <span>{aiStatus === 'loading' ? '⏳' : '✨'}</span>{' '}
                        {aiStatus === 'loading' ? 'Generating...' : 'Generate Sentence with AI'}
                    </button>

                    <div
                        className={`ai-result-box ${aiStatus === 'success' || aiStatus === 'error' ? 'show' : ''}`}
                        style={{
                            display: aiStatus === 'idle' ? 'none' : 'flex',
                            borderLeftColor: aiStatus === 'error' ? 'red' : '#667eea',
                        }}
                    >
                        {aiStatus === 'error' ? (
                            <div style={{ color: 'red' }}>{lastAiError}</div>
                        ) : (
                            <Fragment>
                                <div className="ai-text-ta-row speak-trigger">
                                    <div className="ai-text-ta" lang="ta">
                                        {aiResult?.tamil}
                                    </div>
                                    {audioEnabled && aiResult?.tamil && (
                                        <SpeakButton
                                            id="t2-ai-ta"
                                            text={aiResult.tamil}
                                            lang="ta-IN"
                                            label="Listen to AI generated Tamil sentence"
                                            variant="tamil"
                                            size="sm"
                                        />
                                    )}
                                </div>
                                <div className="ai-text-en">{aiResult?.en}</div>
                            </Fragment>
                        )}
                    </div>
                </div>

                <div
                    className="dual-view-container"
                    id="slides-wrapper"
                    onClick={(e) => {
                        if (!(e.target as HTMLElement).closest('.navigation, .control-panel, .speak-btn')) {
                            handleAction();
                        }
                    }}
                    style={{ cursor: 'pointer' }}
                >
                    <Card word={currentWord} side={1} show={revealed} audioEnabled={audioEnabled} />
                    <Card word={partnerWord} side={2} show={revealed} audioEnabled={audioEnabled} />
                </div>

                <div className="navigation">
                    <button
                        id="firstBtn"
                        className="nav-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleGoFirst();
                        }}
                        disabled={currentIndex === 0}
                        title="First Slide (Home)"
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
                        disabled={currentIndex === 0}
                        title="Previous Slide (←)"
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
                        {currentIndex + 1} / {filteredWords.length}
                    </span>

                    <button
                        id="nextBtn"
                        className={`nav-btn ${!revealed ? 'reveal-mode' : ''}`}
                        onClick={(e) => {
                            e.stopPropagation();
                            handleAction();
                        }}
                        disabled={currentIndex === filteredWords.length - 1 && revealed}
                        title={!revealed ? 'Reveal (Space/Enter)' : 'Next Slide (→)'}
                    >
                        {!revealed ? (
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="3.5"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <circle cx="12" cy="12" r="10"></circle>
                                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                                <line x1="12" y1="17" x2="12.01" y2="17"></line>
                            </svg>
                        ) : (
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
                        )}
                    </button>

                    <button
                        id="lastBtn"
                        className="nav-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleGoLast();
                        }}
                        disabled={currentIndex === filteredWords.length - 1}
                        title="Last Slide (End)"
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
