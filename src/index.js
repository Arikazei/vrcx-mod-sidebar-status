import { buildStatusRows, countAvailable, formatCount, isPerfLimited, locationOf } from './rows.js';
import { createPerfCache } from './perf.js';

export const MOD_VERSION = '0.3.0';
const STORE_KEY = 'vrcxMods.sidebarStatus';

/**
 * Sidebar Status
 *  - Zaehler im Freunde-Tab: (Online+Join Me / online / gesamt)
 *  - Ask Me und Do Not Disturb als eigene Gruppen ueber "Active"
 *    (braucht den Hook, den der Launcher in VRCXs JS setzt)
 *  - Gruen/Blau in privaten Instanzen als eigene Gruppe "Private"
 *  - Filter: Instanzen mit Avatar-Limit Poor oder strenger ausblenden
 *    (Online, Favoriten, Status-Gruppen und "Same Instance")
 *  - Schalter dafuer im Zahnrad-Menue der Freundesliste
 */
export default {
    id: 'sidebarstatus',
    name: 'Sidebar Status',
    version: MOD_VERSION,

    setup(ctx) {
        const friendStore = ctx.stores.friends;
        if (!friendStore) throw new Error('Friend-Store fehlt');

        // Zustand MUSS in VRCXs eigener Reaktivitaet liegen, sonst baut VRCX die
        // Liste beim Umschalten nicht neu: wir haengen ihn an den Pinia-Store.
        const saved = load();
        friendStore.__vrcxModsSidebarStatus = {
            enabled: saved.enabled ?? true,
            askCollapsed: !!saved.askCollapsed,
            busyCollapsed: !!saved.busyCollapsed,
            groupPrivate: saved.groupPrivate ?? !!saved.hidePrivateGreen,
            privCollapsed: !!saved.privCollapsed,
            hidePerfLimited: !!saved.hidePerfLimited,
            perf: {}
        };
        const state = friendStore.__vrcxModsSidebarStatus; // reaktiver Proxy von VRCX
        const persist = () =>
            save({
                enabled: state.enabled,
                askCollapsed: state.askCollapsed,
                busyCollapsed: state.busyCollapsed,
                groupPrivate: state.groupPrivate,
                privCollapsed: state.privCollapsed,
                hidePerfLimited: state.hidePerfLimited
            });
        const perf = createPerfCache(ctx, state.perf);

        /** Meine eigene Instanz wird nie ausgeblendet - da bin ich ja schon drin. */
        const myLocations = () => {
            const u = ctx.stores.user?.currentUser;
            return [u?.$locationTag, u?.$travelingToLocation, u?.location].filter(Boolean);
        };
        const limited = (tag) => {
            if (!tag || myLocations().includes(tag)) return false;
            return isPerfLimited(perf.rankOf(tag));
        };

        /** Wer wird in Online, Favoriten und den Status-Gruppen ausgeblendet? */
        const hide = (f) => state.hidePerfLimited && limited(locationOf(f));

        /** Ganze Instanz in "Same Instance" ausblenden? */
        const hideInstance = (tag, friends) => {
            if (!state.hidePerfLimited) return false;
            const t = tag && tag.startsWith('wrld_') ? tag : locationOf(friends[0]);
            return limited(t);
        };

        const de = (document.documentElement.lang || '').startsWith('de');
        const labels = {
            askMe: 'Ask Me',
            busy: 'Do Not Disturb',
            priv: de ? 'Privat' : 'Private',
            toggle: de ? 'Ask Me / DND gruppieren' : 'Group Ask Me / DND'
        };

        // Schalter im Zahnrad-Menue, in dieser Reihenfolge
        const switches = [
            { id: 'groups', key: 'enabled', label: labels.toggle },
            {
                id: 'private-group',
                key: 'groupPrivate',
                label: de ? 'Privat (Grün/Blau) gruppieren' : 'Group private Online / Join Me'
            },
            {
                id: 'perf-limit',
                key: 'hidePerfLimited',
                label: de ? 'Instanzen mit Avatar-Limit ausblenden' : 'Hide avatar-limited instances'
            }
        ];

        // ----------------------------------------------------- Listen-Hook
        let hookSeen = false;
        let hookFailed = false;
        const hooks = (globalThis.__vrcxModsHooks ||= {});
        hooks.sidebarRows = (rows, kit) => {
            hookSeen = true;
            try {
                return buildStatusRows(rows, kit, state, {
                    askMe: labels.askMe,
                    busy: labels.busy,
                    priv: labels.priv,
                    filtering: state.hidePerfLimited,
                    hide,
                    hideInstance,
                    onTogglePriv: () => {
                        state.privCollapsed = !state.privCollapsed;
                        persist();
                    },
                    onToggleAsk: () => {
                        state.askCollapsed = !state.askCollapsed;
                        persist();
                    },
                    onToggleBusy: () => {
                        state.busyCollapsed = !state.busyCollapsed;
                        persist();
                    }
                });
            } catch (err) {
                if (!hookFailed) ctx.error('Sidebar-Gruppen fehlgeschlagen, zeige VRCX-Original:', err);
                hookFailed = true;
                return rows;
            }
        };
        setTimeout(() => {
            if (!hookSeen) {
                ctx.warn('Sidebar-Hook nicht aktiv - im Launcher "Mods installieren / aktualisieren" ausfuehren');
            }
        }, 30000);

        // ----------------------------------------------------- Zaehler
        let countEl = null;
        let countObserver = null;

        const available = () => {
            try {
                return countAvailable(friendStore.friends?.values?.() ?? []);
            } catch {
                return null;
            }
        };

        const applyCount = () => {
            if (!countEl) return;
            const n = available();
            if (n === null) return;
            const next = formatCount(countEl.textContent, n);
            if (next && next !== countEl.textContent) {
                countEl.textContent = next;
                countEl.title = de ? 'Online + Join Me / online / gesamt' : 'Online + Join Me / online / total';
            }
        };

        const attachCount = () => {
            const el = document.querySelector('.sidebar-tab-count');
            if (el === countEl) return;
            countObserver?.disconnect();
            countEl = el;
            if (!el) return;
            countObserver = new MutationObserver(() => applyCount());
            countObserver.observe(el, { childList: true, characterData: true, subtree: true });
            applyCount();
        };

        setInterval(() => {
            attachCount();
            applyCount();
        }, 2000);
        attachCount();

        // ----------------------------------------------------- Schalter im Zahnrad-Menue
        const t = (key) => {
            try {
                return document.getElementById('root').__vue_app__.config.globalProperties.$t(key);
            } catch {
                return null;
            }
        };

        const setSwitch = (btn, on) => {
            const s = on ? 'checked' : 'unchecked';
            btn.setAttribute('aria-checked', String(on));
            btn.setAttribute('data-state', s);
            btn.querySelectorAll('[data-state]').forEach((n) => n.setAttribute('data-state', s));
        };

        // Feste Fallbacks, falls VRCXs Uebersetzung von aussen nicht erreichbar ist
        const FALLBACK = {
            'side_panel.settings.group_by_instance': ['Group by Instance', 'Nach Instanz gruppieren'],
            'side_panel.settings.same_instance_above_favorites': ['Prioritize Same Instance']
        };
        const labelsFor = (key) => [t(key), ...(FALLBACK[key] || [])].filter(Boolean).map((x) => x.trim());

        /** Zeile mit Schalter, deren Beschriftung passt - robust gegen andere data-slot-Namen. */
        const fieldRows = () => {
            const out = [];
            for (const sw of document.querySelectorAll('[role="switch"]')) {
                const field = sw.closest('[data-slot="field"], [role="group"]') || sw.parentElement;
                if (!field || field.closest('[data-vrcx-mods^="sidebarstatus"]')) continue;
                out.push({ field, sw, text: (field.textContent || '').trim(), aria: sw.getAttribute('aria-label') || '' });
            }
            return out;
        };

        const findField = (key) => {
            const wanted = labelsFor(key);
            if (!wanted.length) return null;
            for (const r of fieldRows()) {
                if (wanted.includes(r.text) || wanted.includes(r.aria.trim())) return r.field;
            }
            return null;
        };

        let diagDone = false;
        const diagnose = () => {
            if (diagDone) return;
            const rows = fieldRows();
            if (rows.length < 3) return; // Menue nicht offen
            diagDone = true;
            ctx.warn(
                'Zahnrad-Menue erkannt, aber "Group by Instance" nicht gefunden. Gesucht:',
                JSON.stringify(labelsFor('side_panel.settings.group_by_instance')),
                'Gefunden:',
                JSON.stringify(rows.map((r) => r.text || r.aria))
            );
        };

        const makeSwitch = (base, def) => {
            const el = base.cloneNode(true);
            el.setAttribute('data-vrcx-mods', `sidebarstatus-${def.id}`);
            const labelEl =
                el.querySelector('[data-slot="field-label"], label') ||
                [...el.querySelectorAll('*')].find(
                    (n) => !n.closest('[role="switch"]') && n.children.length === 0 && n.textContent.trim()
                );
            if (labelEl) {
                labelEl.textContent = def.label;
                labelEl.removeAttribute('for'); // zeigte sonst auf VRCXs Original-Schalter
            }
            el.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
            const btn = el.querySelector('[role="switch"]');
            btn.setAttribute('aria-label', def.label);
            btn.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                state[def.key] = !state[def.key];
                persist();
                setSwitch(btn, state[def.key]);
            });
            setSwitch(btn, !!state[def.key]);
            return el;
        };

        const injectSwitch = () => {
            const base = findField('side_panel.settings.group_by_instance');
            if (!base) return diagnose();
            let after = findField('side_panel.settings.same_instance_above_favorites') || base;
            const container = after.parentElement;

            for (const def of switches) {
                let el = container.querySelector(`:scope > [data-vrcx-mods="sidebarstatus-${def.id}"]`);
                if (!el) el = makeSwitch(base, def);
                if (after.nextElementSibling !== el) after.after(el);
                after = el;
            }
        };

        let pending = false;
        new MutationObserver(() => {
            if (pending) return;
            pending = true;
            requestAnimationFrame(() => {
                pending = false;
                try {
                    injectSwitch();
                } catch (err) {
                    ctx.warn('Schalter nicht eingefuegt:', err);
                }
            });
        }).observe(document.body, { childList: true, subtree: true });

        ctx.log(
            `Sidebar Status ${MOD_VERSION} aktiv (Gruppen ${state.enabled ? 'an' : 'aus'}, ` +
                `Privat-Gruppe ${state.groupPrivate ? 'an' : 'aus'}, Limit-Filter ${state.hidePerfLimited ? 'an' : 'aus'})`
        );
    }
};

function load() {
    try {
        return JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    } catch {
        return {};
    }
}

function save(value) {
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(value));
    } catch {
        /* egal - dann eben ohne Merken */
    }
}
