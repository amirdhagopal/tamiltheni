/**
 * Shared Audio Manager for TamilTheni
 * Handles English & Tamil Text-to-Speech (TTS) with:
 *   1. Optional Google Cloud Text-to-Speech API (studio-quality ta-IN / en-US voices, cached in-memory)
 *   2. Smart Web Speech API fallback prioritizing Google / Natural / Neural Tamil voices
 *   3. Playback state subscriptions so UI speaker buttons animate cleanly while speaking
 */

export interface SpeakOptions {
    id?: string;
    rate?: number;
    onEnd?: () => void;
}

export interface SequenceItem {
    text: string;
    lang?: string;
    id?: string;
    delayAfterMs?: number;
}

type PlaybackListener = (playingId: string | null) => void;

const GOOGLE_TTS_ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize';

export const AudioManager = {
    synth: typeof window !== 'undefined' ? window.speechSynthesis : undefined,
    isMuted: false,
    currentUtterance: null as SpeechSynthesisUtterance | null,
    currentAudio: null as HTMLAudioElement | null,
    playingId: null as string | null,
    listeners: new Set<PlaybackListener>(),
    ttsCache: new Map<string, string>(),
    googleTtsDisabled: false,
    sequenceToken: 0,
    sequenceTimeout: null as ReturnType<typeof setTimeout> | null,

    init: function (): void {
        if (!this.synth) return;
        // Ensure voices are loaded (Chrome loads voices asynchronously)
        if (this.synth.onvoiceschanged !== undefined) {
            this.synth.onvoiceschanged = () => {
                this.getVoice('ta-IN');
                this.getVoice('en-US');
            };
        }
        this.setupAudioUnlock();
    },

    setupAudioUnlock: function (): void {
        if (typeof document === 'undefined' || !this.synth) return;
        const unlock = () => {
            if (this.synth?.paused) this.synth.resume();
            if (typeof SpeechSynthesisUtterance !== 'undefined' && this.synth) {
                const u = new SpeechSynthesisUtterance('');
                u.volume = 0;
                this.synth.speak(u);
            }

            document.removeEventListener('click', unlock, { capture: true });
            document.removeEventListener('keydown', unlock);
            document.removeEventListener('touchstart', unlock, { capture: true });
            console.log('[AudioManager] Audio unlock triggered.');
        };

        document.addEventListener('click', unlock, { capture: true });
        document.addEventListener('keydown', unlock);
        document.addEventListener('touchstart', unlock, { capture: true });
    },

    subscribe: function (listener: PlaybackListener): () => void {
        this.listeners.add(listener);
        listener(this.playingId);
        return () => {
            this.listeners.delete(listener);
        };
    },

    setPlayingId: function (id: string | null): void {
        if (this.playingId !== id) {
            this.playingId = id;
            this.listeners.forEach((fn) => fn(id));
        }
    },

    /**
     * Strips HTML markup and normalizes parenthetical/slash variants so TTS reads naturally.
     */
    cleanTextForSpeech: function (text: string): string {
        if (!text) return '';
        return text
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&#x27;|&apos;/gi, "'")
            .replace(/&quot;/gi, '"')
            .replace(/\s*\(([^)]+)\)\s*/g, ', $1 ')
            .replace(/\s*\/\s*/g, ', ')
            .replace(/\s+/g, ' ')
            .replace(/,\s*,+/g, ',')
            .trim();
    },

    stop: function (): void {
        this.sequenceToken++;
        if (this.sequenceTimeout) {
            clearTimeout(this.sequenceTimeout);
            this.sequenceTimeout = null;
        }
        if (this.currentAudio) {
            try {
                this.currentAudio.pause();
                this.currentAudio.currentTime = 0;
            } catch {
                // Ignore audio stop errors
            }
            this.currentAudio = null;
        }
        if (this.synth && (this.synth.speaking || this.synth.pending)) {
            this.synth.cancel();
        }
        this.currentUtterance = null;
        this.setPlayingId(null);
    },

    getGoogleTtsKey: function (): string | null {
        try {
            if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
                return null;
            }
            return localStorage.getItem('GOOGLE_TTS_API_KEY') || null;
        } catch {
            return null;
        }
    },

    /**
     * Synthesizes speech via Google Cloud Text-to-Speech API when a key is configured,
     * caching the resulting MP3 Blob URL in memory for instant replays.
     */
    fetchGoogleTtsUrl: async function (text: string, lang: string): Promise<string | null> {
        if (this.googleTtsDisabled) return null;
        const apiKey = this.getGoogleTtsKey();
        if (!apiKey) return null;

        const cacheKey = `${lang}::${text}`;
        const cached = this.ttsCache.get(cacheKey);
        if (cached) return cached;

        const isTamil = lang.toLowerCase().startsWith('ta');
        const voiceConfig = isTamil
            ? { languageCode: 'ta-IN', name: 'ta-IN-Wavenet-A' }
            : { languageCode: 'en-US', name: 'en-US-Neural2-F' };

        try {
            const response = await fetch(`${GOOGLE_TTS_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    input: { text },
                    voice: voiceConfig,
                    audioConfig: {
                        audioEncoding: 'MP3',
                        speakingRate: isTamil ? 0.9 : 0.95,
                    },
                }),
            });

            if (!response.ok) {
                if (response.status === 401 || response.status === 403) {
                    this.googleTtsDisabled = true;
                }
                return null;
            }

            const data = (await response.json()) as { audioContent?: string };
            if (!data.audioContent) return null;

            const binary = atob(data.audioContent);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: 'audio/mpeg' });
            const url = URL.createObjectURL(blob);
            this.ttsCache.set(cacheKey, url);
            return url;
        } catch {
            return null;
        }
    },

    speakWithBrowser: function (cleanText: string, lang: string, options: SpeakOptions = {}): void {
        const { id = null, rate, onEnd } = options;

        if (!this.synth || typeof SpeechSynthesisUtterance === 'undefined') {
            this.setPlayingId(null);
            onEnd?.();
            return;
        }

        const utterance = new SpeechSynthesisUtterance(cleanText);
        this.currentUtterance = utterance; // Keep reference to prevent GC

        utterance.lang = lang;
        utterance.rate = rate ?? (lang.toLowerCase().startsWith('ta') ? 0.88 : 0.9);

        const voice = this.getVoice(lang);
        if (!voice && this.synth.getVoices().length === 0) {
            console.log('[AudioManager] Voices empty, waiting for voiceschanged...');
        }

        if (voice) {
            utterance.voice = voice;
            console.log(`[AudioManager] Using voice: ${voice.name}`);
        } else {
            console.warn(`[AudioManager] No specific voice found for ${lang}, using browser default.`);
        }

        const finish = () => {
            if (this.currentUtterance === utterance) {
                this.currentUtterance = null;
                this.setPlayingId(null);
            }
            onEnd?.();
        };

        utterance.onend = finish;
        utterance.onerror = (e) => {
            if (e.error !== 'interrupted' && e.error !== 'canceled' && e.error !== 'not-allowed') {
                console.error('[AudioManager] Utterance error:', e.error, e);
            }
            finish();
        };

        this.setPlayingId(id);
        this.synth.speak(utterance);
    },

    speak: function (text: string, lang = 'ta-IN', options: SpeakOptions = {}): void {
        const cleanText = this.cleanTextForSpeech(text);
        if (!cleanText) {
            options.onEnd?.();
            return;
        }

        console.log(`[AudioManager] Request to speak: "${cleanText}" in ${lang}`);
        if (this.isMuted) {
            console.log('[AudioManager] Speaker is muted.');
            options.onEnd?.();
            return;
        }

        // Toggle off if clicking the currently playing item
        if (options.id && this.playingId === options.id) {
            this.stop();
            return;
        }

        this.stop();
        const activeToken = this.sequenceToken;

        // If a Google Cloud TTS API key is configured, prefer studio-quality Google TTS
        if (!this.googleTtsDisabled && this.getGoogleTtsKey()) {
            this.setPlayingId(options.id ?? null);
            void this.fetchGoogleTtsUrl(cleanText, lang).then((url) => {
                if (activeToken !== this.sequenceToken) return;
                if (url && typeof Audio !== 'undefined') {
                    const audio = new Audio(url);
                    this.currentAudio = audio;
                    const finish = () => {
                        if (this.currentAudio === audio) {
                            this.currentAudio = null;
                            this.setPlayingId(null);
                        }
                        options.onEnd?.();
                    };
                    audio.onended = finish;
                    audio.onerror = () => {
                        if (activeToken !== this.sequenceToken) return;
                        this.currentAudio = null;
                        this.speakWithBrowser(cleanText, lang, options);
                    };
                    audio.play().catch(() => {
                        if (activeToken !== this.sequenceToken) return;
                        this.currentAudio = null;
                        this.speakWithBrowser(cleanText, lang, options);
                    });
                } else {
                    this.speakWithBrowser(cleanText, lang, options);
                }
            });
            return;
        }

        this.speakWithBrowser(cleanText, lang, options);
    },

    /**
     * Plays a sequence of words/sentences back-to-back, cleanly aborting if stop() is called.
     */
    speakSequence: function (items: SequenceItem[]): void {
        const validItems = items.filter((item) => this.cleanTextForSpeech(item.text).length > 0);
        if (validItems.length === 0 || this.isMuted) return;

        this.stop();
        const myToken = this.sequenceToken;

        const playNext = (index: number) => {
            if (myToken !== this.sequenceToken || index >= validItems.length) return;
            const item = validItems[index];
            const lang = item.lang ?? 'ta-IN';
            const cleanText = this.cleanTextForSpeech(item.text);

            console.log(`[AudioManager] Request to speak: "${cleanText}" in ${lang}`);

            const onItemDone = () => {
                if (myToken !== this.sequenceToken) return;
                const delay = item.delayAfterMs ?? 350;
                if (index + 1 < validItems.length) {
                    this.sequenceTimeout = setTimeout(() => playNext(index + 1), delay);
                }
            };

            if (!this.googleTtsDisabled && this.getGoogleTtsKey()) {
                this.setPlayingId(item.id ?? null);
                void this.fetchGoogleTtsUrl(cleanText, lang).then((url) => {
                    if (myToken !== this.sequenceToken) return;
                    if (url && typeof Audio !== 'undefined') {
                        const audio = new Audio(url);
                        this.currentAudio = audio;
                        const finish = () => {
                            if (this.currentAudio === audio) {
                                this.currentAudio = null;
                                this.setPlayingId(null);
                            }
                            onItemDone();
                        };
                        audio.onended = finish;
                        audio.onerror = () => {
                            if (myToken !== this.sequenceToken) return;
                            this.currentAudio = null;
                            this.speakWithBrowser(cleanText, lang, { id: item.id, onEnd: onItemDone });
                        };
                        audio.play().catch(() => {
                            if (myToken !== this.sequenceToken) return;
                            this.currentAudio = null;
                            this.speakWithBrowser(cleanText, lang, { id: item.id, onEnd: onItemDone });
                        });
                    } else {
                        this.speakWithBrowser(cleanText, lang, { id: item.id, onEnd: onItemDone });
                    }
                });
            } else {
                this.speakWithBrowser(cleanText, lang, { id: item.id, onEnd: onItemDone });
            }
        };

        playNext(0);
    },

    getVoice: function (lang: string): SpeechSynthesisVoice | undefined {
        if (!this.synth) return undefined;
        const voices = this.synth.getVoices();
        if (!voices || voices.length === 0) return undefined;

        const targetLower = lang.toLowerCase();
        const baseLang = targetLower.split('-')[0];
        const matchingLang = (v: SpeechSynthesisVoice) =>
            v.lang.toLowerCase() === targetLower ||
            v.lang.toLowerCase().startsWith(`${baseLang}-`) ||
            v.lang.toLowerCase() === baseLang;

        const candidates = voices.filter(matchingLang);
        if (candidates.length === 0) return undefined;

        // 1. Prioritize Google voices (highest quality for Tamil per competition research)
        const googleExact = candidates.find((v) => v.lang.toLowerCase() === targetLower && /google/i.test(v.name));
        if (googleExact) return googleExact;
        const googleAny = candidates.find((v) => /google/i.test(v.name));
        if (googleAny) return googleAny;

        // 2. Prioritize Natural / Neural / Online voices (Edge/Chrome/macOS enhanced voices)
        const neural = candidates.find((v) => /(natural|neural|online|enhanced|premium)/i.test(v.name));
        if (neural) return neural;

        // 3. Exact locale match (e.g., ta-IN, en-US)
        const exact = candidates.find((v) => v.lang.toLowerCase() === targetLower);
        if (exact) return exact;

        // 4. First base-language match
        return candidates[0];
    },

    toggleMute: function (): boolean {
        this.isMuted = !this.isMuted;
        if (this.isMuted) this.stop();
        return this.isMuted;
    },

    setMuted: function (muted: boolean): void {
        this.isMuted = muted;
        if (muted) this.stop();
    },
};

// Auto-init
if (typeof window !== 'undefined' && window.speechSynthesis) {
    AudioManager.init();
}
