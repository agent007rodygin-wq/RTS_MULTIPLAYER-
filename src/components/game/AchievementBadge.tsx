import React from 'react';
import { ACHIEVEMENT_TIERS_MAP } from '../../game/achievements/achievementsData';

const BADGE_PREFIX = 'badge:';

export const achievementBadgeTitle = (id: string) => `${BADGE_PREFIX}${id}`;

export function AchievementBadge({ id, label, size = 24 }: { id: string; label: string; size?: number }) {
    return <img src={`/Gui/achievements/${id}.webp`} width={size} height={size} alt={label} title={label}
        loading="lazy" decoding="async" className="inline-block shrink-0 object-contain align-middle" />;
}

export function AchievementTitle({ value, labelText = value, className, size }: {
    value: string;
    labelText?: string;
    className?: string;
    size?: number;
}) {
    if (value.startsWith(BADGE_PREFIX)) {
        const entry = ACHIEVEMENT_TIERS_MAP.get(value.slice(BADGE_PREFIX.length));
        return entry ? <AchievementBadge id={entry.tier.id} label={entry.tier.prefix} size={size} /> : null;
    }
    return <span className={className}>[{labelText}]</span>;
}
