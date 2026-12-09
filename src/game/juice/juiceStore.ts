import {
    FloatingTextItem,
    ComboState,
    createInitialComboState
} from './comboSystem';

type Listener = () => void;

class JuiceStore {
    private floatingItems: FloatingTextItem[] = [];
    private comboState: ComboState = createInitialComboState();
    private listeners = new Set<Listener>();

    getFloatingItems(): FloatingTextItem[] {
        return this.floatingItems;
    }

    getComboState(): ComboState {
        return this.comboState;
    }

    subscribe(fn: Listener): () => void {
        this.listeners.add(fn);
        return () => {
            this.listeners.delete(fn);
        };
    }

    private emit() {
        for (const l of this.listeners) {
            try {
                l();
            } catch (e) {
                console.error('[JuiceStore] listener error:', e);
            }
        }
    }

    addItems(newItems: FloatingTextItem[], now: number) {
        // Keep active items + new ones, capping at 30 items max to prevent DOM explosion
        const active = this.floatingItems.filter(item => (now - item.createdAt) < item.durationMs);
        this.floatingItems = [...active, ...newItems].slice(-30);
        this.emit();
    }

    setCombo(nextState: ComboState) {
        this.comboState = nextState;
        this.emit();
    }

    cleanup(now: number) {
        const remaining = this.floatingItems.filter(item => (now - item.createdAt) < item.durationMs);
        if (remaining.length !== this.floatingItems.length) {
            this.floatingItems = remaining;
            this.emit();
        }
    }
}

export const juiceStore = new JuiceStore();
