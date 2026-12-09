import React, { useSyncExternalStore } from 'react';

export interface MapTooltipState {
    visible: boolean;
    x: number;
    y: number;
    content: React.ReactNode | null;
}

const HIDDEN_TOOLTIP: MapTooltipState = { visible: false, x: 0, y: 0, content: null };

let currentTooltip: MapTooltipState = HIDDEN_TOOLTIP;
const listeners = new Set<() => void>();

export const mapTooltipStore = {
    getSnapshot: (): MapTooltipState => currentTooltip,
    subscribe: (listener: () => void): (() => void) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    },
    show: (x: number, y: number, content: React.ReactNode) => {
        currentTooltip = { visible: true, x, y, content };
        listeners.forEach((l) => l());
    },
    hide: () => {
        if (!currentTooltip.visible) return;
        currentTooltip = HIDDEN_TOOLTIP;
        listeners.forEach((l) => l());
    },
};

export const MapHoverTooltip: React.FC<{
    tooltipRef?: React.RefObject<HTMLDivElement | null>;
}> = React.memo(({ tooltipRef }) => {
    const tooltip = useSyncExternalStore(
        mapTooltipStore.subscribe,
        mapTooltipStore.getSnapshot,
        mapTooltipStore.getSnapshot,
    );

    if (!tooltip.visible) return null;

    return (
        <div
            ref={tooltipRef}
            className="absolute bg-gray-900/80 backdrop-blur-sm border border-gray-600 rounded-lg p-2 text-sm text-white pointer-events-none shadow-lg"
            style={{ transform: `translate(${tooltip.x + 15}px, ${tooltip.y + 15}px)` }}
        >
            {tooltip.content}
        </div>
    );
});
