import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildStatusRows, countAvailable, formatCount } from '../src/rows.js';

const f = (id, status, state = 'online') => ({ id, state, ref: { status } });
const kit = (online) => ({
    online: { value: online },
    toggle: (o) => ({ type: 'toggle-header', ...o }),
    friend: (fr, key) => ({ type: 'friend-item', key, id: fr.id })
});
const header = (key, count, expanded = true) => ({ type: 'toggle-header', key, count, expanded });

const online = [f('a', 'active'), f('b', 'ask me'), f('c', 'join me'), f('d', 'busy'), f('e', 'ask me')];
const baseRows = () => [
    header('me-header'),
    header('online-header', 5),
    ...online.map((x) => ({ key: `online:${x.id}` })),
    header('active-header', 1),
    { key: 'active:z' },
    header('offline-header', 1),
    { key: 'offline:y' }
];
const state = { enabled: true, askCollapsed: false, busyCollapsed: false };
const opts = { askMe: 'Ask Me', busy: 'Do Not Disturb' };

test('Ask Me und DND landen als Gruppen ueber Active', () => {
    const out = buildStatusRows(baseRows(), kit(online), state, opts);
    assert.deepEqual(
        out.map((r) => r.key),
        [
            'me-header',
            'online-header',
            'online:a',
            'online:c',
            'mods-askme-header',
            'mods-askme:b',
            'mods-askme:e',
            'mods-busy-header',
            'mods-busy:d',
            'active-header',
            'active:z',
            'offline-header',
            'offline:y'
        ]
    );
    assert.equal(out.find((r) => r.key === 'online-header').count, 2);
    assert.equal(out.find((r) => r.key === 'mods-askme-header').count, 2);
});

test('eingeklappt: nur Kopfzeile', () => {
    const out = buildStatusRows(baseRows(), kit(online), { ...state, askCollapsed: true }, opts);
    assert.ok(out.some((r) => r.key === 'mods-askme-header' && r.expanded === false));
    assert.ok(!out.some((r) => r.key.startsWith('mods-askme:')));
});

test('ausgeschaltet oder niemand mit dem Status: unveraendert', () => {
    const rows = baseRows();
    assert.equal(buildStatusRows(rows, kit(online), { ...state, enabled: false }, opts), rows);
    const plain = [f('a', 'active')];
    const r2 = [header('online-header', 1), { key: 'online:a' }];
    assert.equal(buildStatusRows(r2, kit(plain), state, opts), r2);
});

test('Online-Gruppe eingeklappt bleibt eingeklappt, kein Active: Gruppen ans Ende', () => {
    const rows = [header('online-header', 3, false)];
    const out = buildStatusRows(rows, kit([f('a', 'active'), f('b', 'busy'), f('c', 'ask me')]), state, opts);
    assert.deepEqual(
        out.map((r) => r.key),
        ['online-header', 'mods-askme-header', 'mods-askme:c', 'mods-busy-header', 'mods-busy:b']
    );
});

test('nur Ask Me online: Online-Kopf faellt weg', () => {
    const rows = [header('online-header', 1), { key: 'online:b' }, header('active-header', 0)];
    const out = buildStatusRows(rows, kit([f('b', 'ask me')]), state, opts);
    assert.deepEqual(out.map((r) => r.key), ['mods-askme-header', 'mods-askme:b', 'active-header']);
});

test('Zaehler', () => {
    assert.equal(countAvailable([f('a', 'active'), f('b', 'join me'), f('c', 'busy'), f('d', 'active', 'offline')]), 2);
    assert.equal(formatCount(' (93/366) ', 20), ' (20/93/366) ');
    assert.equal(formatCount(' (20/93/366) ', 21), ' (21/93/366) ');
    assert.equal(formatCount('Freunde', 3), null);
});
