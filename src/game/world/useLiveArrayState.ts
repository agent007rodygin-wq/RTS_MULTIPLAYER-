import { useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { createLiveArrayView } from './liveArrayView';

// Keep the real React array outside App's large render closure. Each state
// change still gives App a new view identity for its existing memo dependencies.
export function useLiveArrayState<T>(): [T[], Dispatch<SetStateAction<T[]>>] {
    const [state, setState] = useState<T[]>([]);
    const current = useRef(state);
    current.current = state;
    const view = useMemo(() => createLiveArrayView(current), [state]);
    return [view, setState];
}
