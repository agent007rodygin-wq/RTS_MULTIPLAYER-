import test from 'node:test';import assert from 'node:assert/strict';
import {confirmChatWrite,persistPublicChatMessage} from '../../src/game/chat/publicChatSend.js';
function harness(failure){let draft='';let removed=false,notified=false;return {get draft(){return draft},setDraft:v=>draft=v,getDraft:()=>draft,persist:async()=>{if(failure)throw failure},remove:()=>removed=true,notify:()=>notified=true,get removed(){return removed},get notified(){return notified}};}
test('failed write rolls back provisional message and restores unsent text',async()=>{const h=harness({status:403});assert.equal(await persistPublicChatMessage(h,'hello'),false);assert.equal(h.draft,'hello');assert.equal(h.removed,true);assert.equal(h.notified,true);});
test('failure never overwrites newly typed text; success does not roll back',async()=>{const h=harness({status:0});h.setDraft('new');await persistPublicChatMessage(h,'old');assert.equal(h.draft,'new');const good=harness();assert.equal(await persistPublicChatMessage(good,'hello'),true);assert.equal(good.removed,false);assert.equal(good.notified,false);});

test('a committed message with a lost response keeps the cleared draft', async () => {
    const chat = harness();
    chat.persist = () => confirmChatWrite(async () => { throw { status: 0 }; }, async () => true);
    assert.equal(await persistPublicChatMessage(chat, 'already delivered'), true);
    assert.equal(chat.draft, '');
    assert.equal(chat.removed, false);
    assert.equal(chat.notified, false);
});

test('a lost response with no confirmed message still preserves the unsent draft', async () => {
    const chat = harness();
    chat.persist = () => confirmChatWrite(async () => { throw { status: 503 }; }, async () => false);
    assert.equal(await persistPublicChatMessage(chat, 'still unsent'), false);
    assert.equal(chat.draft, 'still unsent');
});

test('a hung send aborts and can still be confirmed by the original message lookup', async () => {
    let writeSignal;
    await confirmChatWrite(signal => {
        writeSignal = signal;
        return new Promise(() => {});
    }, async signal => {
        assert.equal(writeSignal.aborted, true);
        assert.equal(signal.aborted, false);
        return true;
    }, { writeMs: 5 });
});

test('a hung write and confirmation both abort, restoring the draft', async () => {
    const chat = harness();
    const signals = [];
    const hang = signal => {
        signals.push(signal);
        return new Promise(() => {});
    };
    chat.persist = () => confirmChatWrite(hang, hang, { writeMs: 5, verifyMs: 5 });
    assert.equal(await persistPublicChatMessage(chat, 'retry text'), false);
    assert.equal(chat.draft, 'retry text');
    assert.deepEqual(signals.map(signal => signal.aborted), [true, true]);
});

test('a delivered record releases a pending send even when its HTTP response stays hung', async () => {
    let acknowledge;
    let signal;
    const confirmed = new Promise(resolve => { acknowledge = resolve; });
    const sending = confirmChatWrite(requestSignal => {
        signal = requestSignal;
        return new Promise(() => {});
    }, () => assert.fail('the stored record is already confirmed'), { confirmed });
    await Promise.resolve();
    acknowledge();
    await sending;
    assert.equal(signal.aborted, true);
});

test('retrying a timed-out write accepts an existing record with the same ID', async () => {
    let reads = 0;
    await confirmChatWrite(async () => {
        throw { status: 400, response: { data: { id: { code: 'validation_not_unique' } } } };
    }, async () => { reads++; return true; });
    assert.equal(reads, 1);
});

test('public chat rechecks a temporarily invisible message without resending it', async () => {
    let writes = 0;
    let reads = 0;
    await confirmChatWrite(async () => {
        writes++;
        throw { status: 408 };
    }, async () => ++reads === 2, { verifyMs: 100, verifyRetryMs: 1 });
    assert.equal(writes, 1);
    assert.equal(reads, 2);
});

test('normal public chat retries one unconfirmed transport failure with the same write', async () => {
    let writes = 0;
    let checks = 0;
    const chat = harness();
    chat.persist = () => confirmChatWrite(async () => {
        if (++writes === 1) throw { status: 408 };
    }, async () => { checks++; return false; }, { retryWrite: true });
    assert.equal(await persistPublicChatMessage(chat, 'retry once'), true);
    assert.equal(writes, 2);
    assert.equal(checks, 1);
    assert.equal(chat.notified, false);
});

test('automatic retry is bounded and never retries an explicit rejection or a confirmed record', async () => {
    for (const [status, stored, expectedWrites] of [[403, false, 1], [408, true, 1], [408, false, 2]]) {
        let writes = 0;
        const sending = confirmChatWrite(async () => { writes++; throw { status }; },
            async () => stored, { retryWrite: true });
        if (stored) await sending;
        else await assert.rejects(sending, error => error.status === status);
        assert.equal(writes, expectedWrites);
    }
});
