# VRCX Mod: Sidebar Status

Teil von [vrcx-mod-launcher](https://github.com/Arikazei/vrcx-mod-launcher).

- **Ask Me** und **Do Not Disturb** als eigene Gruppen in der Freundesliste, direkt über „Active“
- Schalter dafür im Zahnrad-Menü der Freundesliste (unter „Group by Instance“)
- Zähler im Freunde-Tab: `(Online+Join Me / online / gesamt)`

## Wie es funktioniert

VRCX baut die Freundesliste intern zusammen. `patches.json` beschreibt einen einzeiligen
Hook, den der Launcher in VRCXs gebautes JS setzt (mit Backup, wird nach jedem VRCX-Update
neu gesetzt). Passt das Muster nach einem Update nicht mehr genau einmal, wird nichts
verändert und die Liste sieht aus wie im Original.

Der Hook ruft `globalThis.__vrcxModsHooks.sidebarRows(rows, { toggle, friend, online })` auf.
Neue Zeilen werden nur mit VRCXs eigenen Bausteinen gebaut, Aussehen und Klicks bleiben gleich.

```
npm test        # Logik-Tests (node:test)
npm run build   # dist/
```
