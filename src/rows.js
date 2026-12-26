/**
 * Reine Logik fuer die Freundesliste - ohne VRCX testbar.
 *
 * VRCX baut die Seitenliste als flache Zeilen-Liste (virtuelles Scrolling):
 * Kopfzeilen { type: 'toggle-header', key: 'online-header', ... } und
 * Freundzeilen { type: 'friend-item', key: 'online:<id>', friend }. Wir sortieren
 * die Zeilen nur um bzw. lassen welche weg und bauen neue Zeilen ausschliesslich
 * mit VRCXs eigenen Bausteinen (toggle/friend), damit Aussehen, Kontextmenue und
 * Klicks identisch bleiben.
 */

export const STATUS = {
    askMe: 'ask me',
    busy: 'busy',
    green: 'active',
    blue: 'join me'
};

/** Avatar-Mindestrang einer Instanz, ab dem Very Poor nicht mehr rein darf. */
const PERF_LIMITED = new Set(['poor', 'medium', 'good', 'excellent']);

export function statusOf(friend) {
    return friend?.ref?.status ?? friend?.status ?? '';
}

export function locationOf(friend) {
    return friend?.ref?.$location?.tag ?? friend?.ref?.location ?? friend?.location ?? '';
}

export function isPrivateLocation(friend) {
    return friend?.ref?.$location?.isPrivate === true || locationOf(friend) === 'private';
}

/** Echte Instanz (wrld_...:...) - nur da gibt es Instanz-Einstellungen. */
export function isInstanceTag(tag) {
    return typeof tag === 'string' && tag.startsWith('wrld_') && tag.includes(':');
}

/** minimumAvatarPerformance aus der VRChat-API -> Poor oder strenger? */
export function isPerfLimited(rank) {
    return PERF_LIMITED.has(String(rank || '').toLowerCase());
}

/** Online (gruen) + Join Me (blau) unter den eingeloggten Freunden. */
export function countAvailable(friends) {
    let n = 0;
    for (const f of friends) {
        if (f?.state !== 'online') continue;
        const s = statusOf(f);
        if (s === STATUS.green || s === STATUS.blue) n++;
    }
    return n;
}

/** " (93/366) " -> " (20/93/366) " - bereits umgebaute Texte werden erkannt. */
export function formatCount(text, available) {
    const m = /\(\s*(?:\d+\/)?(\d+)\/(\d+)\s*\)/.exec(text || '');
    if (!m) return null;
    return text.replace(m[0], `(${available}/${m[1]}/${m[2]})`);
}

const isFriendRow = (row) => row?.type === 'friend-item';

/**
 * @param {Array} rows   VRCXs Zeilen
 * @param {{toggle: Function, friend: Function, online: {value: Array}}} kit
 * @param {{enabled: boolean, askCollapsed: boolean, busyCollapsed: boolean}} state
 * @param {{askMe: string, busy: string, onToggleAsk: Function, onToggleBusy: Function,
 *          hide?: Function, filtering?: boolean}} opts
 *   hide(friend) -> true blendet den Freund in Online, Favoriten und den
 *   Status-Gruppen aus (nicht in "Same Instance", Active, Offline).
 */
export function buildStatusRows(rows, kit, state, opts) {
    if (!Array.isArray(rows)) return rows;
    const groups = !!state?.enabled;
    const filtering = !!opts?.filtering && typeof opts.hide === 'function';
    if (!groups && !filtering) return rows;

    const hide = filtering ? opts.hide : () => false;
    const list = Array.isArray(kit?.online?.value) ? kit.online.value : [];
    const visible = list.filter((f) => !hide(f));

    const ask = [];
    const busy = [];
    const rest = [];
    for (const f of visible) {
        const s = statusOf(f);
        if (groups && s === STATUS.askMe) ask.push(f);
        else if (groups && s === STATUS.busy) busy.push(f);
        else rest.push(f);
    }
    // Nichts zu tun? Dann VRCXs Original unveraendert zurueck
    if (!ask.length && !busy.length && visible.length === list.length && !filtering) return rows;

    const extra = () => {
        const out = [];
        const section = (key, label, members, collapsed, onClick) => {
            if (!members.length) return;
            out.push(kit.toggle({ key: `${key}-header`, label, count: members.length, expanded: !collapsed, onClick }));
            if (collapsed) return;
            members.forEach((f, i) => out.push(kit.friend(f, `${key}:${f?.id ?? i}`)));
        };
        section('mods-askme', opts.askMe, ask, state.askCollapsed, opts.onToggleAsk);
        section('mods-busy', opts.busy, busy, state.busyCollapsed, opts.onToggleBusy);
        return out;
    };

    const result = [];
    let inserted = false;
    let vipRemoved = 0;
    for (const row of rows) {
        const key = String(row?.key ?? '');
        if (key.startsWith('online:')) continue; // werden neu aufgebaut

        if (key === 'online-header') {
            if (rest.length) {
                result.push({ ...row, count: rest.length });
                if (row.expanded) rest.forEach((f, i) => result.push(kit.friend(f, `online:${f?.id ?? i}`)));
            }
            continue;
        }

        if (filtering && isFriendRow(row) && key.startsWith('vip:') && hide(row.friend)) {
            vipRemoved++;
            continue;
        }

        if (!inserted && (key === 'active-header' || key === 'offline-header')) {
            if (groups) result.push(...extra());
            inserted = true;
        }
        result.push(row);
    }
    if (!inserted && groups) result.push(...extra());

    return vipRemoved ? recountFavorites(result) : result;
}

/**
 * Nach dem Ausblenden in den Favoriten: Zaehler der (Unter-)Gruppen anpassen,
 * leere Untergruppen und eine leere Favoriten-Gruppe ganz entfernen.
 * Eingeklappte Teile haben keine Zeilen - deren Zaehler bleiben wie von VRCX.
 */
export function recountFavorites(rows) {
    const headIdx = rows.findIndex((r) => r?.key === 'vip-header');
    if (headIdx < 0 || !rows[headIdx].expanded) return rows;

    // Ende des Favoriten-Blocks: naechste Kopfzeile, die nicht zu den Favoriten gehoert
    let end = headIdx + 1;
    while (end < rows.length) {
        const k = String(rows[end]?.key ?? '');
        if (k.startsWith('vip:') || k.startsWith('vip-subheader:')) end++;
        else break;
    }

    const block = rows.slice(headIdx + 1, end);
    const out = [];
    let total = 0;
    let hasSub = false;

    for (let i = 0; i < block.length; i++) {
        const row = block[i];
        const key = String(row?.key ?? '');
        if (key.startsWith('vip-subheader:')) {
            hasSub = true;
            let n = 0;
            let j = i + 1;
            while (j < block.length && String(block[j]?.key ?? '').startsWith('vip:')) {
                n++;
                j++;
            }
            const count = row.expanded ? n : row.count ?? 0;
            if (count > 0) {
                out.push({ ...row, count });
                total += count;
                for (let k = i + 1; k < j; k++) out.push(block[k]);
            }
            i = j - 1;
            continue;
        }
        out.push(row);
        if (!hasSub && key.startsWith('vip:')) total++;
    }

    const before = rows.slice(0, headIdx);
    const after = rows.slice(end);
    if (total === 0) return [...before, ...after];
    return [...before, { ...rows[headIdx], count: total }, ...out, ...after];
}
