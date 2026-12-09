import type { RefObject } from 'react';

// This view keeps a stable ref rather than retaining the array from the render
// that created it. App callbacks can therefore keep older views cheaply.
export function createLiveArrayView<T>(source: RefObject<T[]>): T[] {
    return new Proxy([] as T[], {
        get(_target, key) {
            const current = source.current;
            const value = Reflect.get(current, key, current);
            return typeof value === 'function' && key !== 'constructor'
                ? value.bind(current)
                : value;
        },
        has(_target, key) {
            return key in source.current;
        },
        ownKeys() {
            return Reflect.ownKeys(source.current);
        },
        getOwnPropertyDescriptor(_target, key) {
            return Reflect.getOwnPropertyDescriptor(source.current, key);
        },
        set(_target, key, value) {
            return Reflect.set(source.current, key, value);
        },
    });
}
