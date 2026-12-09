import React from 'react';
import { ACHIEVEMENT_TIERS_MAP } from '../../game/achievements/achievementsData';

const BADGE_PREFIX = 'badge:';

export const achievementBadgeTitle = (id: string) => `${BADGE_PREFIX}${id}`;

export function AchievementBadge({ id, label, size = 24, className = '' }: { id: string; label: string; size?: number; className?: string }) {
    return (
        <img
            src={`/Gui/achievements/${id}.webp`}
            width={size}
            height={size}
            alt={label}
            title={label}
            loading="lazy"
            decoding="async"
            style={{ width: size, height: size, imageRendering: 'auto' }}
            className={`inline-block shrink-0 object-contain align-middle drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${className}`}
        />
    );
}

export function AchievementTitle({ value, labelText = value, className, size, badgeClassName }: {
    value: string;
    labelText?: string;
    className?: string;
    size?: number;
    badgeClassName?: string;
}) {
    if (value.startsWith(BADGE_PREFIX)) {
        const entry = ACHIEVEMENT_TIERS_MAP.get(value.slice(BADGE_PREFIX.length));
        return entry ? <AchievementBadge id={entry.tier.id} label={entry.tier.prefix} size={size} className={badgeClassName} /> : null;
    }
    return <span className={className}>[{labelText}]</span>;
}

export function RoleShieldBadge({
    role,
    size = 17,
    className = '',
    onClick,
    title,
    'aria-label': ariaLabel,
}: {
    role: 'sheriff' | 'deputy';
    size?: number;
    className?: string;
    onClick?: (e: React.MouseEvent<SVGSVGElement>) => void;
    title?: string;
    'aria-label'?: string;
}) {
    const isSheriff = role === 'sheriff';
    const uid = React.useId().replace(/:/g, '');
    const rimId = `shield-rim-${uid}`;
    const bodyId = `shield-body-${uid}`;
    const starId = `shield-star-${uid}`;

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            shapeRendering="geometricPrecision"
            aria-label={ariaLabel}
            onClick={onClick}
            className={`inline-block shrink-0 align-middle drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${className}`}
        >
            {title && <title>{title}</title>}
            <defs>
                <linearGradient id={rimId} x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
                    {isSheriff ? (
                        <>
                            <stop offset="0%" stopColor="#FFF3B0" />
                            <stop offset="45%" stopColor="#F59E0B" />
                            <stop offset="100%" stopColor="#92400E" />
                        </>
                    ) : (
                        <>
                            <stop offset="0%" stopColor="#E0F2FE" />
                            <stop offset="45%" stopColor="#60A5FA" />
                            <stop offset="100%" stopColor="#1E3A8A" />
                        </>
                    )}
                </linearGradient>
                <linearGradient id={bodyId} x1="12" y1="3.5" x2="12" y2="20.5" gradientUnits="userSpaceOnUse">
                    {isSheriff ? (
                        <>
                            <stop offset="0%" stopColor="#FBBF24" />
                            <stop offset="50%" stopColor="#D97706" />
                            <stop offset="100%" stopColor="#78350F" />
                        </>
                    ) : (
                        <>
                            <stop offset="0%" stopColor="#38BDF8" />
                            <stop offset="50%" stopColor="#2563EB" />
                            <stop offset="100%" stopColor="#172554" />
                        </>
                    )}
                </linearGradient>
                <linearGradient id={starId} x1="12" y1="7" x2="12" y2="16.5" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="100%" stopColor={isSheriff ? '#FDE68A' : '#BAE6FD'} />
                </linearGradient>
            </defs>
            {/* Outer dark crisp outline */}
            <path
                d="M12 1.8L20.5 5.1V11.2C20.5 16.3 16.8 20.5 12 22.2C7.2 20.5 3.5 16.3 3.5 11.2V5.1L12 1.8Z"
                fill={isSheriff ? '#271303' : '#09152B'}
            />
            {/* Metallic bevel rim */}
            <path
                d="M12 2.7L19.6 5.65V11.2C19.6 15.8 16.3 19.6 12 21.25C7.7 19.6 4.4 15.8 4.4 11.2V5.65L12 2.7Z"
                fill={`url(#${rimId})`}
            />
            {/* Inner shield face */}
            <path
                d="M12 4.1L18.2 6.5V11.1C18.2 14.95 15.5 18.2 12 19.7C8.5 18.2 5.8 14.95 5.8 11.1V6.5L12 4.1Z"
                fill={`url(#${bodyId})`}
            />
            {/* Top specular highlight */}
            <path
                d="M12 4.4L17.9 6.7V9.1C15.8 8.35 13.9 8.0 12 8.0C10.1 8.0 8.2 8.35 6.1 9.1V6.7L12 4.4Z"
                fill="#FFFFFF"
                fillOpacity="0.22"
            />
            {/* Center sheriff star */}
            <path
                d="M12 7.1L13.32 9.78L16.28 10.21L14.14 12.3L14.65 15.25L12 13.86L9.35 15.25L9.86 12.3L7.72 10.21L10.68 9.78L12 7.1Z"
                fill={`url(#${starId})`}
                stroke={isSheriff ? '#78350F' : '#1E3A8A'}
                strokeWidth="0.65"
                strokeLinejoin="round"
            />
        </svg>
    );
}
