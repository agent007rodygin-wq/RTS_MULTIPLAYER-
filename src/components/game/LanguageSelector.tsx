import React from 'react';

export type GameLanguage = 'ru' | 'en';

export function LanguageSelector({ language, onChange }: {
    language: GameLanguage;
    onChange: (language: GameLanguage) => void;
}) {
    return (
        <div role="group" aria-label="Язык интерфейса" className="inline-flex gap-1 rounded-lg border border-white/15 bg-black/20 p-1">
            {(['ru', 'en'] as const).map(value => (
                <button key={value} type="button" aria-pressed={language === value}
                    aria-label={value === 'ru' ? 'Русский' : 'Английский'}
                    onClick={() => onChange(value)}
                    className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${language === value ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-white/10'}`}>
                    {value === 'ru' ? 'RU' : 'ENG'}
                </button>
            ))}
        </div>
    );
}
