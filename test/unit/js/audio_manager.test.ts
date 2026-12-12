import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AudioManager } from '../../../src/js/audio_manager';

class MockUtterance {
    text: string;
    lang = '';
    rate = 1;
    volume = 1;
    voice: SpeechSynthesisVoice | null = null;
    onend: (() => void) | null = null;
    onerror: ((e: { error: string }) => void) | null = null;

    constructor(text: string) {
        this.text = text;
    }
}

describe('AudioManager', () => {
    const mockVoices: SpeechSynthesisVoice[] = [
        { name: 'Generic Tamil', lang: 'ta-IN', default: false, localService: true, voiceURI: 'gen-ta' },
        {
            name: 'Microsoft Pallavi Online (Natural)',
            lang: 'ta-IN',
            default: false,
            localService: false,
            voiceURI: 'ms-ta',
        },
        { name: 'Google தமிழ்', lang: 'ta-IN', default: false, localService: false, voiceURI: 'google-ta' },
        { name: 'Samantha', lang: 'en-US', default: true, localService: true, voiceURI: 'sam-en' },
        { name: 'Google US English', lang: 'en-US', default: false, localService: false, voiceURI: 'google-en' },
    ];

    let spokenUtterances: MockUtterance[];
    let mockSynth: {
        speaking: boolean;
        pending: boolean;
        paused: boolean;
        getVoices: ReturnType<typeof vi.fn>;
        speak: ReturnType<typeof vi.fn>;
        cancel: ReturnType<typeof vi.fn>;
        resume: ReturnType<typeof vi.fn>;
        onvoiceschanged: null | (() => void);
    };

    beforeEach(() => {
        spokenUtterances = [];
        vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);

        mockSynth = {
            speaking: false,
            pending: false,
            paused: false,
            getVoices: vi.fn(() => mockVoices),
            speak: vi.fn((u: MockUtterance) => {
                spokenUtterances.push(u);
                mockSynth.speaking = true;
            }),
            cancel: vi.fn(() => {
                mockSynth.speaking = false;
                mockSynth.pending = false;
            }),
            resume: vi.fn(),
            onvoiceschanged: null,
        };

        AudioManager.synth = mockSynth as unknown as SpeechSynthesis;
        AudioManager.isMuted = false;
        AudioManager.googleTtsDisabled = false;
        AudioManager.ttsCache.clear();
        AudioManager.resetStaticManifest([]);
        AudioManager.stop();
        vi.stubGlobal('localStorage', {
            getItem: vi.fn(() => null),
            setItem: vi.fn(),
            removeItem: vi.fn(),
        });
    });

    afterEach(() => {
        AudioManager.stop();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    describe('cleanTextForSpeech', () => {
        it('strips HTML tags, decodes entities, and normalizes alternates', () => {
            expect(AudioManager.cleanTextForSpeech('<b>வணக்கம்</b> &amp; நன்றி')).toBe('வணக்கம் & நன்றி');
            expect(AudioManager.cleanTextForSpeech('Mother (Mom) / Amma')).toBe('Mother, Mom, Amma');
            expect(AudioManager.cleanTextForSpeech('  hello&nbsp;world  ')).toBe('hello world');
            expect(AudioManager.cleanTextForSpeech('')).toBe('');
        });
    });

    describe('getVoice', () => {
        it('prioritizes Google voices over Neural and generic voices', () => {
            const tamilVoice = AudioManager.getVoice('ta-IN');
            expect(tamilVoice?.name).toBe('Google தமிழ்');

            const englishVoice = AudioManager.getVoice('en-US');
            expect(englishVoice?.name).toBe('Google US English');
        });

        it('falls back to Natural/Neural voice when no Google voice is present', () => {
            mockSynth.getVoices.mockReturnValue(mockVoices.filter((v) => !/google/i.test(v.name)));
            const tamilVoice = AudioManager.getVoice('ta-IN');
            expect(tamilVoice?.name).toBe('Microsoft Pallavi Online (Natural)');
        });
    });

    describe('speak, subscribe, and stop', () => {
        it('notifies subscribers while speaking and clears state on end', () => {
            const seen: Array<string | null> = [];
            const unsubscribe = AudioManager.subscribe((id) => seen.push(id));

            AudioManager.speak('வணக்கம்', 'ta-IN', { id: 'card-1' });
            expect(mockSynth.speak).toHaveBeenCalledTimes(1);
            expect(spokenUtterances[0].lang).toBe('ta-IN');
            expect(spokenUtterances[0].text).toBe('வணக்கம்');
            expect(AudioManager.playingId).toBe('card-1');

            // Complete utterance
            spokenUtterances[0].onend?.();
            expect(AudioManager.playingId).toBeNull();
            expect(seen).toEqual([null, 'card-1', null]);

            unsubscribe();
        });

        it('toggles playback off when speaking the currently playing id again', () => {
            AudioManager.speak('வணக்கம்', 'ta-IN', { id: 'card-1' });
            expect(AudioManager.playingId).toBe('card-1');

            AudioManager.speak('வணக்கம்', 'ta-IN', { id: 'card-1' });
            expect(AudioManager.playingId).toBeNull();
            expect(mockSynth.cancel).toHaveBeenCalled();
            expect(mockSynth.speak).toHaveBeenCalledTimes(1);
        });

        it('does not speak when muted', () => {
            AudioManager.setMuted(true);
            AudioManager.speak('வணக்கம்', 'ta-IN', { id: 'card-1' });
            expect(mockSynth.speak).not.toHaveBeenCalled();
            expect(AudioManager.playingId).toBeNull();
        });
    });

    describe('speakSequence', () => {
        it('plays items sequentially and cancels remaining items on stop()', () => {
            vi.useFakeTimers();

            AudioManager.speakSequence([
                { text: 'ஆப்பிள்', lang: 'ta-IN', id: 'c1', delayAfterMs: 300 },
                { text: 'புலி', lang: 'ta-IN', id: 'c2' },
            ]);

            expect(spokenUtterances).toHaveLength(1);
            expect(spokenUtterances[0].text).toBe('ஆப்பிள்');
            expect(AudioManager.playingId).toBe('c1');

            // Finish first item -> second item schedules after 300ms
            spokenUtterances[0].onend?.();
            vi.advanceTimersByTime(300);

            expect(spokenUtterances).toHaveLength(2);
            expect(spokenUtterances[1].text).toBe('புலி');
            expect(AudioManager.playingId).toBe('c2');

            // Calling stop aborts playback and clears playingId
            AudioManager.stop();
            expect(AudioManager.playingId).toBeNull();

            vi.useRealTimers();
        });
    });

    describe('Google Cloud TTS integration', () => {
        it('uses Google Cloud TTS when GOOGLE_TTS_API_KEY is configured and caches MP3 URL', async () => {
            vi.stubGlobal('localStorage', {
                getItem: vi.fn((k: string) => (k === 'GOOGLE_TTS_API_KEY' ? 'test-key' : null)),
                setItem: vi.fn(),
                removeItem: vi.fn(),
            });

            const fetchMock = vi.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: async () => ({ audioContent: btoa('fake-mp3-bytes') }),
            });
            vi.stubGlobal('fetch', fetchMock);
            vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-tamil-audio');

            const url1 = await AudioManager.fetchGoogleTtsUrl('வணக்கம்', 'ta-IN');
            const url2 = await AudioManager.fetchGoogleTtsUrl('வணக்கம்', 'ta-IN');

            expect(url1).toBe('blob:mock-tamil-audio');
            expect(url2).toBe('blob:mock-tamil-audio');
            expect(fetchMock).toHaveBeenCalledTimes(1);
            expect(fetchMock.mock.calls[0][0]).toContain('texttospeech.googleapis.com');
        });

        it('disables Google Cloud TTS and returns null on 403 unauthorized', async () => {
            vi.stubGlobal('localStorage', {
                getItem: vi.fn((k: string) => (k === 'GOOGLE_TTS_API_KEY' ? 'bad-key' : null)),
                setItem: vi.fn(),
                removeItem: vi.fn(),
            });

            const fetchMock = vi.fn().mockResolvedValue({
                ok: false,
                status: 403,
            });
            vi.stubGlobal('fetch', fetchMock);

            const url = await AudioManager.fetchGoogleTtsUrl('வணக்கம்', 'ta-IN');
            expect(url).toBeNull();
            expect(AudioManager.googleTtsDisabled).toBe(true);
        });
    });

    describe('static Tamil MP3 playback', () => {
        it('computes hashes matching scripts/audio/generate_tamil_audio.py', () => {
            expect(AudioManager.hashText('காது')).toBe('a1ac80e8034e25fc');
            expect(AudioManager.hashText('மூச்சுக்குழாய்')).toBe('1dd2d837347388a7');
            expect(AudioManager.hashText('எனக்கு காதில் தொற்று உள்ளது.')).toBe('33bf7b8cdcd82ef8');
        });

        it('plays pre-generated static MP3 when hash is in manifest', () => {
            const hash = AudioManager.hashText('காது');
            AudioManager.resetStaticManifest([hash]);

            const instances: Array<{
                src: string;
                play: ReturnType<typeof vi.fn>;
                pause: ReturnType<typeof vi.fn>;
                currentTime: number;
                onended: (() => void) | null;
                onerror: (() => void) | null;
            }> = [];

            class MockAudio {
                src: string;
                play = vi.fn(() => Promise.resolve());
                pause = vi.fn();
                currentTime = 0;
                onended: (() => void) | null = null;
                onerror: (() => void) | null = null;
                constructor(src: string) {
                    this.src = src;
                    instances.push(this);
                }
            }

            vi.stubGlobal('Audio', MockAudio);

            AudioManager.speak('காது', 'ta-IN', { id: 't1-ta-1' });
            expect(instances).toHaveLength(1);
            expect(instances[0].src).toContain(`assets/audio/ta/${hash}.mp3`);
            expect(instances[0].play).toHaveBeenCalledTimes(1);
            expect(mockSynth.speak).not.toHaveBeenCalled();
            expect(AudioManager.playingId).toBe('t1-ta-1');

            instances[0].onended?.();
            expect(AudioManager.playingId).toBeNull();
        });

        it('falls back to browser speech if static MP3 fails to load', () => {
            const hash = AudioManager.hashText('காது');
            AudioManager.resetStaticManifest([hash]);

            const instances: Array<{ onerror: (() => void) | null }> = [];
            class MockAudio {
                play = vi.fn(() => Promise.resolve());
                pause = vi.fn();
                currentTime = 0;
                onended: (() => void) | null = null;
                onerror: (() => void) | null = null;
                constructor() {
                    instances.push(this);
                }
            }

            vi.stubGlobal('Audio', MockAudio);

            AudioManager.speak('காது', 'ta-IN', { id: 't1-ta-1' });
            expect(mockSynth.speak).not.toHaveBeenCalled();

            instances[0].onerror?.();
            expect(mockSynth.speak).toHaveBeenCalledTimes(1);
            expect(spokenUtterances[0].text).toBe('காது');
        });

        it('loads static audio manifest with no-cache and populates hashes', async () => {
            AudioManager.staticAudioHashes = null;
            AudioManager.staticManifestPromise = null;

            const fetchMock = vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({ hashes: ['abc123', 'def456'] }),
            });
            vi.stubGlobal('fetch', fetchMock);

            const hashes = await AudioManager.loadStaticAudioManifest();
            expect(fetchMock).toHaveBeenCalledTimes(1);
            expect(fetchMock.mock.calls[0][0]).toContain('assets/audio/ta/manifest.json');
            expect(fetchMock.mock.calls[0][1]).toEqual({ cache: 'no-cache' });
            expect(hashes.has('abc123')).toBe(true);
            expect(hashes.has('def456')).toBe(true);
        });
    });
});
