import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildStatusRows, isPerfLimited, isPrivateLocation, recountFavorites } from '../src/rows.js';

const f = (id, status, location = 'wrld_x:1') => ({
    id,
    state: 'online',
    ref: { status, location, $location: { tag: location, isPrivate: location === 'private' } }
});
const kit = (online) => ({
    online: { value: online },
    toggle: (o) => ({ type: 'toggle-header', ...o }),
    friend: (fr, key) => ({ type: 'friend-item', key, friend: fr })
});
const header = (key, count, expanded = true) => ({ type: 'toggle-header', key, count, expanded });
const row = (prefix, fr) => ({ type: 'friend-item', key: `${prefix}:${fr.id}`, friend: fr });
const opts = (hide) => ({ askMe: 'Ask Me', busy: 'Do Not Disturb', filtering: true, hide });
const off = { enabled: false };

const privGreen = (fr) => fr.ref.status === 'active' && isPrivateLocation(fr);

test('Gruen und Blau in privat landen in eigener Gruppe "Private", Ask Me bleibt Ask Me', () => {
    const online = [
        f('a', 'active', 'private'),
        f('b', 'active'),
        f('c', 'join me', 'private'),
        f('d', 'ask me', 'private')
    ];
    const rows = [header('online-header', 4), ...online.map((x) => row('online', x)), header('active-header', 0)];
    const out = buildStatusRows(rows, kit(online), { enabled: true, groupPrivate: true }, {
        askMe: 'Ask Me',
        busy: 'Do Not Disturb',
        priv: 'Private'
    });
    assert.deepEqual(out.map((r) => r.key), [
        'online-header',
        'online:b',
        'mods-private-header',
        'mods-private:a',
        'mods-private:c',
        'mods-askme-header',
        'mods-askme:d',
        'active-header'
    ]);
    assert.equal(out[0].count, 1);
    assert.equal(out[2].label, 'Private');
});

test('Same Instance: begrenzte Instanz faellt samt Freunden weg, Zaehler = Instanzen', () => {
    const a = f('a', 'active', 'wrld_lim:1');
    const b = f('b', 'active', 'wrld_ok:2');
    const rows = [
        header('same-instance-header', 2),
        { type: 'instance-header', key: 'instance:wrld_lim:1', count: 1 },
        row('instance:wrld_lim:1', a),
        { type: 'instance-header', key: 'instance:wrld_ok:2', count: 1 },
        row('instance:wrld_ok:2', b),
        header('active-header', 0)
    ];
    const hideInstance = (tag) => tag === 'wrld_lim:1';
    const out = buildStatusRows(rows, kit([]), off, { ...opts(() => false), hideInstance });
    assert.deepEqual(out.map((r) => r.key), [
        'same-instance-header',
        'instance:wrld_ok:2',
        'instance:wrld_ok:2:b',
        'active-header'
    ]);
    assert.equal(out[0].count, 1);
});

test('Favoriten mit Untergruppen: Zaehler stimmen, leere Untergruppe faellt weg', () => {
    const p = f('p', 'active', 'private');
    const q = f('q', 'active');
    const r = f('r', 'active', 'private');
    const rows = [
        header('vip-header', 3),
        header('vip-subheader:g1', 2),
        row('vip', p),
        row('vip', q),
        header('vip-subheader:g2', 1),
        row('vip', r),
        header('active-header', 2)
    ];
    const out = buildStatusRows(rows, kit([]), off, opts(privGreen));
    assert.deepEqual(out.map((x) => x.key), ['vip-header', 'vip-subheader:g1', 'vip:q', 'active-header']);
    assert.equal(out[0].count, 1);
    assert.equal(out[1].count, 1);
});

test('Favoriten flach, alle ausgeblendet: Favoriten-Kopf verschwindet', () => {
    const p = f('p', 'active', 'private');
    const rows = [header('vip-header', 1), row('vip', p), header('active-header', 2)];
    const out = buildStatusRows(rows, kit([]), off, opts(privGreen));
    assert.deepEqual(out.map((x) => x.key), ['active-header']);
});

test('eingeklappte Untergruppe behaelt VRCXs Zaehler', () => {
    const rows = [header('vip-header', 5), header('vip-subheader:g1', 4, false), header('vip-subheader:g2', 1), { key: 'vip:z', type: 'friend-item' }];
    const out = recountFavorites(rows);
    assert.equal(out[0].count, 5);
    assert.equal(out[1].count, 4);
});

test('Status-Gruppen und Filter zusammen', () => {
    const limited = new Set(['wrld_lim:1']);
    const hide = (fr) => limited.has(fr.ref.location);
    const online = [f('a', 'ask me', 'wrld_lim:1'), f('b', 'ask me'), f('c', 'busy'), f('d', 'active')];
    const rows = [header('online-header', 4), ...online.map((x) => row('online', x)), header('active-header', 0)];
    const out = buildStatusRows(rows, kit(online), { enabled: true }, opts(hide));
    assert.deepEqual(out.map((x) => x.key), [
        'online-header',
        'online:d',
        'mods-askme-header',
        'mods-askme:b',
        'mods-busy-header',
        'mods-busy:c',
        'active-header'
    ]);
});

test('Avatar-Limit: Poor und strenger', () => {
    for (const r of ['Poor', 'Medium', 'Good', 'Excellent']) assert.equal(isPerfLimited(r), true);
    for (const r of ['None', '', null, undefined, 'VeryPoor']) assert.equal(isPerfLimited(r), false);
});
