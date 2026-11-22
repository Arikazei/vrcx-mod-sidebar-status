import { buildStatusRows, countAvailable, formatCount } from './rows.js';

export const MOD_VERSION = '0.1.0';
const STORE_KEY = 'vrcxMods.sidebarStatus';

/**
 * Sidebar Status
 *  - Zaehler im Freunde-Tab: (Online+Join Me / online / gesamt)
 *  - Ask Me und Do Not Disturb als eigene Gruppen ueber "Active"
 *    (braucht den Hook, den der Launcher in VRCXs JS setzt)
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
            busyCollapsed: !!saved.busyCollapsed
        };
        const state = friendStore.__vrcxModsSidebarStatus; // reaktiver Proxy von VRCX
        const persist = () =>
            save({ enabled: state.enabled, askCollapsed: state.askCollapsed, busyCollapsed: state.busyCollapsed });

        const de = (document.documentElement.lang || '').startsWith('de');
        const labels = {
            askMe: 'Ask Me',
            busy: 'Do Not Disturb',
            toggle: de ? 'Ask Me / DND gruppieren' : 'Group Ask Me / DND'
        };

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

        const findField = (label) => {
            if (!label) return null;
            for (const field of document.querySelectorAll('[data-slot="field"]')) {
                if (field.getAttribute('data-vrcx-mods')) continue;
                const sw = field.querySelector('[role="switch"]');
                if (!sw) continue;
                const text = field.querySelector('[data-slot="field-label"]')?.textContent?.trim();
                if (text === label || sw.getAttribute('aria-label') === label) return field;
            }
            return null;
        };

        const injectSwitch = () => {
            const base = findField(t('side_panel.settings.group_by_instance'));
            if (!base) return;
            const after = findField(t('side_panel.settings.same_instance_above_favorites')) || base;
            const container = after.parentElement;
            let ours = container.querySelector(':scope > [data-vrcx-mods="sidebarstatus"]');

            if (!ours) {
                ours = base.cloneNode(true);
                ours.setAttribute('data-vrcx-mods', 'sidebarstatus');
                const labelEl = ours.querySelector('[data-slot="field-label"]');
                if (labelEl) {
                    labelEl.textContent = labels.toggle;
                    labelEl.removeAttribute('for'); // zeigte sonst auf VRCXs Original-Schalter
                }
                ours.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
                const btn = ours.querySelector('[role="switch"]');
                btn.setAttribute('aria-label', labels.toggle);
                btn.removeAttribute('id');
                btn.addEventListener('click', (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    state.enabled = !state.enabled;
                    persist();
                    setSwitch(btn, state.enabled);
                });
                setSwitch(btn, state.enabled);
            }
            if (after.nextElementSibling !== ours) after.after(ours);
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

        ctx.log(`Sidebar Status ${MOD_VERSION} aktiv (Gruppen ${state.enabled ? 'an' : 'aus'})`);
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
