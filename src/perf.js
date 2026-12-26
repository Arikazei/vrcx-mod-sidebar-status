import { isInstanceTag } from './rows.js';

/**
 * Avatar-Mindestrang (minimumAvatarPerformance) je Instanz.
 *
 * Die Freundesliste kennt nur den Instanz-Tag - der Rang steht erst in der
 * Instanz-Antwort der VRChat-API. Die Liste wird aber synchron gebaut: Unbekanntes
 * gilt deshalb erst einmal als "nicht begrenzt", wird im Hintergrund nachgeladen
 * und landet in einem reaktiven Objekt von VRCX - dadurch baut VRCX die Liste
 * von selbst neu, sobald die Antwort da ist.
 */
export function createPerfCache(ctx, reactiveStore, { gapMs = 700, retryMs = 10 * 60 * 1000, max = 400 } = {}) {
    const ranks = reactiveStore; // tag -> 'None' | 'Poor' | ... (reaktiv, VRCX)
    const failedAt = new Map(); // tag -> Zeitpunkt des letzten Fehlschlags
    const queue = [];
    const queued = new Set();
    let running = false;

    async function pump() {
        if (running) return;
        running = true;
        try {
            while (queue.length) {
                const tag = queue.shift();
                queued.delete(tag);
                try {
                    const json = await ctx.api.getInstance(tag);
                    if (json) {
                        ranks[tag] = json.minimumAvatarPerformance || 'None';
                        failedAt.delete(tag);
                    } else {
                        failedAt.set(tag, Date.now());
                    }
                } catch {
                    failedAt.set(tag, Date.now());
                }
                if (queue.length) await new Promise((r) => setTimeout(r, gapMs));
            }
        } finally {
            running = false;
        }
        trim();
    }

    function trim() {
        const keys = Object.keys(ranks);
        if (keys.length <= max) return;
        for (const k of keys.slice(0, keys.length - max)) delete ranks[k];
    }

    /** Rang lesen (reaktiv). Unbekannt -> null und Abfrage einplanen. */
    function rankOf(tag) {
        if (!isInstanceTag(tag)) return null;
        const rank = ranks[tag];
        if (rank !== undefined) return rank;
        const failed = failedAt.get(tag);
        if (!queued.has(tag) && (!failed || Date.now() - failed > retryMs)) {
            queued.add(tag);
            queue.push(tag);
            // nicht waehrend VRCX die Liste berechnet ins Reaktive schreiben
            setTimeout(pump, 0);
        }
        return null;
    }

    return { rankOf };
}
