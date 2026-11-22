/**
 * Reine Logik fuer die Freundesliste - ohne VRCX testbar.
 *
 * VRCX baut die Seitenliste als flache Zeilen-Liste (virtuelles Scrolling):
 * Kopfzeilen { type: 'toggle-header', key: 'online-header', ... } und
 * Freundzeilen mit key 'online:<id>'. Wir sortieren die Zeilen nur um und
 * bauen neue Zeilen ausschliesslich mit VRCXs eigenen Bausteinen (toggle/friend),
 * damit Aussehen, Kontextmenue und Klicks identisch bleiben.
 */

export const STATUS = {
    askMe: 'ask me',
    busy: 'busy',
    green: 'active',
    blue: 'join me'
};

export function statusOf(friend) {
    return friend?.ref?.status ?? friend?.status ?? '';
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

/**
 * @param {Array} rows   VRCXs Zeilen
 * @param {{toggle: Function, friend: Function, online: {value: Array}}} kit
 * @param {{enabled: boolean, askCollapsed: boolean, busyCollapsed: boolean}} state
 * @param {{askMe: string, busy: string, onToggleAsk: Function, onToggleBusy: Function}} opts
 */
export function buildStatusRows(rows, kit, state, opts) {
    if (!state?.enabled || !Array.isArray(rows)) return rows;
    const list = kit?.online?.value;
    if (!Array.isArray(list) || !list.length) return rows;

    const ask = [];
    const busy = [];
    const rest = [];
    for (const f of list) {
        const s = statusOf(f);
        if (s === STATUS.askMe) ask.push(f);
        else if (s === STATUS.busy) busy.push(f);
        else rest.push(f);
    }
    if (!ask.length && !busy.length) return rows;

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

        if (!inserted && (key === 'active-header' || key === 'offline-header')) {
            result.push(...extra());
            inserted = true;
        }
        result.push(row);
    }
    if (!inserted) result.push(...extra());
    return result;
}
