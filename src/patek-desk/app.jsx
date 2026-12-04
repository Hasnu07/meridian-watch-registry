// Patek Desk — pricing & negotiation terminal (embedded in the dashboard via iframe).
// Compiled ahead of time by scripts/build.js (esbuild) into public/js/patek-desk.js;
// React is bundled in, so the page needs no runtime Babel or CDN imports.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';

/* =============================================================================
   PATEK DESK — pricing & negotiation terminal
   Direct port of PatekDesk.jsx, UI kept intact. lucide-react icons replaced
   with a tiny inline-SVG <Icon name="..."/> so the page has zero npm deps.
   window.storage is shimmed onto localStorage so the original persistence
   call sites (await window.storage.get/set) work unchanged.
   ============================================================================= */

// ── window.storage shim — server-backed, per-user, syncs across devices ──
// Persists to /api/patek-desk (the per-user settings table) so the price
// list + FX follow the logged-in account: open the desk from any PC and
// the same data loads. Falls back to localStorage when the API is
// unreachable (e.g. the page opened standalone outside the dashboard, or
// a transient network error) so the tool still works offline. The local
// copy doubles as an offline cache that's refreshed on every successful
// save. The original app's call sites (await window.storage.get/set with
// STORE_KEY) are unchanged — only the backing store moved.
if (!window.storage) {
  window.storage = {
    get: async (k) => {
      // Server first (authenticated via same-origin session cookie)
      try {
        const r = await fetch('/api/patek-desk', { credentials: 'same-origin' });
        if (r.ok) {
          const d = await r.json();
          if (d && d.value != null) {
            try { localStorage.setItem(k, d.value); } catch {}   // refresh cache
            return { value: d.value };
          }
          return null;   // account has no saved data yet → app loads SEED
        }
      } catch {}
      // Fallback: local cache
      try { const v = localStorage.getItem(k); return v != null ? { value: v } : null; }
      catch { return null; }
    },
    set: async (k, v) => {
      // Write-through: server + local cache
      try {
        await fetch('/api/patek-desk', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: v }),
        });
      } catch {}
      try { localStorage.setItem(k, v); } catch {}
    },
  };
}

// ── Inline SVG icons (replaces lucide-react). 24x24, stroke-based, weight 2. ──
const ICON_PATHS = {
  plus:        '<path d="M12 5v14M5 12h14"/>',
  x:           '<path d="M18 6 6 18M6 6l12 12"/>',
  trash:       '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  search:      '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  calculator:  '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="14" x2="16" y2="18"/><path d="M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01"/>',
  database:    '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/>',
  settings:    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  download:    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload:      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  layers:      '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  percent:     '<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  coins:       '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.71.71-2.83 2.83"/>',
};
function Icon({ name, size = 16, color = 'currentColor', style }) {
  const path = ICON_PATHS[name];
  if (!path) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
         stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         style={style} dangerouslySetInnerHTML={{ __html: path }} />
  );
}
// Aliases mirroring the original lucide-react imports
const Plus        = (p) => <Icon name="plus"        {...p} />;
const X           = (p) => <Icon name="x"           {...p} />;
const Trash2      = (p) => <Icon name="trash"       {...p} />;
const Search      = (p) => <Icon name="search"      {...p} />;
const Calculator  = (p) => <Icon name="calculator"  {...p} />;
const Database    = (p) => <Icon name="database"    {...p} />;
const Settings    = (p) => <Icon name="settings"    {...p} />;
const ChevronDown = (p) => <Icon name="chevronDown" {...p} />;
const Download    = (p) => <Icon name="download"    {...p} />;
const Upload      = (p) => <Icon name="upload"      {...p} />;
const Layers      = (p) => <Icon name="layers"      {...p} />;
const Percent     = (p) => <Icon name="percent"     {...p} />;
const Coins       = (p) => <Icon name="coins"       {...p} />;

// ── App constants (unchanged from JSX) ────────────────────────────────────
const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF'];
const SYM = { EUR: '€', USD: '$', GBP: '£', CHF: 'CHF ' };

const COUNTRIES = [
  { code: 'IT', name: 'Italy',       flag: '🇮🇹', cur: 'EUR' },
  { code: 'UK', name: 'England',     flag: '🇬🇧', cur: 'GBP' },
  { code: 'CH', name: 'Switzerland', flag: '🇨🇭', cur: 'CHF' },
  { code: 'DE', name: 'Germany',     flag: '🇩🇪', cur: 'EUR' },
  { code: 'ES', name: 'Spain',       flag: '🇪🇸', cur: 'EUR' },
];
const CUR_OF = Object.fromEntries(COUNTRIES.map(c => [c.code, c.cur]));

const STORE_KEY = 'PATEK_DESK_V2';

// The price list grows with each QC sheet: references in SEED that an
// account's saved list does not have yet are slipped in (after the same
// neighbour as in SEED, else at the end), so Jhonny and Robin get the new
// pieces without losing a market price, an edit or a piece of their own.
// Matched by reference; nothing already saved is touched — except that a
// saved piece gains the name / edition / run of its SEED twin where it has
// none yet (a field the user cleared is '' or 0, not missing, and stays so).
const SEED_EXTRAS = ['name', 'edition', 'pieces'];
function withNewSeedRefs(saved) {
  const key = w => String(w.ref || '').trim().toUpperCase();
  const have = new Set(saved.map(key));
  const seedOf = new Map(SEED.watches.filter(w => SEED_EXTRAS.some(f => w[f] != null)).map(w => [key(w), w]));
  let changed = false;
  saved = saved.map(w => {
    const s = seedOf.get(key(w));
    if (!s) return w;
    const add = {};
    for (const f of SEED_EXTRAS) if (w[f] === undefined && s[f] != null) add[f] = s[f];
    if (!Object.keys(add).length) return w;
    changed = true;
    return { ...w, ...add };
  });
  if (!SEED.watches.some(w => !have.has(key(w)))) return saved;
  const out = [...saved];
  SEED.watches.forEach((w, i) => {
    if (have.has(key(w))) return;
    const before = i > 0 ? out.findIndex(x => key(x) === key(SEED.watches[i - 1])) : -1;
    out.splice(before >= 0 ? before + 1 : out.length, 0, { ...w, list: { ...w.list } });
    have.add(key(w));
  });
  return out;
}
const DEFAULT_FX = { EUR: 1, USD: 0.92, GBP: 1.18, CHF: 1.05 };

