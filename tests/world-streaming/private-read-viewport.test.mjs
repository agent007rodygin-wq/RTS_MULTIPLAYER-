import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/components/game/ChatModals.tsx', import.meta.url), 'utf8');
const start = source.indexOf('    const pendingReadIdsRef =');
const end = source.indexOf('    const scrollToBottom', start);
const script = new vm.Script(ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText);

test('a scrolled-up or hidden conversation acknowledges only incoming rows brought into view', async () => {
    const old = { id: 'old' };
    const newest = { id: 'new' };
    const outgoing = { id: 'out' };
    const roots = [];
    const observed = [];
    const receipts = [];
    const root = {};
    let cleanup, deliver, onVisibilityChange, disconnected = false;
    const document = {
        hidden: false,
        addEventListener: (_, callback) => { onVisibilityChange = callback; },
        removeEventListener: () => { onVisibilityChange = undefined; },
    };
    const messages = [
        { id: 'old', senderId: 'other', receiverId: 'self' },
        { id: 'new', senderId: 'other', receiverId: 'self' },
        { id: 'out', senderId: 'self', receiverId: 'other' },
    ];
    script.runInNewContext({
        useRef: current => ({ current }), useState: current => [current, () => {}], useEffect: effect => { cleanup = effect(); },
        isOpen: true, isCollapsed: false, conversationKey: 'chat', historyCount: 10,
        messagesContainerRef: { current: root }, user: { uid: 'self' }, document,
        messageElementsRef: { current: new Map([['old', old], ['new', newest], ['out', outgoing]]) },
        renderedMessages: messages, privateMessages: messages, onMarkMessagesRead: async ids => receipts.push(Array.from(ids)),
        IntersectionObserver: class {
            constructor(callback, options) { deliver = callback; roots.push(options.root); }
            observe(node) { observed.push(node); }
            takeRecords() { return []; }
            disconnect() { disconnected = true; }
        },
    });
    assert.deepEqual(roots, [root]);
    assert.deepEqual(observed, [old, newest]);
    deliver([{ target: old, isIntersecting: true, intersectionRatio: 1 }, { target: newest, isIntersecting: false }]);
    assert.deepEqual(receipts, [['old']]);
    await new Promise(resolve => setImmediate(resolve));
    document.hidden = true;
    deliver([{ target: old, isIntersecting: false }, { target: newest, isIntersecting: true, intersectionRatio: 0.5 }]);
    assert.deepEqual(receipts, [['old']]);
    document.hidden = false;
    onVisibilityChange();
    assert.deepEqual(receipts, [['old'], ['new']]);
    cleanup();
    assert.equal(disconnected, true);
    assert.equal(onVisibilityChange, undefined);
});
