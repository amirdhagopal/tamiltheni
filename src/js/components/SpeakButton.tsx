import { useState, useEffect } from 'preact/hooks';
import { AudioManager } from '../audio_manager';

export interface SpeakButtonProps {
    text: string;
    lang?: 'ta-IN' | 'en-US';
    id: string;
    label: string;
    variant?: 'tamil' | 'english' | 'compact';
    size?: 'sm' | 'md';
    className?: string;
    hidden?: boolean;
}

export function SpeakButton({
    text,
    lang = 'ta-IN',
    id,
    label,
    variant = 'tamil',
    size = 'md',
    className = '',
    hidden = false,
}: SpeakButtonProps) {
    const [isPlaying, setIsPlaying] = useState(false);

    useEffect(() => {
        return AudioManager.subscribe((activeId) => {
            setIsPlaying(activeId === id);
        });
    }, [id]);

    if (!text) return null;

    return (
        <button
            type="button"
            className={`speak-btn speak-btn--${variant} speak-btn--${size} ${isPlaying ? 'is-playing' : ''} ${hidden ? 'is-hidden' : ''} ${className}`.trim()}
            aria-label={label}
            aria-pressed={isPlaying}
            title={label}
            tabIndex={hidden ? -1 : undefined}
            aria-hidden={hidden ? 'true' : undefined}
            onClick={(e) => {
                e.stopPropagation();
                if (hidden) return;
                AudioManager.speak(text, lang, { id });
            }}
        >
            <svg
                className="speak-btn__icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.1"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity="0.18" />
                <path className="speak-btn__wave speak-btn__wave--inner" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path className="speak-btn__wave speak-btn__wave--outer" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
        </button>
    );
}
