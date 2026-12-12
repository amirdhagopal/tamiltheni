/* global __AUDIO_MANIFEST_VERSION__ */
/**
 * Shared Audio Manager for TamilTheni
 * Handles English & Tamil pronunciation with a 3-tier fallback chain:
 *   1. Pre-generated static Tamil MP3 clips (Google Chirp 3 HD Aoede, zero API key needed)
 *   2. Optional live Google Cloud Text-to-Speech API (cached in-memory for dynamic text)
 *   3. Smart Web Speech API fallback prioritizing Google / Natural / Neural browser voices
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
    staticAudioHashes: null as Set<string> | null,
    staticManifestPromise: null as Promise<Set<string>> | null,
    googleTtsDisabled: false,
    sequenceToken: 0,
    sequenceTimeout: null as ReturnType<typeof setTimeout> | null,

    init: function (): void {
        if (typeof window !== 'undefined' && typeof fetch === 'function') {
            void this.loadStaticAudioManifest();
        }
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

    /**
     * Deterministic 64-bit dual FNV-1a hex hash over UTF-8 bytes.
     * Matches scripts/audio/generate_tamil_audio.py hash_tamil_text() identically.
     */
    hashText: function (cleanText: string): string {
        const bytes = new TextEncoder().encode(cleanText);
        let h1 = 0x811c9dc5;
        let h2 = 0x9e3779b9;
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
            h2 = Math.imul(h2 ^ (b ^ 0x5a), 0x01000193) >>> 0;
        }
        return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
    },

    getAudioBasePath: function (): string {
        const isHtmlSubdir = typeof window !== 'undefined' && window.location.pathname.includes('/html/');
        return `${isHtmlSubdir ? '../' : './'}assets/audio/ta`;
    },

    loadStaticAudioManifest: function (): Promise<Set<string>> {
        if (this.staticAudioHashes) return Promise.resolve(this.staticAudioHashes);
        if (this.staticManifestPromise) return this.staticManifestPromise;

        if (typeof fetch !== 'function') {
            this.staticAudioHashes = new Set<string>();
            return Promise.resolve(this.staticAudioHashes);
        }

        const version =
            typeof __AUDIO_MANIFEST_VERSION__ !== 'undefined' && __AUDIO_MANIFEST_VERSION__
                ? `?v=${encodeURIComponent(__AUDIO_MANIFEST_VERSION__)}`
                : '';
        const manifestUrl = `${this.getAudioBasePath()}/manifest.json${version}`;
        this.staticManifestPromise = fetch(manifestUrl, { cache: 'no-cache' })
            .then((res) => (res.ok ? (res.json() as Promise<{ hashes?: string[] }>) : { hashes: [] }))
            .then((data) => {
                this.staticAudioHashes = new Set<string>(Array.isArray(data.hashes) ? data.hashes : []);
                return this.staticAudioHashes;
            })
            .catch(() => {
                this.staticAudioHashes = new Set<string>();
                return this.staticAudioHashes;
            });

        return this.staticManifestPromise;
    },

    resetStaticManifest: function (hashes: Iterable<string> = []): void {
        this.staticAudioHashes = new Set<string>(hashes);
        this.staticManifestPromise = null;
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
            ? { languageCode: 'ta-IN', name: 'ta-IN-Chirp3-HD-Aoede' }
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

    playAudioUrl: function (url: string, activeToken: number, options: SpeakOptions, onFallback: () => void): void {
        if (typeof Audio === 'undefined') {
            onFallback();
            return;
        }

        const audio = new Audio(url);
        this.currentAudio = audio;
        this.setPlayingId(options.id ?? null);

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
            if (this.currentAudio === audio) this.currentAudio = null;
            onFallback();
        };

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch((err: unknown) => {
                if (activeToken !== this.sequenceToken) return;
                if (this.currentAudio === audio) this.currentAudio = null;
                const errName = err instanceof Error ? err.name : '';
                if (errName === 'NotAllowedError') {
                    this.setPlayingId(null);
                    options.onEnd?.();
                } else {
                    onFallback();
                }
            });
        }
    },

    speakWithLiveOrBrowser: function (
        cleanText: string,
        lang: string,
        options: SpeakOptions,
        activeToken: number
    ): void {
        if (!this.googleTtsDisabled && this.getGoogleTtsKey()) {
            this.setPlayingId(options.id ?? null);
            void this.fetchGoogleTtsUrl(cleanText, lang).then((url) => {
                if (activeToken !== this.sequenceToken) return;
                if (url) {
                    this.playAudioUrl(url, activeToken, options, () => {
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

    playResolved: function (cleanText: string, lang: string, options: SpeakOptions, activeToken: number): void {
        const isTamil = lang.toLowerCase().startsWith('ta');
        const fallback = () => this.speakWithLiveOrBrowser(cleanText, lang, options, activeToken);

        if (isTamil && typeof Audio !== 'undefined') {
            const hash = this.hashText(cleanText);
            const tryPlayStatic = (hashes: Set<string>) => {
                if (activeToken !== this.sequenceToken) return;
                if (hashes.has(hash)) {
                    const url = `${this.getAudioBasePath()}/${hash}.mp3`;
                    console.log(`[AudioManager] Playing static Tamil audio: ${hash}.mp3`);
                    this.playAudioUrl(url, activeToken, options, fallback);
                    return;
                }
                fallback();
            };

            if (this.staticAudioHashes) {
                tryPlayStatic(this.staticAudioHashes);
                return;
            }
            if (this.staticManifestPromise) {
                this.setPlayingId(options.id ?? null);
                void this.staticManifestPromise.then(tryPlayStatic);
                return;
            }
        }

        fallback();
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
        this.playResolved(cleanText, lang, options, activeToken);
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

            this.playResolved(cleanText, lang, { id: item.id, onEnd: onItemDone }, myToken);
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
