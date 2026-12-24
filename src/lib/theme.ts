// src/lib/theme.ts — theme, font size and primary colour.
// Applied from localStorage before first paint (no flash), and saved to the user's account so the
// same look follows them to every device (see PreferencesSync).
export type ThemeMode = 'light' | 'dark' | 'auto';
export type FontSize = 'small' | 'medium' | 'large';

const THEME_KEY = 'pos-theme';
const FONT_KEY = 'pos-font-size';
const PRIMARY_KEY = 'pos-primary';
const PALETTE_KEY = 'pos-primary-palette';
export const FONT_PX: Record<FontSize, number> = { small: 14, medium: 16, large: 18 };

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode etc. */ }
}

export function getTheme(): ThemeMode {
  const v = read(THEME_KEY);
  return v === 'dark' || v === 'auto' ? v : 'light';
}
export function getFontSize(): FontSize {
  const v = read(FONT_KEY);
  return v === 'small' || v === 'large' ? v : 'medium';
}

export function applyTheme(mode: ThemeMode) {
  const dark = mode === 'dark' || (mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}
export function applyFontSize(size: FontSize) {
  document.documentElement.style.fontSize = FONT_PX[size] + 'px';
}

// ── Sync with the account ───────────────────────────────────────────────────
export type Prefs = { theme: ThemeMode; fontSize: FontSize; primary: string };
let pending: Partial<Prefs> = {};
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let lastLocalChange = 0;

/** Save a local change to the account (batched, so dragging a colour picker is one request). */
export function pushPrefs(p: Partial<Prefs>) {
  lastLocalChange = Date.now();
  pending = { ...pending, ...p };
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    const body = pending; pending = {};
    fetch('/api/me/preferences', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { });
  }, 500);
}
export function getLocalPrefs(): Prefs { return { theme: getTheme(), fontSize: getFontSize(), primary: getPrimary() }; }

/** Take preferences saved on another device. Skipped while this device is mid-change, so it never fights the user. */
export function adoptPrefs(p: Partial<Prefs>) {
  if (Object.keys(pending).length > 0 || Date.now() - lastLocalChange < 5000) return;
  let changed = false;
  if (p.theme && p.theme !== getTheme()) { write(THEME_KEY, p.theme); applyTheme(p.theme); changed = true; }
  if (p.fontSize && p.fontSize !== getFontSize()) { write(FONT_KEY, p.fontSize); applyFontSize(p.fontSize); changed = true; }
  const primary = p.primary && normalizeHex(p.primary);
  if (primary && primary !== getPrimary()) { storePrimary(primary); changed = true; }
  if (changed) window.dispatchEvent(new Event('prefs-changed'));
}

export function setTheme(mode: ThemeMode) { write(THEME_KEY, mode); applyTheme(mode); pushPrefs({ theme: mode }); }
export function setFontSize(size: FontSize) { write(FONT_KEY, size); applyFontSize(size); pushPrefs({ fontSize: size }); }

// ── Primary colour ──────────────────────────────────────────────────────────
// The app is styled with Tailwind's blue-* classes. Tailwind v4 builds those from --color-blue-*
// variables, so replacing the variables on <html> recolours every button, link, focus ring and
// active nav item at once. The chosen colour becomes the 600 shade; the rest is derived from it.
export const DEFAULT_PRIMARY = '#16a34a';   // must match the @theme block in globals.css
export const PRIMARY_PRESETS: { label: string; hex: string }[] = [
  { label: 'Green', hex: DEFAULT_PRIMARY },
  { label: 'Blue', hex: '#2563eb' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Teal', hex: '#0d9488' },
  { label: 'Purple', hex: '#9333ea' },
  { label: 'Rose', hex: '#e11d48' },
  { label: 'Orange', hex: '#ea580c' },
  { label: 'Slate', hex: '#475569' },
];

export function normalizeHex(v: string): string | null {
  const m = v.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(m)) return '#' + m.split('').map(c => c + c).join('').toLowerCase();
  if (/^[0-9a-f]{6}$/i.test(m)) return '#' + m.toLowerCase();
  return null;
}
function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(hex: string, target: number, t: number): string {
  const out = toRgb(hex).map(c => Math.round(c + (target - c) * t));
  return '#' + out.map(c => c.toString(16).padStart(2, '0')).join('');
}
/** Shades 50–950 around the chosen colour (which is shade 600). */
export function buildPalette(hex: string): Record<string, string> {
  return {
    '50': mix(hex, 255, 0.95), '100': mix(hex, 255, 0.9), '200': mix(hex, 255, 0.8),
    '300': mix(hex, 255, 0.65), '400': mix(hex, 255, 0.4), '500': mix(hex, 255, 0.18),
    '600': hex,
    '700': mix(hex, 0, 0.18), '800': mix(hex, 0, 0.34), '900': mix(hex, 0, 0.5), '950': mix(hex, 0, 0.68),
  };
}
/** WCAG contrast of white text on this colour; buttons are white-on-primary, so aim for 4.5+. */
export function contrastWithWhite(hex: string): number {
  const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  const [r, g, b] = toRgb(hex).map(lin);
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
export function getPrimary(): string {
  return normalizeHex(read(PRIMARY_KEY) ?? '') ?? DEFAULT_PRIMARY;
}
export function applyPrimary(hex: string) {
  const style = document.documentElement.style;
  const palette = buildPalette(hex);
  for (const shade of Object.keys(palette)) {
    if (hex === DEFAULT_PRIMARY) style.removeProperty(`--color-blue-${shade}`);   // back to the default palette in globals.css
    else style.setProperty(`--color-blue-${shade}`, palette[shade]);
  }
}
function storePrimary(hex: string) {
  if (hex === DEFAULT_PRIMARY) { write(PRIMARY_KEY, ''); write(PALETTE_KEY, ''); }
  else { write(PRIMARY_KEY, hex); write(PALETTE_KEY, JSON.stringify(buildPalette(hex))); }
  applyPrimary(hex);
}
export function setPrimary(hex: string) { storePrimary(hex); pushPrefs({ primary: hex }); }

/** Runs before first paint (inlined in <head>) so there is no light flash in dark mode. */
export const THEME_INIT_SCRIPT = `(function(){try{
var t=localStorage.getItem('${THEME_KEY}'),f=localStorage.getItem('${FONT_KEY}'),d=document.documentElement;
if(t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches))d.classList.add('dark');
if(f==='small')d.style.fontSize='14px';else if(f==='large')d.style.fontSize='18px';
var p=localStorage.getItem('${PALETTE_KEY}');if(p){var o=JSON.parse(p);for(var k in o)d.style.setProperty('--color-blue-'+k,o[k]);}
}catch(e){}})();`;
