import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/components/game/SystemModals.tsx', import.meta.url), 'utf8');
const start = source.indexOf('export interface BuildingLimitModalProps');
const code = ts.transpileModule(
    "import React from 'react';\n" + source.slice(start),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } },
).outputText;
const react = {
    memo: (component, compare) => Object.assign(component, { compare }),
    createElement: (type, props, ...children) => ({ type, props, children }),
};
const context = { exports: {}, require: () => ({ default: react }), rubyImageUrl: '', permitGuideImageUrl: '', useNotificationText: () => text => text };
vm.runInNewContext(code, context);
const Modal = context.exports.BuildingLimitModal;
function find(node, predicate) {
    if (!node || typeof node !== 'object') return;
    if (predicate(node)) return node;
    return (Array.isArray(node) ? node : node.children || []).map(child => find(child, predicate)).find(Boolean);
}

test('the bought permit pack turns grey and reads purchased on the button itself', () => {
    const pending = { data: { currentLimit: 10 }, playerRubies: 10, isBuyingBuildingPermit: true, confirmedPermitPack: null };
    const bought = { ...pending, confirmedPermitPack: 5 };
    assert.equal(Modal.compare(pending, bought), false);
    const button = find(Modal(bought), node => node.type === 'button' && node.props.key === 5);
    assert.equal(button.props.disabled, true);
    assert.equal(button.props.style.background, '#475569');
    assert.equal(find(button, node => node.type === 'span').children[0], 'Куплено');
});