const SEED = {
  // Full Patek Philippe price list (191 references) parsed from the QC
  // PRICES sheet ("Stock Listing - Complete - QC Prices", 30 Oct 2026). List prices are per-country in native currency:
  //   IT/DE/ES = EUR, UK = GBP, CH = CHF.  market is left 0 (no secondary
  //   market data in the source sheet) for the user to fill per deal.
  // This SEED is the default for any account with no saved data, so the
  // catalogue appears on first load from any PC.
  // The seven limited editions of the WATCH ART Grand Exhibition Milano 2026
  // (prices as on patek.com for Italy, 4 Dec 2026 — the same as the QC sheet)
  // also carry their name, `edition` and the size of the run (`pieces`); the
  // Desk shows those as a "New · Milano 2026" tag.
  watches: [
    { id: 'w_5167A001', ref: "5167A-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 25899, UK: 22000, CH: 21800, DE: 25262, ES: 25686 } },
    { id: 'w_5167A014', ref: "5167A-014", model: "Aquanaut", name: "Aquanaut Date, Sweep Seconds", edition: 'Milano 2026', pieces: 250, market: 0, marketCur: 'EUR', list: { IT: 41580, UK: 35330, CH: 35000, DE: 40557, ES: 41239 } },
    { id: 'w_5167R001', ref: "5167R-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 50846, UK: 43200, CH: 42800, DE: 49596, ES: 50429 } },
    { id: 'w_5164G001', ref: "5164G-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 68072, UK: 57830, CH: 57300, DE: 66398, ES: 67514 } },
    { id: 'w_5164R001', ref: "5164R-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 68072, UK: 57830, CH: 57300, DE: 66398, ES: 67514 } },
    { id: 'w_5168G001', ref: "5168G-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 55004, UK: 46730, CH: 46300, DE: 53652, ES: 54553 } },
    { id: 'w_5168G010', ref: "5168G-010", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 55004, UK: 46730, CH: 46300, DE: 53652, ES: 54553 } },
    { id: 'w_5968A001', ref: "5968A-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 58687, UK: 49860, CH: 49400, DE: 57244, ES: 58206 } },
    { id: 'w_5968G001', ref: "5968G-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 84466, UK: 71760, CH: 71100, DE: 82389, ES: 83774 } },
    { id: 'w_5968G010', ref: "5968G-010", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 84466, UK: 71760, CH: 71100, DE: 82389, ES: 83774 } },
    { id: 'w_5968R001', ref: "5968R-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 84466, UK: 71760, CH: 71100, DE: 82389, ES: 83774 } },
    { id: 'w_5072R001', ref: "5072R-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 117730, UK: 100010, CH: 99100, DE: 114835, ES: 116765 } },
    { id: 'w_5261R001', ref: "5261R-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 68785, UK: 58440, CH: 57900, DE: 67093, ES: 68221 } },
    { id: 'w_5267200A001', ref: "5267/200A-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 23404, UK: 19890, CH: 19700, DE: 22828, ES: 23212 } },
    { id: 'w_5267200A010', ref: "5267/200A-010", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 23404, UK: 19890, CH: 19700, DE: 22828, ES: 23212 } },
    { id: 'w_5267200A011', ref: "5267/200A-011", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 23404, UK: 19890, CH: 19700, DE: 22828, ES: 23212 } },
    { id: 'w_5268200R010', ref: "5268/200R-010", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 60350, UK: 51270, CH: 50800, DE: 58866, ES: 59855 } },
    { id: 'w_5268461G001', ref: "5268/461G-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 254467, UK: 216170, CH: 214200, DE: 248209, ES: 252381 } },
    { id: 'w_5269R001', ref: "5269R-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 38135, UK: 32400, CH: 32100, DE: 37197, ES: 37822 } },
    { id: 'w_7968300R001', ref: "7968/300R-001", model: "Aquanaut", market: 0, marketCur: 'EUR', list: { IT: 237360, UK: 201640, CH: 199800, DE: 231523, ES: 235414 } },
    { id: 'w_49101200A001', ref: "4910/1200A-001", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 17107, UK: 14540, CH: 14400, DE: 16687, ES: 16967 } },
    { id: 'w_49101200A010', ref: "4910/1200A-010", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 17107, UK: 14540, CH: 14400, DE: 16687, ES: 16967 } },
    { id: 'w_49101200A011', ref: "4910/1200A-011", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 17107, UK: 14540, CH: 14400, DE: 16687, ES: 16967 } },
    { id: 'w_73001200A001', ref: "7300/1200A-001", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 31244, UK: 26550, CH: 26300, DE: 30476, ES: 30988 } },
    { id: 'w_73001200A010', ref: "7300/1200A-010", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 31244, UK: 26550, CH: 26300, DE: 30476, ES: 30988 } },
    { id: 'w_73001200A011', ref: "7300/1200A-011", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 31244, UK: 26550, CH: 26300, DE: 30476, ES: 30988 } },
    { id: 'w_73001200R001', ref: "7300/1200R-001", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 56667, UK: 48140, CH: 47700, DE: 55274, ES: 56203 } },
    { id: 'w_73001200R010', ref: "7300/1200R-010", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 56667, UK: 48140, CH: 47700, DE: 55274, ES: 56203 } },
    { id: 'w_73401R001', ref: "7340/1R-001", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 126046, UK: 107080, CH: 106100, DE: 122946, ES: 125012 } },
    { id: 'w_73401R010', ref: "7340/1R-010", model: "Twenty~4", market: 0, marketCur: 'EUR', list: { IT: 126046, UK: 107080, CH: 106100, DE: 122946, ES: 125012 } },
    { id: 'w_57121R001', ref: "5712/1R-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 92782, UK: 78820, CH: 78100, DE: 90501, ES: 92022 } },
    { id: 'w_57261A014', ref: "5726/1A-014", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 59637, UK: 50670, CH: 50200, DE: 58171, ES: 59148 } },
    { id: 'w_5726A001', ref: "5726A-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 54173, UK: 46020, CH: 45600, DE: 52840, ES: 53729 } },
    { id: 'w_58111G001', ref: "5811/1G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 77932, UK: 66210, CH: 65600, DE: 76016, ES: 77293 } },
    { id: 'w_58111460G001', ref: "5811/1460G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 667172, UK: 566750, CH: 561600, DE: 650766, ES: 661704 } },
    { id: 'w_57401G001', ref: "5740/1G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 169169, UK: 143710, CH: 142400, DE: 165010, ES: 167783 } },
    { id: 'w_59801400G010', ref: "5980/1400G-010", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 728235, UK: 618620, CH: 613000, DE: 710327, ES: 722265 } },
    { id: 'w_59801400R011', ref: "5980/1400R-011", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 728235, UK: 618620, CH: 613000, DE: 710327, ES: 722265 } },
    { id: 'w_598060G001', ref: "5980/60G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 85298, UK: 72460, CH: 71800, DE: 83200, ES: 84599 } },
    { id: 'w_59901A011', ref: "5990/1A-011", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 73062, UK: 62070, CH: 61500, DE: 71265, ES: 72463 } },
    { id: 'w_59901R001', ref: "5990/1R-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 132461, UK: 112530, CH: 111500, DE: 129203, ES: 131375 } },
    { id: 'w_59901400G001', ref: "5990/1400G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 1654862, UK: 1405770, CH: 1393000, DE: 1614169, ES: 1641298 } },
    { id: 'w_59901421G001', ref: "5990/1421G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 1853493, UK: 1574510, CH: 1560200, DE: 1807915, ES: 1838300 } },
    { id: 'w_59901422G001', ref: "5990/1422G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 1912892, UK: 1624970, CH: 1610200, DE: 1865854, ES: 1897213 } },
    { id: 'w_59901423G001', ref: "5990/1423G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 2567352, UK: 2180910, CH: 2161100, DE: 2504221, ES: 2546308 } },
    { id: 'w_70101G013', ref: "7010/1G-013", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 62845, UK: 53390, CH: 52900, DE: 61299, ES: 62330 } },
    { id: 'w_70101R013', ref: "7010/1R-013", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 62845, UK: 53390, CH: 52900, DE: 61299, ES: 62330 } },
    { id: 'w_7010G013', ref: "7010G-013", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 44312, UK: 37650, CH: 37300, DE: 43223, ES: 43949 } },
    { id: 'w_7010R013', ref: "7010R-013", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 44312, UK: 37650, CH: 37300, DE: 43223, ES: 43949 } },
    { id: 'w_71181A001', ref: "7118/1A-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 34096, UK: 28970, CH: 28700, DE: 33257, ES: 33816 } },
    { id: 'w_71181A011', ref: "7118/1A-011", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 34096, UK: 28970, CH: 28700, DE: 33257, ES: 33816 } },
    { id: 'w_71181200A001', ref: "7118/1200A-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 43481, UK: 36940, CH: 36600, DE: 42412, ES: 43124 } },
    { id: 'w_71181200A011', ref: "7118/1200A-011", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 43481, UK: 36940, CH: 36600, DE: 42412, ES: 43124 } },
    { id: 'w_71181R001', ref: "7118/1R-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 64864, UK: 55110, CH: 54600, DE: 63269, ES: 64333 } },
    { id: 'w_71181R010', ref: "7118/1R-010", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 64864, UK: 55110, CH: 54600, DE: 63269, ES: 64333 } },
    { id: 'w_71181200R001', ref: "7118/1200R-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 72824, UK: 61870, CH: 61300, DE: 71033, ES: 72227 } },
    { id: 'w_71181200R010', ref: "7118/1200R-010", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 72824, UK: 61870, CH: 61300, DE: 71033, ES: 72227 } },
    { id: 'w_71181300R001', ref: "7118/1300R-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 104662, UK: 88910, CH: 88100, DE: 102088, ES: 103804 } },
    { id: 'w_71181450G001', ref: "7118/1450G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 462720, UK: 393080, CH: 389500, DE: 451342, ES: 458927 } },
    { id: 'w_71181450R001', ref: "7118/1450R-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 462720, UK: 393080, CH: 389500, DE: 451342, ES: 458927 } },
    { id: 'w_71181451G001', ref: "7118/1451G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 529604, UK: 449890, CH: 445800, DE: 516581, ES: 525263 } },
    { id: 'w_71181452G001', ref: "7118/1452G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 533168, UK: 452920, CH: 448800, DE: 520057, ES: 528797 } },
    { id: 'w_71181453G001', ref: "7118/1453G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 610030, UK: 518210, CH: 513500, DE: 595029, ES: 605030 } },
    { id: 'w_57231R001', ref: "5723/1R-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 191979, UK: 163090, CH: 161600, DE: 187258, ES: 190405 } },
    { id: 'w_57231R010', ref: "5723/1R-010", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 191979, UK: 163090, CH: 161600, DE: 187258, ES: 190405 } },
    { id: 'w_5723112R001', ref: "5723/112R-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 216926, UK: 184280, CH: 182600, DE: 211592, ES: 215148 } },
    { id: 'w_5711110P001', ref: "5711/110P-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 243418, UK: 206780, CH: 204900, DE: 237433, ES: 241423 } },
    { id: 'w_5711111P001', ref: "5711/111P-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 255773, UK: 217280, CH: 215300, DE: 249484, ES: 253677 } },
    { id: 'w_5711112P001', ref: "5711/112P-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 273593, UK: 232420, CH: 230300, DE: 266865, ES: 271351 } },
    { id: 'w_5711113P001', ref: "5711/113P-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 411399, UK: 349480, CH: 346300, DE: 401283, ES: 408027 } },
    { id: 'w_58101G001', ref: "5810/1G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 89099, UK: 75690, CH: 75000, DE: 86908, ES: 88369 } },
    { id: 'w_56101P001', ref: "5610/1P-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 106919, UK: 90830, CH: 90000, DE: 104290, ES: 106043 } },
    { id: 'w_5810G001', ref: "5810G-001", model: "Nautilus", market: 0, marketCur: 'EUR', list: { IT: 71280, UK: 60550, CH: 60000, DE: 69527, ES: 70695 } },
    { id: 'w_58211A001', ref: "5821/1A-001", model: "Cubitus", market: 0, marketCur: 'EUR', list: { IT: 43243, UK: 36740, CH: 36400, DE: 42180, ES: 42889 } },
    { id: 'w_58211AR001', ref: "5821/1AR-001", model: "Cubitus", market: 0, marketCur: 'EUR', list: { IT: 65221, UK: 55410, CH: 54900, DE: 63617, ES: 64686 } },
    { id: 'w_5822P001', ref: "5822P-001", model: "Cubitus", market: 0, marketCur: 'EUR', list: { IT: 92663, UK: 78720, CH: 78000, DE: 90385, ES: 91904 } },
    { id: 'w_5840P001', ref: "5840P-001", model: "Cubitus", market: 0, marketCur: 'EUR', list: { IT: 178198, UK: 151380, CH: 150000, DE: 173816, ES: 176737 } },
    { id: 'w_71281G001', ref: "7128/1G-001", model: "Cubitus", market: 0, marketCur: 'EUR', list: { IT: 80308, UK: 68220, CH: 67600, DE: 78333, ES: 79650 } },
    { id: 'w_71281R001', ref: "7128/1R-001", model: "Cubitus", market: 0, marketCur: 'EUR', list: { IT: 80308, UK: 68220, CH: 67600, DE: 78333, ES: 79650 } },
    { id: 'w_57381R001', ref: "5738/1R-001", model: "Golden Ellipse", market: 0, marketCur: 'EUR', list: { IT: 64627, UK: 54900, CH: 54400, DE: 63038, ES: 64097 } },
    { id: 'w_5738G001', ref: "5738G-001", model: "Golden Ellipse", market: 0, marketCur: 'EUR', list: { IT: 40867, UK: 34720, CH: 34400, DE: 39862, ES: 40532 } },
    { id: 'w_5738R001', ref: "5738R-001", model: "Golden Ellipse", market: 0, marketCur: 'EUR', list: { IT: 40867, UK: 34720, CH: 34400, DE: 39862, ES: 40532 } },
    { id: 'w_573851G001', ref: "5738/51G-001", model: "Golden Ellipse", market: 0, marketCur: 'EUR', list: { IT: 85654, UK: 72770, CH: 72100, DE: 83548, ES: 84952 } },
    { id: 'w_5738P001', ref: "5738P-001", model: "Golden Ellipse", market: 0, marketCur: 'EUR', list: { IT: 62488, UK: 53090, CH: 52600, DE: 60952, ES: 61976 } },
    { id: 'w_3738100G014', ref: "3738/100G-014", model: "Golden Ellipse", market: 0, marketCur: 'EUR', list: { IT: 38491, UK: 32700, CH: 32400, DE: 37545, ES: 38176 } },
    { id: 'w_7042100G010', ref: "7042/100G-010", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 250427, UK: 212740, CH: 210800, DE: 244269, ES: 248375 } },
    { id: 'w_7042100R010', ref: "7042/100R-010", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 250427, UK: 212740, CH: 210800, DE: 244269, ES: 248375 } },
    { id: 'w_7043GR001', ref: "7043GR-001", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 35640, UK: 30280, CH: 30000, DE: 34764, ES: 35348 } },
    { id: 'w_7043G001', ref: "7043G-001", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 35640, UK: 30280, CH: 30000, DE: 34764, ES: 35348 } },
    { id: 'w_7043R001', ref: "7043R-001", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 35640, UK: 30280, CH: 30000, DE: 34764, ES: 35348 } },
    { id: 'w_7043250GR001', ref: "7043/250GR-001", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 65340, UK: 55510, CH: 55000, DE: 63733, ES: 64804 } },
    { id: 'w_7043250G001', ref: "7043/250G-001", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 65340, UK: 55510, CH: 55000, DE: 63733, ES: 64804 } },
    { id: 'w_7043250R001', ref: "7043/250R-001", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 65340, UK: 55510, CH: 55000, DE: 63733, ES: 64804 } },
    { id: 'w_4962200R010', ref: "4962/200R-010", model: "Gondolo", market: 0, marketCur: 'EUR', list: { IT: 44906, UK: 38150, CH: 37800, DE: 43802, ES: 44538 } },
    { id: 'w_5226G001', ref: "5226G-001", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 44906, UK: 38150, CH: 37800, DE: 43802, ES: 44538 } },
    { id: 'w_5227G015', ref: "5227G-015", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 44906, UK: 38150, CH: 37800, DE: 43802, ES: 44538 } },
    { id: 'w_5227J001', ref: "5227J-001", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 44906, UK: 38150, CH: 37800, DE: 43802, ES: 44538 } },
    { id: 'w_6007G001', ref: "6007G-001", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 42174, UK: 35830, CH: 35500, DE: 41137, ES: 41828 } },
    { id: 'w_6007G010', ref: "6007G-010", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 42174, UK: 35830, CH: 35500, DE: 41137, ES: 41828 } },
    { id: 'w_6007G011', ref: "6007G-011", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 42174, UK: 35830, CH: 35500, DE: 41137, ES: 41828 } },
    { id: 'w_6119G001', ref: "6119G-001", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 35640, UK: 30280, CH: 30000, DE: 34764, ES: 35348 } },
    { id: 'w_6119R001', ref: "6119R-001", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 35640, UK: 30280, CH: 30000, DE: 34764, ES: 35348 } },
    { id: 'w_6196P001', ref: "6196P-001", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 49421, UK: 41990, CH: 41600, DE: 48205, ES: 49016 } },
    { id: 'w_720050G001', ref: "7200/50G-001", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 35759, UK: 30380, CH: 30100, DE: 34880, ES: 35466 } },
    { id: 'w_720050G012', ref: "7200/50G-012", model: "Calatrava", market: 0, marketCur: 'EUR', list: { IT: 35759, UK: 30380, CH: 30100, DE: 34880, ES: 35466 } },
    { id: 'w_7007G010', ref: "7007G-010", model: "Calatrava", name: "Calatrava Date, Sweep Seconds", edition: 'Milano 2026', pieces: 200, market: 0, marketCur: 'EUR', list: { IT: 45144, UK: 38350, CH: 38000, DE: 44034, ES: 44774 } },
    { id: 'w_5328G001', ref: "5328G-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 74131, UK: 62980, CH: 62400, DE: 72308, ES: 73523 } },
    { id: 'w_5212A001', ref: "5212A-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 40986, UK: 34820, CH: 34500, DE: 39978, ES: 40650 } },
    { id: 'w_5205G013', ref: "5205G-013", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 63914, UK: 54300, CH: 53800, DE: 62342, ES: 63390 } },
    { id: 'w_5205R011', ref: "5205R-011", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 63914, UK: 54300, CH: 53800, DE: 62342, ES: 63390 } },
    { id: 'w_5396G017', ref: "5396G-017", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 68191, UK: 57930, CH: 57400, DE: 66514, ES: 67632 } },
    { id: 'w_5396R016', ref: "5396R-016", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 64152, UK: 54500, CH: 54000, DE: 62574, ES: 63626 } },
    { id: 'w_4946G001', ref: "4946G-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 58093, UK: 49350, CH: 48900, DE: 56664, ES: 57617 } },
    { id: 'w_4946R001', ref: "4946R-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 58093, UK: 49350, CH: 48900, DE: 56664, ES: 57617 } },
    { id: 'w_49471A001', ref: "4947/1A-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 55004, UK: 46730, CH: 46300, DE: 53652, ES: 54553 } },
    { id: 'w_4948R001', ref: "4948R-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 92307, UK: 78420, CH: 77700, DE: 90037, ES: 91550 } },
    { id: 'w_523550R001', ref: "5235/50R-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 65934, UK: 56010, CH: 55500, DE: 64312, ES: 65393 } },
    { id: 'w_5326G001', ref: "5326G-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 87436, UK: 74280, CH: 73600, DE: 85286, ES: 86719 } },
    { id: 'w_5172G001', ref: "5172G-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 92307, UK: 78420, CH: 77700, DE: 90037, ES: 91550 } },
    { id: 'w_5172G010', ref: "5172G-010", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 92307, UK: 78420, CH: 77700, DE: 90037, ES: 91550 } },
    { id: 'w_59051A001', ref: "5905/1A-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 68072, UK: 57830, CH: 57300, DE: 66398, ES: 67514 } },
    { id: 'w_5905R010', ref: "5905R-010", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 83635, UK: 71050, CH: 70400, DE: 81578, ES: 82949 } },
    { id: 'w_5961R010', ref: "5961R-010", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 178792, UK: 151880, CH: 150500, DE: 174396, ES: 177327 } },
    { id: 'w_5961P001', ref: "5961P-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 184138, UK: 156430, CH: 155000, DE: 179610, ES: 182629 } },
    { id: 'w_5224R001', ref: "5224R-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 63914, UK: 54300, CH: 53800, DE: 62342, ES: 63390 } },
    { id: 'w_5524G010', ref: "5524G-010", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 63914, UK: 54300, CH: 53800, DE: 62342, ES: 63390 } },
    { id: 'w_5524R001', ref: "5524R-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 63914, UK: 54300, CH: 53800, DE: 62342, ES: 63390 } },
    { id: 'w_5231G001', ref: "5231G-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 102048, UK: 86690, CH: 85900, DE: 99539, ES: 101212 } },
    { id: 'w_5330G001', ref: "5330G-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 82328, UK: 69940, CH: 69300, DE: 80303, ES: 81653 } },
    { id: 'w_5930P001', ref: "5930P-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 112384, UK: 95470, CH: 94600, DE: 109620, ES: 111463 } },
    { id: 'w_7129J001', ref: "7129J-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 54648, UK: 46430, CH: 46000, DE: 53304, ES: 54200 } },
    { id: 'w_5935A001', ref: "5935A-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 68072, UK: 57830, CH: 57300, DE: 66398, ES: 67514 } },
    { id: 'w_7130G016', ref: "7130G-016", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 65934, UK: 56010, CH: 55500, DE: 64312, ES: 65393 } },
    { id: 'w_5924G001', ref: "5924G-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 84229, UK: 71550, CH: 70900, DE: 82157, ES: 83538 } },
    { id: 'w_5924G010', ref: "5924G-010", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 84229, UK: 71550, CH: 70900, DE: 82157, ES: 83538 } },
    { id: 'w_7121200G001', ref: "7121/200G-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 48827, UK: 41480, CH: 41100, DE: 47626, ES: 48426 } },
    { id: 'w_51801R001', ref: "5180/1R-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 128897, UK: 109500, CH: 108500, DE: 125727, ES: 127840 } },
    { id: 'w_5249R001', ref: "5249R-001", model: "Complications", market: 0, marketCur: 'EUR', list: { IT: 380155, UK: 322940, CH: 320000, DE: 370807, ES: 377039 } },
    { id: 'w_5320G011', ref: "5320G-011", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 108582, UK: 92240, CH: 91400, DE: 105912, ES: 107692 } },
    { id: 'w_5327G001', ref: "5327G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 114641, UK: 97390, CH: 96500, DE: 111822, ES: 113701 } },
    { id: 'w_5327R001', ref: "5327R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 114641, UK: 97390, CH: 96500, DE: 111822, ES: 113701 } },
    { id: 'w_5236P011', ref: "5236P-011", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 148261, UK: 125950, CH: 124800, DE: 144615, ES: 147046 } },
    { id: 'w_5160500R001', ref: "5160/500R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 217164, UK: 184480, CH: 182800, DE: 211824, ES: 215384 } },
    { id: 'w_6159G001', ref: "6159G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 123551, UK: 104960, CH: 104000, DE: 120513, ES: 122538 } },
    { id: 'w_5270J001', ref: "5270J-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 208729, UK: 177320, CH: 175700, DE: 203597, ES: 207018 } },
    { id: 'w_5270P014', ref: "5270P-014", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 236409, UK: 200830, CH: 199000, DE: 230596, ES: 234471 } },
    { id: 'w_5270P016', ref: "5270P-016", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 236409, UK: 200830, CH: 199000, DE: 230596, ES: 234471 } },
    { id: 'w_5270P017', ref: "5270P-017", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 236409, UK: 200830, CH: 199000, DE: 230596, ES: 234471 } },
    { id: 'w_5271P010', ref: "5271P-010", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 322419, UK: 273890, CH: 271400, DE: 314491, ES: 319777 } },
    { id: 'w_527111P010', ref: "5271/11P-010", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 368157, UK: 312750, CH: 309900, DE: 359104, ES: 365139 } },
    { id: 'w_527112P010', ref: "5271/12P-010", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 391916, UK: 332930, CH: 329900, DE: 382279, ES: 388704 } },
    { id: 'w_5470P001', ref: "5470P-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 490519, UK: 416690, CH: 412900, DE: 478457, ES: 486498 } },
    { id: 'w_5204G010', ref: "5204G-010", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 361979, UK: 307500, CH: 304700, DE: 353078, ES: 359012 } },
    { id: 'w_5370R001', ref: "5370R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 302699, UK: 257140, CH: 254800, DE: 295255, ES: 300218 } },
    { id: 'w_5373P001', ref: "5373P-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 623930, UK: 530020, CH: 525200, DE: 608587, ES: 618815 } },
    { id: 'w_6104R001', ref: "6104R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 506200, UK: 430010, CH: 426100, DE: 493753, ES: 502051 } },
    { id: 'w_6104P010', ref: "6104P-010", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 561560, UK: 477040, CH: 472700, DE: 547752, ES: 556958 } },
    { id: 'w_610412P010', ref: "6104/12P-010", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 622742, UK: 529010, CH: 524200, DE: 584253, ES: 617637 } },
    { id: 'w_610413P010', ref: "6104/13P-010", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 830401, UK: 705410, CH: 699000, DE: 809982, ES: 823595 } },
    { id: 'w_6105G001', ref: "6105G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 415795, UK: 353210, CH: 350000, DE: 405570, ES: 412387 } },
    { id: 'w_5322G001', ref: "5322G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 267297, UK: 227070, CH: 225000, DE: 260724, ES: 265106 } },
    { id: 'w_5322G010', ref: "5322G-010", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 267297, UK: 227070, CH: 225000, DE: 260724, ES: 265106 } },
    { id: 'w_52601455R001', ref: "5260/1455R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 3293567, UK: 2797820, CH: 2772400, DE: 3212578, ES: 3266570 } },
    { id: 'w_5260355R001', ref: "5260/355R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 1093183, UK: 928640, CH: 920200, DE: 1066302, ES: 1084223 } },
    { id: 'w_7040250G001', ref: "7040/250G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 579261, UK: 492070, CH: 487600, DE: 565017, ES: 574513 } },
    { id: 'w_5178G012', ref: "5178G-012", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 553126, UK: 469870, CH: 465600, DE: 539524, ES: 548592 } },
    { id: 'w_7047G001', ref: "7047G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 528653, UK: 449080, CH: 445000, DE: 515654, ES: 524320 } },
    { id: 'w_7047G010', ref: "7047G-010", model: "Grand Complications", name: "Minute Repeater (Calatrava case)", edition: 'Milano 2026', pieces: 5, market: 0, marketCur: 'EUR', list: { IT: 653392, UK: 555050, CH: 550000, DE: 637325, ES: 648036 } },
    { id: 'w_5303R001', ref: "5303R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 836222, UK: 710360, CH: 703900, DE: 815659, ES: 829368 } },
    { id: 'w_5304301R001', ref: "5304/301R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 993987, UK: 844370, CH: 836700, DE: 969544, ES: 985839 } },
    { id: 'w_5308G001', ref: "5308G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 1297279, UK: 1102010, CH: 1092000, DE: 1265379, ES: 1286645 } },
    { id: 'w_531650P001', ref: "5316/50P-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 1035328, UK: 879490, CH: 871500, DE: 1009870, ES: 1026842 } },
    { id: 'w_5374G001', ref: "5374G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 829688, UK: 704810, CH: 698400, DE: 809286, ES: 822888 } },
    { id: 'w_5374300P001', ref: "5374/300P-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 1254036, UK: 1065280, CH: 1055600, DE: 1223199, ES: 1243757 } },
    { id: 'w_5374400P001', ref: "5374/400P-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 4276742, UK: 3633000, CH: 3600000, DE: 4171577, ES: 4241687 } },
    { id: 'w_5531G001', ref: "5531G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 763161, UK: 648290, CH: 642400, DE: 744395, ES: 756906 } },
    { id: 'w_5531G012', ref: "5531G-012", model: "Grand Complications", name: "World Time Minute Repeater – Milan by day", edition: 'Milano 2026', pieces: 5, market: 0, marketCur: 'EUR', list: { IT: 807830, UK: 686240, CH: 680000, DE: 787965, ES: 801208 } },
    { id: 'w_5531G013', ref: "5531G-013", model: "Grand Complications", name: "World Time Minute Repeater – Milan by night", edition: 'Milano 2026', pieces: 5, market: 0, marketCur: 'EUR', list: { IT: 807830, UK: 686240, CH: 680000, DE: 787965, ES: 801208 } },
    { id: 'w_6002R001', ref: "6002R-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 1924179, UK: 1634560, CH: 1619700, DE: 1876863, ES: 1908406 } },
    { id: 'w_6301P001', ref: "6301P-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 1524659, UK: 1295170, CH: 1283400, DE: 1487167, ES: 1512162 } },
    { id: 'w_6300GR001', ref: "6300GR-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 3310674, UK: 2812360, CH: 2786800, DE: 3229265, ES: 3283537 } },
    { id: 'w_6300400G001', ref: "6300/400G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 4679232, UK: 3974910, CH: 3938800, DE: 4564169, ES: 4640878 } },
    { id: 'w_6300401G001', ref: "6300/401G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 4809673, UK: 4085720, CH: 4048600, DE: 4691402, ES: 4770249 } },
    { id: 'w_6300403G001', ref: "6300/403G-001", model: "Grand Complications", market: 0, marketCur: 'EUR', list: { IT: 5206221, UK: 4422580, CH: 4382400, DE: 5078199, ES: 5163548 } },
    { id: 'w_5978P010', ref: "5978P-010", model: "Grand Complications", name: "Chronograph with Instantaneous Perpetual Calendar", edition: 'Milano 2026', pieces: 120, market: 0, marketCur: 'EUR', list: { IT: 320756, UK: 272480, CH: 270000, DE: 312869, ES: 318127 } },
    { id: 'w_7147G010', ref: "7147G-010", model: "Grand Complications", name: "Perpetual Calendar (Calatrava case)", edition: 'Milano 2026', pieces: 100, market: 0, marketCur: 'EUR', list: { IT: 130679, UK: 111010, CH: 110000, DE: 127465, ES: 129608 } },
    { id: 'w_973J001', ref: "973J-001", model: "Pocket Watch", market: 0, marketCur: 'EUR', list: { IT: 50133, UK: 42590, CH: 42200, DE: 48901, ES: 49722 } },
    { id: 'w_980G010', ref: "980G-010", model: "Pocket Watch", market: 0, marketCur: 'EUR', list: { IT: 65102, UK: 55310, CH: 54800, DE: 63501, ES: 64568 } },
    { id: 'w_980J011', ref: "980J-011", model: "Pocket Watch", market: 0, marketCur: 'EUR', list: { IT: 60825, UK: 51670, CH: 51200, DE: 59330, ES: 60327 } },
    { id: 'w_980R001', ref: "980R-001", model: "Pocket Watch", market: 0, marketCur: 'EUR', list: { IT: 65102, UK: 55310, CH: 54800, DE: 63501, ES: 64568 } },
    { id: 'w_983J001', ref: "983J-001", model: "Pocket Watch", market: 0, marketCur: 'EUR', list: { IT: 64508, UK: 54800, CH: 54300, DE: 62922, ES: 63979 } },
  ],
  fx: DEFAULT_FX,
};

const eur  = (n) => '€' + Math.round(n || 0).toLocaleString('en-US');
const eurS = (n) => (n < 0 ? '−' : '+') + '€' + Math.abs(Math.round(n || 0)).toLocaleString('en-US');
const fmtCur = (n, cur) => (cur === 'CHF' ? 'CHF ' : SYM[cur]) + Math.round(n || 0).toLocaleString('en-US');
const parseNum = (s) => parseInt(String(s).replace(/[^0-9]/g, ''), 10) || 0;
const uid = () => 'w' + Math.random().toString(36).slice(2, 9);
const toEur = (amount, cur, fx) => (amount || 0) * (fx[cur] ?? 1);

// What a search box looks through: reference, family, name and edition
const searchText = (w) => [w.ref, w.model, w.name, w.edition].filter(Boolean).join(' ').toLowerCase();

// "New · Milano 2026 · 120 pcs" on a limited-edition piece
function EditionTag({ w, small }) {
  if (!w?.edition) return null;
  return (
    <span title={w.pieces ? `Limited edition of ${w.pieces} pieces` : 'Limited edition'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: small ? 9 : 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em',
                   padding: small ? '2px 7px' : '3px 9px', borderRadius: 999, background: '#FFC2331f', border: '1px solid #FFC23355', color: '#FFC233', whiteSpace: 'nowrap' }}>
      New · {w.edition}{w.pieces ? ` · ${w.pieces} pcs` : ''}
    </span>
  );
}

function bestListEur(w, fx) {
  let best = null, code = null, native = 0;
  for (const c of COUNTRIES) {
    const raw = w.list?.[c.code];
    if (raw && raw > 0) {
      const e = toEur(raw, c.cur, fx);
      if (best === null || e < best) { best = e; code = c.code; native = raw; }
    }
  }
  return { eur: best || 0, code, native, cur: code ? CUR_OF[code] : 'EUR' };
}

function PatekDesk() {
  const [tab, setTab] = useState('desk');
  const [watches, setWatches] = useState([]);
  const [fx, setFx] = useState(DEFAULT_FX);
  const [loaded, setLoaded] = useState(false);

  const [lines, setLines] = useState([]);
  const [mode, setMode] = useState('vat');
  const [vat, setVat] = useState(21);

  // Saved deals (DB-backed)
  const [deals, setDeals] = useState([]);            // list of saved deals
  const [currentDealId, setCurrentDealId] = useState(null);
  const [currentDealName, setCurrentDealName] = useState(null);
  const [dealsOpen, setDealsOpen] = useState(false); // My Deals dropdown
  const [saveModal, setSaveModal] = useState(null);  // { name } when naming a new deal
  const [dirty, setDirty] = useState(false);         // unsaved changes since load/save

  // Market-price quick editor (Feature 1): { wid, ref, model, value } or null
  const [marketEdit, setMarketEdit] = useState(null);

  // Price-list search query (filters by ref or model)
  const [libSearch, setLibSearch] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const r = await window.storage.get(STORE_KEY);
        if (r && r.value) {
          const d = JSON.parse(r.value);
          setWatches(withNewSeedRefs(d.watches || SEED.watches));
          setFx({ ...DEFAULT_FX, ...(d.fx || {}) });
        } else { setWatches(SEED.watches); setFx(DEFAULT_FX); }
      } catch { setWatches(SEED.watches); setFx(DEFAULT_FX); }
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    (async () => { try { await window.storage.set(STORE_KEY, JSON.stringify({ watches, fx })); } catch {} })();
  }, [watches, fx, loaded]);

  const byId = useMemo(() => Object.fromEntries(watches.map(w => [w.id, w])), [watches]);

  const calc = useMemo(() => {
    const v = vat / 100;
    let listSum = 0, paidSum = 0, marketSum = 0, vatRec = 0;
    const rows = lines.map((ln) => {
      const w = byId[ln.wid];
      if (!w) return null;
      const bc = ln.buyCountry && w.list?.[ln.buyCountry] > 0 ? ln.buyCountry : bestListEur(w, fx).code;
      const listNative = bc ? (w.list?.[bc] || 0) : 0;
      const listCur = bc ? CUR_OF[bc] : 'EUR';
      const listEur = toEur(listNative, listCur, fx);
      const paidNative = ln.paid != null ? ln.paid : listNative;
      const paidCur = ln.paid != null ? (ln.paidCur || 'EUR') : listCur;
      const paidEur = toEur(paidNative, paidCur, fx);
      const marketEur = toEur(w.market || 0, w.marketCur || 'EUR', fx);
      const dList = paidEur - listEur;
      const dPct = listEur ? (dList / listEur) * 100 : 0;
      const back = mode === 'vat' ? paidEur - paidEur / (1 + v) : 0;
      const eff = paidEur - back;
      const margin = marketEur - eff;
      listSum += listEur; paidSum += paidEur; marketSum += marketEur; vatRec += back;
      const tone = dList < 0 ? 'gift' : (dPct > 50 ? 'loaded' : 'premium');
      return { ln, w, bc, listNative, listCur, listEur, paidNative, paidCur, paidEur, marketEur, dList, dPct, back, eff, margin, tone };
    }).filter(Boolean);
    const effTot = paidSum - vatRec;
    const marginTot = marketSum - effTot;
    return { rows, listSum, paidSum, marketSum, vatRec, effTot, marginTot, marginPct: effTot ? marginTot / effTot * 100 : 0 };
  }, [lines, byId, mode, vat, fx]);

  const addLine = (wid) => {
    const b = bestListEur(byId[wid], fx);
    setLines(ls => [...ls, { wid, paid: null, paidCur: b.cur, buyCountry: b.code }]);
  };
  const removeLine = (i) => setLines(ls => ls.filter((_, x) => x !== i));
  const setPaid = (i, val) => setLines(ls => ls.map((l, x) => x === i ? { ...l, paid: val } : l));
  const setPaidCur = (i, cur) => setLines(ls => ls.map((l, x) => x === i ? { ...l, paidCur: cur } : l));
  const setBuy = (i, code) => setLines(ls => ls.map((l, x) => x === i ? { ...l, buyCountry: code, paidCur: l.paid == null ? CUR_OF[code] : l.paidCur } : l));

  const addWatch = () => setWatches(ws => [{ id: uid(), ref: '', model: '', market: 0, marketCur: 'EUR', list: { IT:0,UK:0,CH:0,DE:0,ES:0 } }, ...ws]);
  const updWatch = (id, patch) => setWatches(ws => ws.map(w => w.id === id ? { ...w, ...patch } : w));
  const updList = (id, code, val) => setWatches(ws => ws.map(w => w.id === id ? { ...w, list: { ...w.list, [code]: val } } : w));
  const delWatch = (id) => setWatches(ws => ws.filter(w => w.id !== id));
  const setRate = (cur, val) => setFx(f => ({ ...f, [cur]: val }));

  // ── Saved deals: load list on mount, track dirty state ──────────────
  const refreshDeals = async () => {
    try {
      const r = await fetch('/api/patek-deals', { credentials: 'same-origin' });
      if (r.ok) setDeals(await r.json());
    } catch {}
  };
  useEffect(() => { refreshDeals(); }, []);
  // Any change to the deal inputs marks it dirty (so Save shows unsaved state)
  useEffect(() => { if (loaded) setDirty(true); }, [lines, mode, vat]);

  // Build the persistable deal payload from current state. Stores INPUTS
  // only; loading recalculates. We carry ref alongside wid so a line can be
  // re-linked by reference if the catalogue id ever changes.
  const dealPayload = (name) => ({
    name,
    mode,
    vat,
    fx,
    lines: lines.map(l => ({
      wid: l.wid,
      ref: byId[l.wid]?.ref || null,
      paid: l.paid,
      paidCur: l.paidCur,
      buyCountry: l.buyCountry,
    })),
  });

  // Save: update the open deal, or open the name modal for a brand-new one.
  const saveDeal = async () => {
    if (!lines.length) { alert('Add at least one piece before saving.'); return; }
    if (currentDealId) {
      try {
        const r = await fetch(`/api/patek-deals/${currentDealId}`, {
          method: 'PUT', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dealPayload(currentDealName)),
        });
        if (r.ok) { const d = await r.json(); setCurrentDealName(d.name); setDirty(false); refreshDeals(); }
      } catch {}
    } else {
      const def = byId[lines[0].wid]?.ref ? `Deal · ${byId[lines[0].wid].ref}` : 'Untitled deal';
      setSaveModal({ name: def });
    }
  };
  // Commit a brand-new deal from the name modal
  const commitSaveAsNew = async (name) => {
    try {
      const r = await fetch('/api/patek-deals', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dealPayload(name)),
      });
      if (r.ok) {
        const d = await r.json();
        setCurrentDealId(d.id); setCurrentDealName(d.name); setDirty(false);
        setSaveModal(null); refreshDeals();
      }
    } catch {}
  };
  const saveAsNew = () => {
    if (!lines.length) { alert('Add at least one piece before saving.'); return; }
    const def = currentDealName ? `${currentDealName} (copy)` : (byId[lines[0]?.wid]?.ref ? `Deal · ${byId[lines[0].wid].ref}` : 'Untitled deal');
    setSaveModal({ name: def });
  };
  // Load a saved deal into the builder, re-linking lines by wid (fallback ref)
  const loadDeal = (d) => {
    if (dirty && lines.length && !confirm('Discard the current unsaved deal and load this one?')) return;
    const byRef = {};
    for (const w of watches) byRef[w.ref] = w.id;
    const restored = (d.lines || []).map(l => {
      let wid = l.wid;
      if (!byId[wid] && l.ref && byRef[l.ref]) wid = byRef[l.ref];  // re-link by ref
      return { wid, paid: l.paid ?? null, paidCur: l.paidCur || 'EUR', buyCountry: l.buyCountry || null };
    }).filter(l => byId[l.wid] || watches.some(w => w.id === l.wid));
    setMode(d.mode === 'list' ? 'list' : 'vat');
    setVat(Number(d.vat) || 0);
    if (d.fx && Object.keys(d.fx).length) setFx({ ...DEFAULT_FX, ...d.fx });
    setLines(restored);
    setCurrentDealId(d.id); setCurrentDealName(d.name);
    setDealsOpen(false);
    setTimeout(() => setDirty(false), 0);  // clear the dirty flag the input effect sets
  };
  const renameDeal = async (d) => {
    const name = prompt('Rename deal:', d.name);
    if (name == null || !name.trim()) return;
    try {
      const r = await fetch(`/api/patek-deals/${d.id}`, {
        method: 'PUT', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (r.ok) { if (currentDealId === d.id) setCurrentDealName(name.trim()); refreshDeals(); }
    } catch {}
  };
  const deleteDeal = async (d) => {
    if (!confirm(`Delete "${d.name}"? This cannot be undone.`)) return;
    try {
      const r = await fetch(`/api/patek-deals/${d.id}`, { method: 'DELETE', credentials: 'same-origin' });
      if (r.ok) { if (currentDealId === d.id) { setCurrentDealId(null); setCurrentDealName(null); } refreshDeals(); }
    } catch {}
  };
  const newDeal = () => {
    if (dirty && lines.length && !confirm('Discard the current unsaved deal?')) return;
    setLines([]); setCurrentDealId(null); setCurrentDealName(null);
    setTimeout(() => setDirty(false), 0);
  };
  // Save the market price edit → updates the catalogue watch (persists via
  // the existing watches save-effect) and recalculates the deal instantly.
  const saveMarketEdit = () => {
    if (!marketEdit) return;
    const val = parseNum(marketEdit.value);
    updWatch(marketEdit.wid, { market: val, marketCur: 'EUR' });
    setMarketEdit(null);
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify({ watches, fx }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'patek_desk_backup.json'; a.click();
    URL.revokeObjectURL(url);
  };
  const importJSON = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { const d = JSON.parse(r.result); if (d.watches) setWatches(withNewSeedRefs(d.watches)); if (d.fx) setFx({ ...DEFAULT_FX, ...d.fx }); } catch {} };
    r.readAsText(f);
  };

  const C = {
    bg: '#0A0E14', panel: '#131A24', panel2: '#0F141C', line: '#222C3C',
    gold: '#22D3FF', cream: '#E6EDF7', mut: '#8392A8', dim: '#56637A',
    teal: '#2CFFA8', amber: '#FFC233', red: '#FF4D6D', greenbg: '#0B2A22', redbg: '#2E1218',
  };

  if (!loaded) return <div style={{ background: C.bg, color: C.cream, height: '100%', display: 'grid', placeItems: 'center', fontFamily: 'ui-sans-serif, system-ui' }}>Loading…</div>;

  // Outer wrapper: full-height flex column.
  // - Header: flex-shrink: 0  -> always visible
  // - Scroll pane: flex: 1, overflow-y: auto  -> page content scrolls here
  // This avoids relying on position:sticky which breaks unpredictably
  // when this document is embedded in an iframe whose ancestor has its
  // own scroll context.
  return (
    <div style={{ background: C.bg, height: '100%', color: C.cream, fontFamily: '"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif', display: 'flex', flexDirection: 'column' }}>
      <style>{`
        * { box-sizing: border-box; }
        .pk-in { background:#070A0F; border:1px solid ${C.line}; color:${C.cream}; border-radius:8px; padding:7px 10px; font-size:13px; outline:none; width:100%; }
        .pk-in:focus { border-color:${C.gold}; }
        .pk-sel { background:#070A0F; border:1px solid ${C.line}; color:${C.cream}; border-radius:8px; padding:7px 8px; font-size:12px; outline:none; }
        .pk-tab { padding:9px 16px; border-radius:9px; font-size:13px; cursor:pointer; border:1px solid transparent; background:transparent; color:${C.mut}; display:flex; align-items:center; gap:7px; }
        .pk-tab.on { background:${C.panel}; border-color:${C.line}; color:${C.cream}; }
        .pk-btn { background:transparent; border:1px solid ${C.line}; color:${C.cream}; border-radius:8px; padding:7px 12px; font-size:13px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; }
        .pk-btn:hover { border-color:${C.gold}; }
        input[type=range]{ accent-color:${C.gold}; }
        ::-webkit-scrollbar{width:10px;height:10px} ::-webkit-scrollbar-thumb{background:${C.line};border-radius:6px}
        .pk-metric { position:relative; border-radius:16px; padding:16px 18px 18px; overflow:hidden;
                     background:linear-gradient(160deg, rgba(255,255,255,0.045), rgba(255,255,255,0.012));
                     border:1px solid ${C.line}; transition:transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
        .pk-metric::before { content:''; position:absolute; left:0; top:0; bottom:0; width:3px; background:var(--accent, ${C.gold}); opacity:0.9; }
        .pk-metric::after  { content:''; position:absolute; right:-40px; top:-40px; width:120px; height:120px; border-radius:50%;
                             background:radial-gradient(circle, var(--accent, ${C.gold}) 0%, transparent 70%); opacity:0.07; pointer-events:none; }
        .pk-metric:hover { transform:translateY(-2px); border-color:rgba(34, 211, 255,0.35); box-shadow:0 10px 30px rgba(0,0,0,0.35); }
        .pk-metric .pk-metric-val { font-variant-numeric:tabular-nums; letter-spacing:-0.01em; line-height:1.05; }
        .pk-row { border-radius:14px; transition:transform .15s ease, box-shadow .15s ease, border-color .15s ease; }
        .pk-row:hover { transform:translateY(-1px); box-shadow:0 8px 24px rgba(0,0,0,0.30); }
      `}</style>

      {/* Header — flex-shrink:0 keeps it pinned at top regardless of scroll */}
      <div style={{ flexShrink: 0, borderBottom: `1px solid ${C.line}`, padding: '16px 22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(12,12,14,0.95)', zIndex: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, border: `1px solid ${C.gold}`, display: 'grid', placeItems: 'center', color: C.gold, fontWeight: 600, fontSize: 15, letterSpacing: '0.04em' }}>PK</div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: '0.02em' }}>Patek Desk</div>
            <div style={{ fontSize: 11, color: C.dim }}>pricing & negotiation terminal</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className={`pk-tab ${tab==='desk'?'on':''}`} onClick={() => setTab('desk')}><Calculator size={14}/> Deal</button>
          <button className={`pk-tab ${tab==='lib'?'on':''}`} onClick={() => setTab('lib')}><Database size={14}/> Price list</button>
          <button className={`pk-tab ${tab==='set'?'on':''}`} onClick={() => setTab('set')}><Settings size={14}/> Data & FX</button>
        </div>
      </div>

      {/* Scroll pane — only the content scrolls; header stays put */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
      <div style={{ maxWidth: 1120, margin: '0 auto', padding: '22px' }}>

        {tab === 'desk' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

            {/* Deals toolbar — name, Save, Save-as-new, New, My Deals */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 160 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: currentDealName ? C.cream : C.dim }}>
                  {currentDealName || 'Unsaved deal'}
                </span>
                {dirty && lines.length > 0 && <span style={{ fontSize: 10, color: C.amber, border: `1px solid ${C.amber}55`, borderRadius: 999, padding: '2px 8px' }}>unsaved</span>}
              </div>
              <button className="pk-btn" onClick={newDeal} style={{ fontSize: 12 }}><Plus size={13}/> New</button>
              <button className="pk-btn" onClick={saveDeal} style={{ fontSize: 12, borderColor: C.gold, color: C.gold }}>
                <Download size={13}/> {currentDealId ? 'Save' : 'Save deal'}
              </button>
              {currentDealId && <button className="pk-btn" onClick={saveAsNew} style={{ fontSize: 12 }}>Save as new</button>}
              <div style={{ position: 'relative' }}>
                <button className="pk-btn" onClick={() => setDealsOpen(o => !o)} style={{ fontSize: 12 }}>
                  <Database size={13}/> My deals ({deals.length}) <ChevronDown size={12}/>
                </button>
                {dealsOpen && (
                  <div style={{ position: 'absolute', top: '110%', right: 0, zIndex: 40, width: 360, maxWidth: '90vw', background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: 8, boxShadow: '0 12px 40px rgba(0,0,0,0.5)', maxHeight: 360, overflowY: 'auto' }}>
                    {deals.length === 0 && <div style={{ padding: 14, fontSize: 13, color: C.dim, textAlign: 'center' }}>No saved deals yet.</div>}
                    {deals.map(d => (
                      <div key={d.id} style={{ padding: '9px 10px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8, background: d.id === currentDealId ? 'rgba(34, 211, 255,0.08)' : 'transparent' }}
                           onMouseEnter={e => e.currentTarget.style.background = '#1A2230'} onMouseLeave={e => e.currentTarget.style.background = d.id === currentDealId ? 'rgba(34, 211, 255,0.08)' : 'transparent'}>
                        <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => loadDeal(d)}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: C.cream, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.name}</div>
                          <div style={{ fontSize: 10.5, color: C.dim, marginTop: 1 }}>
                            {(d.lines||[]).length} piece{(d.lines||[]).length!==1?'s':''} · {d.mode==='vat'?'With VAT':'List only'} · {(d.updated_at||'').slice(0,10)}
                          </div>
                        </div>
                        <button className="pk-btn" title="Load" onClick={() => loadDeal(d)} style={{ padding: '4px 8px', fontSize: 11 }}><Upload size={12}/></button>
                        <button className="pk-btn" title="Rename" onClick={() => renameDeal(d)} style={{ padding: '4px 7px', fontSize: 11 }}>✎</button>
                        <button className="pk-btn" title="Delete" onClick={() => deleteDeal(d)} style={{ padding: '4px 7px', fontSize: 11, borderColor: '#5A1E28', color: C.red }}><Trash2 size={12}/></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: C.mut }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.dim }}><Coins size={13}/> current rates →</span>
              {CURRENCIES.filter(c => c !== 'EUR').map(c => (
                <span key={c} style={{ color: C.cream }}>1 {c} = <span style={{ color: C.gold }}>{(fx[c] ?? 1).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} €</span></span>
              ))}
              <button className="pk-btn" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => setTab('set')}>edit</button>
            </div>

            <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Layers size={14} style={{ color: C.gold }} />
                <span style={{ fontSize: 13, color: C.mut }}>Package metric</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => setMode('list')} style={modeBtn(mode==='list', C)}>List only</button>
                <button onClick={() => setMode('vat')} style={modeBtn(mode==='vat', C)}>With VAT</button>
              </div>
              {mode === 'vat' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 220 }}>
                  <Percent size={13} style={{ color: C.mut }} />
                  <span style={{ fontSize: 12, color: C.mut }}>recoverable VAT</span>
                  <input type="range" min="0" max="22" step="0.5" value={vat} onChange={e => setVat(parseFloat(e.target.value))} style={{ flex: 1 }} />
                  <span style={{ fontSize: 13, fontWeight: 600, minWidth: 44, color: C.gold }}>{vat}%</span>
                </div>
              )}
              <div style={{ fontSize: 11, color: C.dim, maxWidth: 250 }}>
                {mode === 'list' ? 'Margin = market − paid. VAT ignored.' : 'Margin = market − (paid − recoverable VAT).'}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12 }}>
              <Metric C={C} n="1" label="Δ vs list" value={eurS(calc.paidSum - calc.listSum)}
                      sub={`paid ${eur(calc.paidSum)} vs list ${eur(calc.listSum)}`}
                      color={calc.paidSum - calc.listSum <= 0 ? C.teal : C.amber} />
              <Metric C={C} n="2" label="Effective cost" value={eur(calc.effTot)}
                      sub={mode==='vat' ? `VAT back ${eur(calc.vatRec)}` : 'VAT not applied'} color={C.cream} />
              <Metric C={C} n="3" label="Package margin" value={eurS(calc.marginTot)}
                      sub={`${calc.marginPct.toFixed(1)}% on eff. cost`} color={calc.marginTot >= 0 ? C.teal : C.red} big />
              <Metric C={C} label="Cash out" value={eur(calc.paidSum)} sub={`${calc.rows.length} pieces · in €`} color={C.cream} />
            </div>

            {calc.rows.length > 0 && (
              <div style={{ borderRadius: 12, padding: '13px 16px', fontSize: 14, background: calc.marginTot >= 0 ? C.greenbg : C.redbg, color: calc.marginTot >= 0 ? C.teal : C.red, border: `1px solid ${calc.marginTot >= 0 ? '#1d6e56' : '#791f1f'}` }}>
                {calc.marginTot >= 0
                  ? `✓ Positive deal: ${eurS(calc.marginTot)} (${calc.marginPct.toFixed(1)}% on effective cost). ${mode==='vat' ? 'Includes VAT recovery.' : 'Prices only, no VAT.'}`
                  : `△ Losing deal: ${eurS(calc.marginTot)} at these market prices. ${mode==='vat' ? 'Even with VAT recovered.' : 'Try the VAT mode.'}`}
              </div>
            )}

            <AddPiece C={C} watches={watches} fx={fx} onAdd={addLine} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {calc.rows.length === 0 && (
                <div style={{ textAlign: 'center', color: C.dim, padding: '30px 0', fontSize: 13 }}>
                  Add the pieces the dealer is offering you to build the deal.
                </div>
              )}
              {calc.rows.map((r, i) => {
                const toneColor = r.tone==='gift'?C.teal:r.tone==='loaded'?C.red:C.amber;
                const toneLabel = r.tone==='gift'?'gift':r.tone==='loaded'?'loaded':'premium';
                const fieldLabel = { fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.dim, marginBottom: 5, fontWeight: 600 };
                // Right-side stat cell
                const Stat = ({ label, value, valColor, hint }) => (
                  <div style={{ minWidth: 90, padding: '0 14px', textAlign: 'right' }}>
                    <div style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.dim, marginBottom: 4, fontWeight: 600 }}>{label}</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: valColor || C.cream, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
                    {hint != null && <div style={{ fontSize: 10, color: C.dim, marginTop: 1 }}>{hint}</div>}
                  </div>
                );
                return (
                <div key={i} className="pk-row" style={{ background: 'linear-gradient(160deg, rgba(255,255,255,0.045), rgba(255,255,255,0.012))', border: `1px solid ${C.line}`, borderLeft: `3px solid ${toneColor}`, borderRadius: 14, padding: '14px 16px' }}>
                  {/* Identity header */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flex: 1, minWidth: 0, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: '0.01em' }}>{r.w.ref || '—'}</span>
                      <span style={{ fontSize: 12.5, color: C.mut }}>{r.w.name ? <><span style={{ color: C.cream }}>{r.w.name}</span> · {r.w.model}</> : r.w.model}</span>
                      <EditionTag w={r.w} />
                    </div>
                    <span style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', padding: '4px 11px', borderRadius: 999, background: `${toneColor}1f`, border: `1px solid ${toneColor}55`, color: toneColor }}>
                      {toneLabel}
                    </span>
                    <button onClick={() => removeLine(i)} className="pk-btn" style={{ padding: '6px 8px', borderRadius: 9 }} title="Remove"><X size={14}/></button>
                  </div>

                  {/* Controls + stats */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end' }}>
                    {/* buy in */}
                    <div style={{ minWidth: 150 }}>
                      <div style={fieldLabel}>buy in</div>
                      <select className="pk-sel" value={r.bc || ''} onChange={e => setBuy(i, e.target.value)} style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}>
                        {COUNTRIES.map(c => (
                          <option key={c.code} value={c.code} disabled={!(r.w.list?.[c.code] > 0)}>
                            {c.flag} {c.code} {r.w.list?.[c.code] > 0 ? `· ${fmtCur(r.w.list[c.code], c.cur)}` : '· —'}
                          </option>
                        ))}
                      </select>
                      <div style={{ fontSize: 10, color: C.dim, marginTop: 4 }}>{r.listEur ? `list = ${eur(r.listEur)}` : ' '}</div>
                    </div>
                    {/* paid price */}
                    <div style={{ minWidth: 170 }}>
                      <div style={fieldLabel}>paid price</div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <input className="pk-in" value={(r.paidNative).toLocaleString('en-US')} onChange={e => setPaid(i, parseNum(e.target.value))} style={{ flex: 1, padding: '8px 10px' }} />
                        <select className="pk-sel" value={r.paidCur} onChange={e => setPaidCur(i, e.target.value)} style={{ padding: '8px 8px' }}>
                          {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div style={{ fontSize: 10, color: C.dim, marginTop: 4 }}>{r.paidCur !== 'EUR' ? `= ${eur(r.paidEur)}` : ' '}</div>
                    </div>

                    {/* stats group — pushed right, divided */}
                    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', background: 'rgba(0,0,0,0.25)', border: `1px solid ${C.line}`, borderRadius: 12, padding: '10px 4px' }}>
                      <Stat label="Δ list" value={eurS(r.dList)} valColor={r.dList <= 0 ? C.teal : C.amber} hint={`${r.dPct>0?'+':''}${r.dPct.toFixed(0)}%`} />
                      <div style={{ width: 1, alignSelf: 'stretch', background: C.line, margin: '2px 0' }} />
                      <Stat label="eff. cost" value={eur(r.eff)} hint={' '} />
                      <div style={{ width: 1, alignSelf: 'stretch', background: C.line, margin: '2px 0' }} />
                      {/* Market cell - editable; warns when unset */}
                      <div style={{ minWidth: 104, padding: '0 14px', textAlign: 'right' }}>
                        <div style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.dim, marginBottom: 4, fontWeight: 600 }}>market</div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: r.marketEur > 0 ? C.cream : C.dim, fontVariantNumeric: 'tabular-nums' }}>{eur(r.marketEur)}</div>
                        {r.marketEur > 0
                          ? <button onClick={() => setMarketEdit({ wid: r.w.id, ref: r.w.ref, model: r.w.name || r.w.model, value: String(Math.round(r.w.market || 0)) })}
                                    style={{ marginTop: 3, background: 'transparent', border: 'none', color: C.gold, fontSize: 10, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>edit market</button>
                          : <button onClick={() => setMarketEdit({ wid: r.w.id, ref: r.w.ref, model: r.w.name || r.w.model, value: '' })}
                                    style={{ marginTop: 3, color: C.amber, fontSize: 10, cursor: 'pointer', padding: '2px 7px', background: C.amber + '1a', border: '1px solid ' + C.amber + '55', borderRadius: 999, whiteSpace: 'nowrap' }}>set price</button>}
                      </div>
                    </div>
                  </div>
                  {r.marketEur <= 0 && (
                    <div style={{ marginTop: 10, fontSize: 11, color: C.amber }}>
                      No market price set - package margin is not meaningful for this piece until you set it.
                    </div>
                  )}
                </div>
              );
              })}
            </div>
          </div>
        )}

        {tab === 'lib' && (() => {
          const q = libSearch.trim().toLowerCase();
          const filtered = q
            ? watches.filter(w => searchText(w).includes(q))
            : watches;
          // One chip per edition in the list: click to see just those pieces
          const editions = [...new Set(watches.map(w => w.edition).filter(Boolean))];
          return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 14, color: C.mut }}>
                {q ? `${filtered.length} of ${watches.length} references` : `${watches.length} references`} · list prices in native currency · market price your choice
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {editions.map(ed => {
                  const on = q === ed.toLowerCase();
                  return (
                    <button key={ed} onClick={() => setLibSearch(on ? '' : ed)} title={on ? 'Show every reference' : `Show only the ${ed} pieces`}
                            style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', padding: '7px 12px', borderRadius: 999, cursor: 'pointer',
                                     background: on ? '#FFC23333' : '#FFC23314', border: `1px solid ${on ? C.amber : '#FFC23355'}`, color: C.amber, whiteSpace: 'nowrap' }}>
                      New · {ed} · {watches.filter(w => w.edition === ed).length}
                    </button>
                  );
                })}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#070A0F', border: `1px solid ${C.line}`, borderRadius: 9, padding: '6px 11px', minWidth: 240 }}>
                  <Search size={14} style={{ color: C.mut, flexShrink: 0 }} />
                  <input value={libSearch} onChange={e => setLibSearch(e.target.value)}
                         placeholder="Search reference, model or name…"
                         style={{ background: 'transparent', border: 'none', outline: 'none', color: C.cream, fontSize: 13, flex: 1, width: 140 }} />
                  {libSearch && <button onClick={() => setLibSearch('')} title="Clear" style={{ background: 'transparent', border: 'none', color: C.mut, cursor: 'pointer', padding: 0, display: 'flex' }}><X size={14}/></button>}
                </div>
                <button className="pk-btn" onClick={addWatch}><Plus size={14}/> New piece</button>
              </div>
            </div>
            {filtered.length === 0 && (
              <div style={{ textAlign: 'center', color: C.dim, padding: '30px 0', fontSize: 13 }}>
                No references match “{libSearch}”.
              </div>
            )}
            {filtered.map(w => {
              const b = bestListEur(w, fx);
              const mEur = toEur(w.market || 0, w.marketCur || 'EUR', fx);
              return (
                <div key={w.id} style={{ background: C.panel, border: `1px solid ${w.edition ? '#FFC23340' : C.line}`, borderRadius: 12, padding: 14 }}>
                  {w.edition && <div style={{ marginBottom: 10 }}><EditionTag w={w} /></div>}
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 12 }}>
                    <div style={{ width: 150 }}>
                      <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>reference</div>
                      <input className="pk-in" value={w.ref} placeholder="5968A-001" onChange={e => updWatch(w.id, { ref: e.target.value })} />
                    </div>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>model</div>
                      <input className="pk-in" value={w.model} placeholder="Aquanaut Chrono…" onChange={e => updWatch(w.id, { model: e.target.value })} />
                    </div>
                    <div style={{ flex: 1.6, minWidth: 200 }}>
                      <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>name</div>
                      <input className="pk-in" value={w.name || ''} placeholder="Perpetual Calendar…" onChange={e => updWatch(w.id, { name: e.target.value })} />
                    </div>
                    <div style={{ width: 180 }}>
                      <div style={{ fontSize: 10, color: C.gold, marginBottom: 3 }}>market price</div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input className="pk-in" value={(w.market||0).toLocaleString('en-US')} onChange={e => updWatch(w.id, { market: parseNum(e.target.value) })} style={{ borderColor: C.gold, flex: 1 }} />
                        <select className="pk-sel" value={w.marketCur || 'EUR'} onChange={e => updWatch(w.id, { marketCur: e.target.value })}>
                          {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div style={{ fontSize: 10, color: C.dim, marginTop: 2 }}>{(w.marketCur||'EUR') !== 'EUR' ? `= ${eur(mEur)}` : ''}</div>
                    </div>
                    <button onClick={() => delWatch(w.id)} className="pk-btn" style={{ padding: '7px 9px', borderColor: '#5A1E28' }}><Trash2 size={14}/></button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8 }}>
                    {COUNTRIES.map(c => {
                      const isBest = b.code === c.code && (w.list?.[c.code] > 0);
                      const native = w.list?.[c.code] || 0;
                      return (
                        <div key={c.code}>
                          <div style={{ fontSize: 10, color: isBest ? C.teal : C.dim, marginBottom: 3, display: 'flex', justifyContent: 'space-between' }}>
                            <span>{c.flag} {c.name} <span style={{ color: C.dim }}>({c.cur})</span></span>{isBest && <span>↓ best</span>}
                          </div>
                          <input className="pk-in" value={native ? native.toLocaleString('en-US') : ''} placeholder="—"
                                 onChange={e => updList(w.id, c.code, parseNum(e.target.value))}
                                 style={isBest ? { borderColor: C.teal } : {}} />
                          <div style={{ fontSize: 10, color: C.dim, marginTop: 2 }}>{native && c.cur !== 'EUR' ? `= ${eur(toEur(native, c.cur, fx))}` : ''}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          );
        })()}

        {tab === 'set' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}><Coins size={15} style={{ color: C.gold }}/> Manual FX rates</div>
              <div style={{ fontSize: 12, color: C.mut, marginBottom: 14 }}>You set the current rate. All calculations convert to euro using these values. 1 unit of currency = how many euros.</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
                {CURRENCIES.filter(c => c !== 'EUR').map(c => (
                  <div key={c} style={{ background: C.panel2, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12 }}>
                    <div style={{ fontSize: 12, color: C.mut, marginBottom: 6 }}>1 {c} =</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input className="pk-in" type="number" step="0.0001" value={fx[c] ?? ''} onChange={e => setRate(c, parseFloat(e.target.value) || 0)} style={{ borderColor: C.gold }} />
                      <span style={{ color: C.gold, fontSize: 14 }}>€</span>
                    </div>
                  </div>
                ))}
                <div style={{ background: C.panel2, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, opacity: 0.6 }}>
                  <div style={{ fontSize: 12, color: C.mut, marginBottom: 6 }}>1 EUR =</div>
                  <div style={{ fontSize: 15, color: C.cream }}>1.00 € <span style={{ fontSize: 11, color: C.dim }}>(base)</span></div>
                </div>
              </div>
            </div>
            <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>List countries</div>
              <div style={{ fontSize: 12, color: C.mut, marginBottom: 12 }}>Five markets, each in its native currency.</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {COUNTRIES.map(c => (
                  <span key={c.code} style={{ padding: '6px 12px', borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13 }}>{c.flag} {c.name} · <span style={{ color: C.gold }}>{c.cur}</span></span>
                ))}
              </div>
            </div>
            <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Data backup</div>
              <div style={{ fontSize: 12, color: C.mut, marginBottom: 12 }}>Price list and FX rates are saved on this device. Export a JSON for safety.</div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button className="pk-btn" onClick={exportJSON}><Download size={14}/> Export JSON</button>
                <label className="pk-btn" style={{ cursor: 'pointer' }}><Upload size={14}/> Import JSON
                  <input type="file" accept="application/json" onChange={importJSON} style={{ display: 'none' }} />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ── Market price editor modal (Feature 1) ── */}
        {marketEdit && (
          <div onClick={(e) => { if (e.target === e.currentTarget) setMarketEdit(null); }}
               style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <div style={{ width: 380, maxWidth: '92vw', background: C.panel, border: `1px solid ${C.line}`, borderRadius: 16, padding: 20, boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: C.cream }}>Set market price</div>
              <div style={{ fontSize: 12, color: C.mut, marginTop: 2 }}>{marketEdit.ref} · {marketEdit.model}</div>
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.dim, marginBottom: 6, fontWeight: 600 }}>Market price (EUR)</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: C.gold, fontSize: 16 }}>€</span>
                  <input className="pk-in" autoFocus value={marketEdit.value}
                         onChange={e => setMarketEdit(m => ({ ...m, value: e.target.value.replace(/[^0-9]/g, '') }))}
                         onKeyDown={e => { if (e.key === 'Enter') saveMarketEdit(); if (e.key === 'Escape') setMarketEdit(null); }}
                         placeholder="0" style={{ flex: 1, fontVariantNumeric: 'tabular-nums' }} />
                </div>
                <div style={{ fontSize: 10.5, color: C.dim, marginTop: 6 }}>Stored on this watch in the price list — updates this and any future deal using it.</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
                <button className="pk-btn" onClick={() => setMarketEdit(null)}>Cancel</button>
                <button className="pk-btn" onClick={saveMarketEdit} style={{ borderColor: C.gold, color: C.gold }}>Save</button>
              </div>
            </div>
          </div>
        )}

        {/* ── Save-deal name modal (Feature 2) ── */}
        {saveModal && (
          <div onClick={(e) => { if (e.target === e.currentTarget) setSaveModal(null); }}
               style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <div style={{ width: 400, maxWidth: '92vw', background: C.panel, border: `1px solid ${C.line}`, borderRadius: 16, padding: 20, boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: C.cream }}>Save deal</div>
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.dim, marginBottom: 6, fontWeight: 600 }}>Deal name</div>
                <input className="pk-in" autoFocus value={saveModal.name}
                       onChange={e => setSaveModal(m => ({ ...m, name: e.target.value }))}
                       onKeyDown={e => { if (e.key === 'Enter' && saveModal.name.trim()) commitSaveAsNew(saveModal.name.trim()); if (e.key === 'Escape') setSaveModal(null); }}
                       placeholder="Deal name" />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
                <button className="pk-btn" onClick={() => setSaveModal(null)}>Cancel</button>
                <button className="pk-btn" disabled={!saveModal.name.trim()} onClick={() => commitSaveAsNew(saveModal.name.trim())} style={{ borderColor: C.gold, color: C.gold }}>Save</button>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

function modeBtn(on, C) {
  return { background: on ? C.gold : 'transparent', color: on ? '#04101F' : C.mut, border: `1px solid ${on ? C.gold : C.line}`, borderRadius: 8, padding: '7px 14px', fontSize: 13, fontWeight: on ? 600 : 400, cursor: 'pointer' };
}

function Metric({ C, n, label, value, sub, color, big }) {
  // accent drives the left strip + corner glow via the --accent CSS var
  const accent = color || C.gold;
  return (
    <div className="pk-metric" style={{ '--accent': accent }}>
      <div style={{ fontSize: 10.5, color: C.mut, display: 'flex', alignItems: 'center', gap: 7, textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>
        {n && <span style={{ width: 17, height: 17, borderRadius: 6, background: accent, color: '#070A0F', fontSize: 10, fontWeight: 800, display: 'grid', placeItems: 'center', flexShrink: 0 }}>{n}</span>}
        {label}
      </div>
      <div className="pk-metric-val" style={{ fontSize: big ? 30 : 25, fontWeight: 700, color, marginTop: 12 }}>{value}</div>
      <div style={{ fontSize: 11, color: C.dim, marginTop: 4 }}>{sub}</div>
    </div>
  );
}

function AddPiece({ C, watches, fx, onAdd }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);
  const filtered = watches.filter(w => searchText(w).includes(q.toLowerCase()));
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="pk-btn" onClick={() => setOpen(o => !o)} style={{ padding: '10px 16px' }}><Plus size={15}/> Add piece to deal <ChevronDown size={14}/></button>
      {open && (
        <div style={{ position: 'absolute', top: '110%', left: 0, zIndex: 30, width: 380, maxWidth: '90vw', background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: 10, boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#070A0F', border: `1px solid ${C.line}`, borderRadius: 8, padding: '6px 10px', marginBottom: 8 }}>
            <Search size={14} style={{ color: C.mut }} />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="search ref, model or name" style={{ background: 'transparent', border: 'none', outline: 'none', color: C.cream, fontSize: 13, flex: 1 }} />
          </div>
          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            {filtered.length === 0 && <div style={{ padding: 14, fontSize: 13, color: C.dim, textAlign: 'center' }}>no pieces — add one in Price list</div>}
            {filtered.map(w => {
              const b = bestListEur(w, fx);
              return (
                <div key={w.id} onClick={() => { onAdd(w.id); setOpen(false); setQ(''); }} style={{ padding: '9px 10px', borderRadius: 8, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                     onMouseEnter={e => e.currentTarget.style.background = '#1A2230'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <div style={{ minWidth: 0, paddingRight: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>{w.ref || '—'} <EditionTag w={w} small /></div>
                    <div style={{ fontSize: 11, color: C.mut }}>{w.name ? `${w.name} · ${w.model}` : w.model}</div>
                  </div>
                  <div style={{ fontSize: 11, color: C.dim, textAlign: 'right' }}>
                    {b.eur ? <>best {eur(b.eur)}<br/>{COUNTRIES.find(c=>c.code===b.code)?.flag} {b.code} · {b.cur}</> : 'no list'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Mount ─────────────────────────────────────────────────────────────────
const bootEl = document.getElementById('__boot');
if (bootEl) bootEl.remove();
const root = createRoot(document.getElementById('root'));
root.render(<PatekDesk />);
