/**
 * Overlay styles (inside shadow roots). Animations only touch transform and opacity so they
 * stay on the compositor (and the drawer's clip, as it unrolls); performance mode (:host(.perf)) turns them and all blur off.
 */
export const STYLES = /* css */ `
:host {
  --accent: #ff4e45;
  --bg: rgba(16, 16, 20, 0.94);
  --bg-solid: #141418;
  --raise: rgba(255, 255, 255, 0.06);
  --raise-2: rgba(255, 255, 255, 0.1);
  --line: rgba(255, 255, 255, 0.08);
  --text: #f4f4f6;
  --muted: rgba(255, 255, 255, 0.62);
  --faint: rgba(255, 255, 255, 0.4);
  --radius: 16px;
  --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --font: "YouTube Sans", Roboto, "Segoe UI", "Noto Sans Arabic", system-ui, sans-serif;
  font-family: var(--font);
  color: var(--text);
  font-size: 14px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}
:host(.click-through) * { pointer-events: none !important; }
:host(.perf) *, :host(.perf) *::before, :host(.perf) *::after {
  transition: none !important; animation: none !important; backdrop-filter: none !important;
}
:host(.rm) *, :host(.rm) *::before, :host(.rm) *::after { transition: none !important; animation: none !important; }
/* High contrast: brighter secondary text, solid surfaces, visible edges and a bold focus ring. */
:host(.hc) {
  --bg: #000; --bg-solid: #000; --raise: #1c1c1c; --raise-2: #2a2a2a;
  --line: rgba(255, 255, 255, 0.55); --muted: rgba(255, 255, 255, 0.92); --faint: rgba(255, 255, 255, 0.75);
}
:host(.hc) .switch, :host(.hc) .btn, :host(.hc) .chip, :host(.hc) .select, :host(.hc) .text { border: 2px solid rgba(255, 255, 255, 0.8); }
:host(.hc) .switch .knob { top: 1px; inset-inline-start: 1px; }
:host(.hc) button:focus-visible, :host(.hc) input:focus-visible, :host(.hc) select:focus-visible, :host(.hc) textarea:focus-visible, :host(.hc) [tabindex]:focus-visible {
  outline: 3px solid #ffd400; outline-offset: 3px; box-shadow: 0 0 0 6px #000;
}
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 2px;
}
.icon { display: block; flex: none; }
/* Arrows that point somewhere mirror with our language; play, pause and the EQ sliders do not. */
:host([dir=rtl]) .flip { transform: scaleX(-1); }
h2, h3, p { margin: 0; }

/* ---------- Toolbar (in YTM's top bar) ---------- */
.toolbar { display: flex; gap: 2px; align-items: center; padding: 0 6px; border-inline-end: 1px solid var(--line); margin-inline-end: 4px; }
.tb-btn {
  position: relative; width: 40px; height: 40px; border-radius: 50%;
  display: grid; place-items: center; color: rgba(255,255,255,0.86);
  transition: background-color 150ms, color 150ms, transform 150ms var(--ease);
}
.tb-btn:hover { background: var(--raise-2); color: #fff; }
.tb-btn:active { transform: scale(0.92); }
.tb-btn.active { color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); }
.fallback-launcher .toolbar { background: var(--bg); border: 1px solid var(--line); border-radius: 999px; padding: 4px; }

/* Tooltips */
[data-tip] { position: relative; }
[data-tip]::after {
  content: attr(data-tip); position: absolute; top: calc(100% + 8px); left: 50%;
  transform: translate(-50%, -4px); opacity: 0; pointer-events: none; white-space: nowrap;
  background: #2a2a30; color: #fff; font-size: 12px; padding: 5px 9px; border-radius: 8px;
  box-shadow: 0 4px 14px rgba(0,0,0,0.4); transition: opacity 120ms, transform 120ms var(--ease); z-index: 10;
}
[data-tip]:hover::after { opacity: 1; transform: translate(-50%, 0); transition-delay: 350ms; }

/* ---------- Drawer ---------- */
.drawer {
  position: absolute; top: 72px; right: 12px; bottom: 84px; width: min(400px, calc(100vw - 24px));
  display: flex; flex-direction: column; pointer-events: auto;
  background: var(--bg); border: 1px solid var(--line); border-radius: 20px;
  box-shadow: 0 24px 60px rgba(0,0,0,0.55), 0 2px 8px rgba(0,0,0,0.3);
  backdrop-filter: blur(24px) saturate(1.2);
  /* Drops down from the top bar: it unrolls from its top edge. Open, the clip leaves room for the shadow and tooltips. */
  isolation: isolate; clip-path: inset(0 0 100% 0 round 20px); transform: translateY(-16px); opacity: 0; visibility: hidden;
  transition: clip-path 240ms var(--ease), transform 240ms var(--ease), opacity 160ms 60ms, visibility 0s 240ms;
}
.drawer.open { clip-path: inset(-100px round 20px); transform: none; opacity: 1; visibility: visible; transition: clip-path 420ms var(--ease), transform 420ms var(--ease), opacity 120ms, visibility 0s; }
/* The drawer sits on the side YouTube Music itself uses (its own direction, not our language). */
:host(.ytm-rtl) .drawer { right: auto; left: 12px; }
:host(.perf) .drawer { background: var(--bg-solid); }
.tabs { display: flex; align-items: center; gap: 2px; padding: 10px 10px 4px; padding-inline-start: 22px; }
.tabs .spacer { flex: 1; }
.tab { padding: 8px 0; margin-inline-end: 18px; font-size: 15px; font-weight: 600; color: var(--muted); transition: color 150ms; }
.tab:hover, .tab.active { color: var(--text); }
.drawer-content { flex: 1; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.2) transparent; }
.panel-body { padding: 16px 18px 22px; display: flex; flex-direction: column; gap: 16px; animation: panel-in 260ms var(--ease); }
@keyframes panel-in { from { opacity: 0; transform: translateY(6px); } }

/* ---------- Panel window ---------- */
/* No blur: the Equalizer and Themes change what's behind it. */
.window-backdrop { position: absolute; inset: 0; pointer-events: auto; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; padding: 24px; animation: fade-in 160ms; }
.window { display: flex; width: min(920px, 100%); height: min(720px, 100%); overflow: hidden; pointer-events: auto; background: var(--bg-solid); border: 1px solid var(--line); border-radius: 20px; box-shadow: 0 30px 80px rgba(0,0,0,0.6); outline: none; animation: modal-in 260ms var(--ease); }
.window-nav { flex: 0 0 172px; display: flex; flex-direction: column; gap: 2px; padding: 14px 10px; background: rgba(255,255,255,0.03); border-inline-end: 1px solid var(--line); overflow-y: auto; }
.window-tab { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; font-weight: 500; text-align: start; color: var(--muted); transition: background-color 150ms, color 150ms; }
.window-tab > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.window-tab .on-dot { flex: none; width: 7px; height: 7px; margin-inline-start: auto; border-radius: 50%; background: var(--accent); }
.window-tab:hover { background: var(--raise); color: var(--text); }
.window-tab.active { color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
.window-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.window-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 14px 10px; padding-inline-start: 22px; }
.window-head h2 { font-size: 20px; font-weight: 650; letter-spacing: -0.01em; }
.window-content { flex: 1; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.2) transparent; }
.window .panel-body { padding: 6px 22px 24px; }
.window .hslider { width: 170px; }
.window .theme-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
.window .shortcut-groups { columns: 2 300px; column-gap: 18px; }
.window .shortcut-groups .section { break-inside: avoid; margin-bottom: 14px; }
/* Editing a theme: out of the way, and the page can still be used. */
.window-backdrop.preview { background: none; pointer-events: none; justify-content: flex-end; }
.preview .window { width: min(400px, 100%); height: auto; max-height: 100%; }
.preview .window-nav { display: none; }

.hero { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.hero-title { font-size: 20px; font-weight: 600; letter-spacing: -0.01em; }
.hero-sub { color: var(--muted); font-size: 13px; margin-top: 2px; }
.lead { color: var(--muted); font-size: 13px; }
.lead .icon { display: inline-block; vertical-align: -2px; }
.note { display: flex; gap: 8px; align-items: flex-start; font-size: 12.5px; color: var(--muted); background: var(--raise); border-radius: 12px; padding: 10px 12px; }
.note .icon { margin-top: 1px; color: var(--accent); }
.credit { color: var(--faint); font-size: 11.5px; text-align: center; }

/* ---------- Sections, rows, controls ---------- */
.section { display: flex; flex-direction: column; gap: 2px; }
.section-head { display: flex; align-items: center; justify-content: space-between; margin: 6px 2px 6px; }
.section-head h3 { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--faint); }
.row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; background: var(--raise); }
.section > .row:first-of-type, .section-head + .row { border-radius: 14px 14px 4px 4px; }
.section > .row:last-child { border-radius: 4px 4px 14px 14px; }
.section-head + .row:last-child { border-radius: 14px; }
.row-icon { color: var(--muted); }
.row-text { flex: 1; min-width: 0; }
.row-title { font-weight: 500; }
.row-hint { color: var(--muted); font-size: 12px; margin-top: 2px; }
.row-control { display: flex; align-items: center; gap: 10px; flex: none; }
.value { font-variant-numeric: tabular-nums; color: var(--muted); font-size: 12px; min-width: 44px; text-align: end; }

.switch { width: 40px; height: 24px; border-radius: 999px; background: rgba(255,255,255,0.18); position: relative; transition: background-color 180ms; flex: none; }
.switch:disabled { opacity: 0.4; cursor: default; }
.switch .knob { position: absolute; top: 3px; inset-inline-start: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.4); transition: transform 220ms var(--ease); }
.switch.on { background: var(--accent); }
.switch.on .knob { transform: translateX(16px); }
:host([dir=rtl]) .switch.on .knob { transform: translateX(-16px); }

.btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 999px; background: var(--raise-2); font-weight: 500; font-size: 13px; transition: background-color 150ms, transform 120ms; }
.btn:hover { background: rgba(255,255,255,0.16); }
.btn:active { transform: scale(0.97); }
.btn.primary { background: var(--accent); color: #0b0b0b; }
.btn.primary:hover { filter: brightness(1.08); }
.btn:disabled { opacity: 0.45; cursor: default; }
.actions { display: flex; gap: 8px; flex-wrap: wrap; }
.icon-btn { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; color: var(--muted); transition: background-color 150ms, color 150ms; }
.icon-btn:hover { background: var(--raise-2); color: var(--text); }
.icon-btn.active { color: var(--accent); }

.text { width: 100%; background: rgba(0,0,0,0.3); border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; color: var(--text); font: inherit; resize: vertical; }
.text:focus { border-color: var(--accent); outline: none; }
.select { background: rgba(0,0,0,0.3); color: var(--text); border: 1px solid var(--line); border-radius: 10px; padding: 6px 8px; font: inherit; max-width: 170px; }
.inline-form { display: flex; gap: 8px; width: 100%; }

input[type=range] { -webkit-appearance: none; appearance: none; background: transparent; cursor: pointer; }
input[type=range]::-webkit-slider-runnable-track { height: 4px; border-radius: 4px; background: rgba(255,255,255,0.16); }
input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #fff; margin-top: -6px; box-shadow: 0 1px 4px rgba(0,0,0,0.5); transition: transform 120ms; }
input[type=range]:hover::-webkit-slider-thumb { transform: scale(1.15); }
.hslider { width: 110px; }

.keys { display: inline-flex; gap: 3px; align-items: center; }
.keys.none { color: var(--faint); font-size: 12px; }
kbd { font: 600 11px/1 var(--font); padding: 4px 6px; border-radius: 6px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.12); border-bottom-width: 2px; color: var(--text); min-width: 22px; text-align: center; }
.keys.muted kbd { background: rgba(255,255,255,0.06); color: var(--muted); }
.keys.recording { color: var(--accent); font-size: 12px; font-weight: 600; animation: pulse 1.2s infinite; }
.keys.recording small { color: var(--faint); font-weight: 400; margin-inline-start: 4px; }
@keyframes pulse { 50% { opacity: 0.55; } }

/* ---------- Listening stats ---------- */
.st-time { font-size: 30px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; }
.st-chart { display: flex; gap: 3px; height: 116px; }
.st-col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.st-track { flex: 1; display: flex; align-items: flex-end; border-radius: 4px; background: var(--raise); overflow: hidden; }
.st-bar { width: 100%; border-radius: 4px 4px 0 0; background: var(--accent); }
.st-label { height: 14px; font-size: 10px; color: var(--muted); text-align: center; white-space: nowrap; }
.st-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 0; }
.st-tiles > div { display: flex; flex-direction: column-reverse; padding: 10px 12px; border-radius: 12px; background: var(--raise); }
.st-tiles dt { color: var(--muted); font-size: 12px; }
.st-tiles dd { margin: 0; font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.st-item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 10px; border-radius: 10px; background: var(--raise); text-align: start; }
button.st-item:not(:disabled):hover { background: var(--raise-2); }
button.st-item:disabled { cursor: default; }
.st-item .num { width: 18px; text-align: end; color: var(--faint); font-variant-numeric: tabular-nums; }
.st-item img, .st-noart { width: 38px; height: 38px; border-radius: 6px; object-fit: cover; flex: none; background: var(--raise-2); display: grid; place-items: center; color: var(--faint); }
.st-text { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
/* As wide as their words, so a title in the other direction still starts on our side. */
.st-text bdi { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.st-name { font-weight: 500; }
.st-sub { color: var(--muted); font-size: 12px; }
.st-recap { display: flex; flex-direction: column; gap: 10px; }
.st-lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px 18px; align-items: start; }
.st-recap canvas { width: min(100%, 380px); aspect-ratio: 4 / 5; border-radius: 14px; background: var(--raise); }

/* ---------- Equalizer ---------- */
.visualizer { width: 100%; height: 56px; display: block; border-radius: 12px; background: rgba(0,0,0,0.25); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { padding: 6px 12px; border-radius: 999px; background: var(--raise); font-size: 12.5px; color: var(--muted); border: 1px solid transparent; transition: background-color 150ms, color 150ms, border-color 150ms; }
.chip:hover { background: var(--raise-2); color: var(--text); }
.chip.selected { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 60%, transparent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
.chip.custom { display: inline-flex; align-items: center; gap: 2px; padding-inline-end: 4px; }
.chip-x { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; opacity: 0.6; }
.chip-x:hover { opacity: 1; background: var(--raise-2); }
.bands { direction: ltr; display: grid; grid-template-columns: 26px repeat(10, 1fr); align-items: stretch; gap: 0; background: var(--raise); border-radius: 16px; padding: 12px 6px 10px 2px; }
.db-scale { display: flex; flex-direction: column; justify-content: space-between; font-size: 10px; color: var(--faint); padding: 22px 0 22px; text-align: right; }
.band { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.band-value { font-size: 10.5px; font-variant-numeric: tabular-nums; color: var(--faint); height: 14px; }
.band-value.pos { color: var(--accent); }
.band-value.neg { color: var(--muted); }
.band-label { font-size: 10.5px; color: var(--muted); }
.vslider { writing-mode: vertical-lr; direction: rtl; width: 24px; height: 150px; }
.vslider::-webkit-slider-runnable-track { width: 4px; height: auto; background: linear-gradient(to top, rgba(255,255,255,0.12), rgba(255,255,255,0.22)); }
.vslider::-webkit-slider-thumb { margin-top: 0; margin-left: -6px; background: var(--accent); }
.eq.off .bands, .eq.off .chips { opacity: 0.55; }

/* ---------- Lyrics ---------- */
/* The cover behind the lyrics, in the panel and in full screen. */
.wash { position: absolute; inset: 0; z-index: -1; overflow: hidden; border-radius: inherit; background: var(--bg-solid); }
.wash div { position: absolute; inset: -90px; background: center / cover no-repeat; filter: blur(70px) saturate(1.25); transform: translateZ(0); }
.wash::after { content: ""; position: absolute; inset: 0; background: rgba(7,10,14,0.68); }
.text-size { position: relative; display: inline-flex; }
.text-size-pop { position: absolute; inset-inline-end: 0; top: calc(100% + 6px); z-index: 6; display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 12px; background: var(--bg-solid); border: 1px solid var(--line); box-shadow: 0 10px 30px rgba(0,0,0,0.45); animation: pop-in 160ms var(--ease); }
.text-size-pop input { width: 130px; }
@keyframes pop-in { from { opacity: 0; transform: translateY(-6px); } }

.lyrics-panel { position: relative; height: 100%; padding: 0 22px 14px; gap: 10px; }
.lyrics-area { position: relative; flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
.lyrics { position: relative; flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; mask-image: linear-gradient(transparent, #000 9%, #000 78%, transparent); }
.lyrics p { font-weight: 600; line-height: 1.35; }
.lyrics.synced { padding-top: 40px; }
/* The line being sung is the biggest and brightest; the rest fade with distance, and what's over fades most. */
.lyrics.synced .ln { margin-bottom: 0.78em; cursor: pointer; opacity: 0.4; transform: scale(0.9); transform-origin: left center; text-wrap: balance; transition: opacity 420ms, transform 420ms var(--ease); }
.lyrics.synced .ln:dir(rtl) { transform-origin: right center; }
.lyrics.synced .ln.d1 { opacity: 0.58; }
.lyrics.synced .ln.d2 { opacity: 0.48; }
.lyrics.synced .ln.past { opacity: 0.3; }
.lyrics.synced.browsing .ln { opacity: 0.78; }
.lyrics.synced .ln.now, .lyrics.synced .ln:hover { opacity: 1; }
.lyrics.synced .ln.now { transform: none; }
.lyrics.synced .ln p { font-weight: 700; line-height: 1.18; letter-spacing: -0.012em; }
.lyrics.synced .ln p.bg { margin-top: 0.3em; font-size: 0.62em; font-weight: 600; letter-spacing: 0; opacity: 0.85; }
/* Second singer: set in a little in the panel, on the other side in full screen. */
.lyrics.synced .ln.right { padding-inline-start: 1.5em; }
.full-lyrics .lyrics.synced .ln.right { padding-inline-start: 0; text-align: end; transform-origin: right center; }
.full-lyrics .lyrics.synced .ln.right:dir(rtl) { transform-origin: left center; }
.lyrics.synced .wg { display: inline-block; white-space: nowrap; }
/* The padding keeps tall and deep letters inside the box the fill is painted in. */
.lyrics.synced .w { display: inline-block; white-space: pre; padding: 0.2em 0; margin: -0.2em 0; }
/* Opacity, not a see-through colour: joined Arabic letters overlap, and would show brighter where they do. */
.lyrics.synced .ln.now .w { color: #fff; opacity: 0.5; }
.lyrics.synced .ln.now .w.sung { opacity: 1; }
/* A word fills as it's sung, in the direction it's read. */
.lyrics.synced .ln.now .w.fill { --to: 90deg; color: transparent; background-clip: text; background-image: linear-gradient(var(--to), #fff calc(var(--p, 0) * 114% - 14%), rgba(255,255,255,0.5) calc(var(--p, 0) * 114%)); }
.lyrics.synced .ln.now .w.fill:dir(rtl) { --to: 270deg; }
/* A long wait: a bar that fills until the singing starts again. */
.lyrics.synced .ln.gap { cursor: default; padding: 0.3em 0; }
.gap i { display: block; width: 3.2em; height: 0.2em; min-height: 4px; border-radius: 1em; background: rgba(255,255,255,0.3); overflow: hidden; }
.gap i::after { content: ""; display: block; height: 100%; border-radius: inherit; background: #fff; transform: translateX(calc((var(--p, 0) - 1) * 100%)); }
.gap:dir(rtl) i::after { transform: translateX(calc((1 - var(--p, 0)) * 100%)); }
.gap.past i::after { transform: none !important; }
.back-wrap { position: absolute; inset-inline: 0; bottom: 44px; z-index: 3; display: flex; justify-content: center; pointer-events: none; opacity: 0; transform: translateY(12px); transition: opacity 200ms, transform 260ms var(--ease); }
.back-wrap.show { opacity: 1; transform: none; }
.back-to-line { padding: 9px 16px; border-radius: 999px; background: #fff; color: #101418; font-size: 14px; font-weight: 600; box-shadow: 0 6px 20px rgba(0,0,0,0.4); }
.show .back-to-line { pointer-events: auto; }
/* Performance mode and Reduce motion: only colours change, a whole word at a time. */
:host(.perf) .lyrics.synced .ln, :host(.rm) .lyrics.synced .ln { transform: none; }
:host(.perf) .lyrics.synced .ln.now .w.fill, :host(.rm) .lyrics.synced .ln.now .w.fill { color: #fff; background: none; }
:host(.hc) .lyrics.synced .ln:not(.now) { opacity: 0.8; }
:host(.hc) .lyrics.synced .ln.now .w:not(.sung) { opacity: 0.75; }
/* The one-time question about Unison, over the lyrics. */
.ask-wrap { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(8,8,11,0.6); backdrop-filter: blur(3px); animation: fade-in 200ms var(--ease); }
.ask-card { max-width: 360px; padding: 18px; border-radius: var(--radius); background: var(--bg-solid); border: 1px solid var(--line); box-shadow: 0 12px 40px rgba(0,0,0,0.5); display: flex; flex-direction: column; gap: 8px; }
.ask-card h3 { font-size: 15px; }
.ask-card p { color: var(--muted); line-height: 1.45; }
.ask-card .actions { display: flex; gap: 8px; margin-top: 6px; }
.lyrics p.credit { color: var(--muted); font-size: 12px; font-weight: 500; margin-top: 24px; }
.lyrics-area > .credit { color: var(--muted); }
.credit .link { color: var(--muted); text-decoration: underline; text-underline-offset: 2px; font-size: inherit; }
.credit .link:hover { color: var(--text); }
.lyrics.plain p { color: rgba(255,255,255,0.85); font-weight: 500; padding: 2px 4px; }
.lyrics-note { color: var(--faint) !important; font-size: 12px; font-weight: 500 !important; margin-bottom: 8px; }
.lyrics-pad { height: 70%; }
.lyrics-empty .actions { justify-content: center; }
/* Listening Rooms. */
/* The songs the room played last, above the one that's playing. */
.recent-head { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 8px; border-radius: 10px; font-size: 13px; font-weight: 600; text-align: start; color: var(--muted); }
.recent-head:hover { background: var(--raise); color: var(--text); }
.room .faint, .room-song .faint, .room-member .faint { color: var(--faint); font-size: 12px; }
.room-intro { color: var(--muted); line-height: 1.45; margin: 0 2px 8px; }
.room .row .text { max-width: 180px; }
.room-error { display: flex; align-items: center; gap: 6px; color: var(--text); background: rgba(255, 180, 0, 0.12); border-radius: 10px; padding: 8px 10px; }
.room-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
.room-head { display: flex; align-items: center; gap: 8px; }
.room-head h3 { font-size: 15px; font-weight: 600; }
.room-head .spacer, .room-member .spacer { flex: 1; }
.room-members { display: flex; flex-direction: column; gap: 2px; background: var(--raise); border-radius: 14px; padding: 6px; }
.room-member { position: relative; display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 10px; }
.room-member .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--faint); flex: none; }
.room-member .dot.on { background: #4ade80; }
.room-member .who { font-weight: 500; }
.room-member .badge { font-size: 11px; padding: 1px 7px; border-radius: 999px; background: color-mix(in srgb, var(--accent) 25%, transparent); color: var(--text); }
.room-menu { position: absolute; inset-inline-end: 6px; top: 34px; z-index: 3; display: flex; flex-direction: column; min-width: 170px; padding: 4px; border-radius: 12px; background: var(--bg-solid); border: 1px solid var(--line); box-shadow: 0 10px 30px rgba(0,0,0,0.45); }
.room-menu button { text-align: start; padding: 8px 10px; border-radius: 8px; }
.room-menu button:hover { background: var(--raise-2); }
.room-menu button.danger { color: #ff8a80; }
.room-song { display: flex; align-items: center; gap: 10px; padding: 8px 10px; background: var(--raise); border-radius: 10px; margin-bottom: 2px; }
.room-song .num { width: 18px; text-align: end; color: var(--faint); font-variant-numeric: tabular-nums; }
.room-song .song-text { flex: 1; min-width: 0; }
.room-song .song-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
.room-song.now { background: color-mix(in srgb, var(--accent) 14%, var(--raise)); }
.room-controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.room-controls .btn:disabled { opacity: 0.5; cursor: default; }
.btn[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 30%, var(--raise-2)); outline: 1px solid var(--accent); }
.room-add { margin-top: 8px; }
.room-add > .hint { display: block; margin-top: 8px; }
/* Opens in place under the button, so it's never cut off at the bottom of the panel. */
.room-add .room-menu { position: static; margin-top: 6px; max-width: 320px; box-shadow: none; }
.room-add .room-menu button { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
.room-add .room-menu button:disabled { opacity: 0.5; cursor: default; background: none; }
.room-check { display: flex; align-items: center; gap: 8px; padding: 8px 10px; margin-top: 2px; border-top: 1px solid var(--line); cursor: pointer; }
.room-check input { accent-color: var(--accent); margin: 0; }
.lyrics-empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; color: var(--muted); padding: 48px 12px; }
.lyrics-skeleton { display: flex; flex-direction: column; gap: 14px; padding: 24px 4px; }
.lyrics-skeleton span { height: 18px; border-radius: 8px; background: linear-gradient(90deg, var(--raise) 0%, var(--raise-2) 50%, var(--raise) 100%); background-size: 200% 100%; animation: shimmer 1.3s linear infinite; }
@keyframes shimmer { to { background-position: -200% 0; } }

/* Full screen rises from the player bar, and sinks back into it. */
.full-lyrics { position: absolute; inset: 0; pointer-events: auto; isolation: isolate; overflow: hidden; background: #08080b; display: flex; animation: rise 460ms var(--ease); }
.full-lyrics.leaving { animation: sink 280ms cubic-bezier(0.5, 0, 0.9, 0.4) forwards; }
@keyframes rise { from { transform: translateY(100%); } }
@keyframes sink { to { transform: translateY(100%); } }
.full-lyrics { --full-size: clamp(28px, 3.3vw, 64px); }
.full-lyrics.with-panel { --full-size: clamp(24px, 2.5vw, 52px); }
.full-side { flex: 0 0 36%; min-width: 0; display: flex; flex-direction: column; justify-content: center; padding-inline: 6vw 3.5vw; }
.full-cover { display: grid; place-items: center; width: min(100%, 56vh); aspect-ratio: 1; margin-inline: auto; border-radius: 14px; object-fit: cover; background: var(--raise); color: var(--faint); box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
.full-song, .seek, .full-controls { width: min(100%, 56vh); margin-inline: auto; }
.full-song { margin-top: 24px; }
.full-title { font-size: clamp(18px, 1.9vw, 30px); font-weight: 700; line-height: 1.2; letter-spacing: -0.01em; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.full-artist { margin-top: 2px; font-size: clamp(14px, 1.3vw, 20px); color: rgba(255,255,255,0.74); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.seek { margin-top: 16px; }
.seek input { display: block; width: 100%; margin: 0; }
.seek input::-webkit-slider-runnable-track { background: linear-gradient(90deg, #fff calc(var(--at) * 100%), rgba(255,255,255,0.28) 0); }
.seek-times { display: flex; justify-content: space-between; margin-top: 6px; font-size: 13px; color: rgba(255,255,255,0.74); font-variant-numeric: tabular-nums; }
.full-controls { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
.full-controls .icon-btn { width: 44px; height: 44px; color: #fff; }
.full-controls .icon-btn.main { width: 58px; height: 58px; background: #fff; color: #101418; }
.full-controls .icon-btn.active { color: var(--accent); }
/* These stay left to right in every language, so their arrows do too. */
:host([dir=rtl]) .full-controls .flip { transform: none; }
.full-tools { position: absolute; top: 18px; inset-inline-end: 20px; z-index: 4; display: flex; gap: 4px; }
.full-tools .icon-btn { width: 40px; height: 40px; color: rgba(255,255,255,0.8); }
.full-tools .icon-btn.open { background: rgba(255,255,255,0.18); color: #fff; }
.full-lyrics .lyrics { padding-inline: 1.5vw 6vw; mask-image: linear-gradient(transparent, #000 14%, #000 74%, transparent); }
.full-lyrics .lyrics.synced, .full-lyrics .lyrics.plain { padding-top: 18vh; }
/* The mouse is still: only the song is left on screen. */
.quiet { transition: opacity 400ms; }
.idle { cursor: none; }
.idle .quiet:not(:has(:focus-visible)) { opacity: 0; }
/* The queue, search or the room beside the lyrics. The lyrics take their new width at once; only the panel moves. */
.full-panel { flex: none; width: clamp(340px, 29vw, 440px); min-height: 0; margin-block: 70px 20px; margin-inline-end: 20px; padding: 14px; display: flex; flex-direction: column; border-radius: 18px; background: rgba(12,13,17,0.72); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.07); --slide: 28px; animation: panel-side 320ms var(--ease); }
:host([dir=rtl]) .full-panel { --slide: -28px; }
@keyframes panel-side { from { opacity: 0; transform: translateX(var(--slide)); } }
.with-panel .lyrics { padding-inline-end: 24px; }
.full-panel h2 { margin: 2px 6px 12px; font-size: 19px; font-weight: 700; }
.full-panel-body { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 3px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.3) transparent; }
.full-panel-body > h3 { margin: 14px 6px 6px; font-size: 13px; font-weight: 600; color: var(--muted); }
.full-panel-body > h3:first-child { margin-top: 0; }
.full-panel-body > .hint { margin: 4px 6px 8px; }
.full-panel .panel-body { padding: 0; animation: none; }
.full-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 6px 12px; }
.full-panel .btn.primary { background: #fff; color: #101418; }
.full-panel .room-check { margin: 0 0 8px; border: 0; padding: 4px 6px; }
.full-panel .room-song { padding: 6px; margin: 0; background: none; border-radius: 10px; }
.full-panel .room-song:hover { background: rgba(255,255,255,0.08); }
.full-panel .room-song.now { background: color-mix(in srgb, var(--accent) 18%, transparent); }
.full-panel .room-song .faint, .list-head .faint { color: var(--muted); font-size: 13px; }
.full-panel .room-song .icon-btn { flex: none; color: #fff; }
/* Who added the song that's playing stays readable behind a long artist, as in the rows around it. */
.full-panel .room-song.now .song-text > .faint { white-space: normal; }
/* A row's buttons are named by plain tooltips: these would be cut off at the edge of the list. */
.full-panel-body [data-tip]::after { content: none; }
.song-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; text-align: start; border-radius: 8px; }
.song-main .song-text, .list-head .song-text { flex: 1; min-width: 0; }
.song-main .song-text > span, .list-head .song-text > span { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.art { flex: none; width: 42px; height: 42px; border-radius: 7px; overflow: hidden; background: var(--raise-2); }
.art img { display: block; width: 100%; height: 100%; object-fit: cover; }
.room-song .length { flex: none; font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.room-song.old .art { opacity: 0.6; }
.list-head { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.list-head .song-title { font-size: 15px; font-weight: 600; }
.list-head .icon-btn { flex: none; color: #fff; }
.which { display: flex; gap: 3px; margin-bottom: 12px; padding: 3px; border-radius: 11px; background: rgba(255,255,255,0.1); }
.which button { flex: 1; padding: 8px 6px; border-radius: 8px; font-size: 14px; font-weight: 600; color: rgba(255,255,255,0.78); }
.which button:hover { color: #fff; }
.which button[aria-pressed=true] { background: #fff; color: #101418; }
.search-box { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; padding: 0 12px; border-radius: 10px; background: rgba(255,255,255,0.12); cursor: text; }
.search-box:focus-within { outline: 2px solid var(--accent); }
.search-box input { flex: 1; min-width: 0; padding: 11px 0; border: 0; outline: none; background: none; color: #fff; font: inherit; font-size: 15px; }
.search-box input::placeholder { color: rgba(255,255,255,0.66); }
:host(.hc) .full-panel { background: #000; border: 2px solid rgba(255,255,255,0.8); }
:host(.hc) .which button[aria-pressed=false] { color: #fff; }
/* No room for three: the panel takes the lyrics' place. */
@media (max-width: 1080px) {
  .with-panel > .lyrics-area { display: none; }
  .full-panel { flex: 1; width: auto; min-width: 0; }
}
/* Narrow windows: the cover and controls become a row above the lyrics. */
@media (max-width: 860px) {
  .full-lyrics { flex-direction: column; }
  .full-side { flex: none; display: grid; grid-template-columns: 72px 1fr auto; align-items: center; column-gap: 16px; padding: 64px 32px 0; }
  .full-cover { width: 72px; border-radius: 10px; }
  .full-song, .seek, .full-controls { width: auto; margin-top: 0; margin-inline: 0; }
  .seek { grid-column: 1 / -1; order: 1; margin-top: 12px; }
  .full-lyrics .lyrics { padding-inline: 32px; }
  .full-lyrics .lyrics.synced, .full-lyrics .lyrics.plain { padding-top: 48px; }
  .full-panel { margin: 16px 24px 20px; }
}
@keyframes fade-in { from { opacity: 0; } }

/* ---------- Themes ---------- */
.theme-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.theme-card { position: relative; border-radius: 14px; background: var(--raise); border: 2px solid transparent; transition: border-color 150ms, transform 150ms var(--ease); }
.theme-card:hover { transform: translateY(-2px); }
.theme-card.selected { border-color: var(--accent); }
.theme-pick { display: block; width: 100%; text-align: start; padding: 8px; }
.theme-name { display: flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 500; padding: 8px 2px 2px; }
.theme-name .icon { color: var(--accent); }
.theme-tools { position: absolute; top: 12px; inset-inline-end: 12px; display: flex; gap: 2px; background: rgba(0,0,0,0.6); border-radius: 999px; opacity: 0; transition: opacity 150ms; }
.theme-card:hover .theme-tools, .theme-tools:focus-within { opacity: 1; }
.theme-card.new { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 120px; color: var(--muted); border: 2px dashed var(--line); background: none; }
.theme-card.new:hover { color: var(--text); border-color: rgba(255,255,255,0.25); }
.swatch { position: relative; height: 78px; border-radius: 10px; overflow: hidden; border: 1px solid rgba(255,255,255,0.06); }
.sw-side { position: absolute; left: 0; top: 0; bottom: 18px; width: 22%; opacity: 0.9; }
.sw-card { position: absolute; top: 10px; width: 28%; height: 34px; border-radius: 5px; }
.sw-card:nth-of-type(2) { left: 30%; }
.sw-card:nth-of-type(3) { left: 63%; }
.sw-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 18px; }
.sw-progress { position: absolute; left: 0; top: 0; height: 3px; width: 45%; }
.sw-badge { position: absolute; right: 6px; bottom: 22px; color: #fff; filter: drop-shadow(0 1px 2px rgba(0,0,0,0.6)); }
.swatch.dynamic { background-image: linear-gradient(135deg, rgba(255,78,69,0.35), rgba(124,77,255,0.35)) !important; }
.editor { display: flex; flex-direction: column; gap: 10px; }
.editor-head { display: flex; align-items: center; gap: 10px; }
.title-input { font-size: 16px; font-weight: 600; }
.live-badge { flex: none; font-size: 11px; font-weight: 600; color: var(--accent); background: color-mix(in srgb, var(--accent) 15%, transparent); padding: 4px 8px; border-radius: 999px; }
.color-row { display: flex; align-items: center; gap: 12px; padding: 8px 12px; background: var(--raise); border-radius: 12px; cursor: pointer; }
.color-row span { flex: 1; }
.color-row code { color: var(--faint); font-size: 12px; }
.color-row input[type=color] { width: 32px; height: 32px; border: 0; padding: 0; border-radius: 8px; background: none; cursor: pointer; }
.color-row input[type=color]::-webkit-color-swatch-wrapper { padding: 0; }
.color-row input[type=color]::-webkit-color-swatch { border: 2px solid rgba(255,255,255,0.2); border-radius: 8px; }
.editor .row { border-radius: 12px !important; }
.import { display: flex; flex-direction: column; gap: 8px; }

/* ---------- Shortcuts ---------- */
.shortcut { display: flex; align-items: center; gap: 8px; padding-block: 6px; padding-inline: 12px 6px; background: var(--raise); border-radius: 4px; }
.section-head + .shortcut { border-radius: 14px 14px 4px 4px; }
.shortcut:last-child { border-radius: 4px 4px 14px 14px; }
.shortcut-label { flex: 1; font-size: 13.5px; }
.problem { display: flex; align-items: center; gap: 4px; color: #ffb74d; font-size: 11.5px; margin-top: 2px; }
.keys-btn { padding: 6px 8px; border-radius: 10px; min-width: 96px; display: flex; justify-content: flex-end; transition: background-color 150ms; }
.keys-btn:hover { background: var(--raise-2); }
.global-toggle { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--faint); transition: background-color 150ms, color 150ms; }
.global-toggle:hover { background: var(--raise-2); }
.global-toggle.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
.global-toggle[data-tip]::after { left: auto; right: 0; transform: translate(0, -4px); }
:host([dir=rtl]) .global-toggle[data-tip]::after { left: 0; right: auto; }
.global-toggle[data-tip]:hover::after { transform: none; }

/* ---------- Settings ---------- */
.settings > .row { border-radius: 14px; }
.status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
.status .dot { width: 8px; height: 8px; border-radius: 50%; background: #ffb74d; }
.status.ok .dot { background: #4caf50; box-shadow: 0 0 0 3px rgba(76,175,80,0.2); }

/* ---------- Modals ---------- */
.modal-backdrop { position: absolute; inset: 0; pointer-events: auto; background: rgba(0,0,0,0.55); display: grid; place-items: center; padding: 24px; animation: fade-in 200ms; backdrop-filter: blur(6px); }
.modal { width: min(760px, 100%); max-height: calc(100vh - 48px); overflow-y: auto; background: var(--bg-solid); border: 1px solid var(--line); border-radius: 24px; padding: 26px 28px; box-shadow: 0 30px 80px rgba(0,0,0,0.6); animation: modal-in 320ms var(--ease); }
@keyframes modal-in { from { opacity: 0; transform: translateY(16px) scale(0.98); } }
.modal-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; }
.modal h2 { font-size: 22px; font-weight: 650; letter-spacing: -0.01em; }
.modal-foot { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 22px; flex-wrap: wrap; }
.hint { color: var(--muted); font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.modal.privacy { width: min(600px, 100%); }
.modal.song-prompt { width: min(360px, 100%); padding: 22px; }
.song-prompt h2 { font-size: 18px; margin-bottom: 14px; }
.song-prompt-choices { display: flex; flex-direction: column; gap: 8px; }
.song-prompt-choices .btn { justify-content: flex-start; padding: 10px 16px; font-size: 14px; }
.welcome-head { display: flex; gap: 16px; align-items: flex-start; margin-bottom: 22px; }
.welcome-head p { color: var(--muted); margin-top: 4px; }
.welcome-badge { width: 48px; height: 48px; border-radius: 14px; display: grid; place-items: center; flex: none; color: #0b0b0b; background: linear-gradient(135deg, var(--accent), #7c4dff); }
.feature-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; }
.feature { text-align: start; display: flex; flex-direction: column; gap: 6px; padding: 16px; border-radius: 16px; background: var(--raise); border: 1px solid transparent; transition: border-color 150ms, transform 150ms var(--ease), background-color 150ms; }
.feature:not(:disabled):hover { border-color: color-mix(in srgb, var(--accent) 50%, transparent); transform: translateY(-2px); background: var(--raise-2); }
.feature:disabled { cursor: default; }
.feature-icon { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
.feature-title { font-weight: 600; font-size: 15px; margin-top: 4px; }
.feature-text { color: var(--muted); font-size: 12.5px; flex: 1; }
.modal.whats-new { width: min(600px, 100%); }
.whats-new .welcome-head > div { flex: 1; }
/* The header and buttons stay put; the history between them scrolls, with each version's heading pinned on top. */
.modal.whats-new { display: flex; flex-direction: column; overflow: hidden; }
.wn-scroll { flex: 1; min-height: 0; overflow-y: auto; margin: 0 -10px; padding: 0 10px 4px; scrollbar-width: thin; }
.wn-scroll:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 12px; }
.wn-version h3 { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 8px; margin: 0; padding: 14px 0 8px; background: var(--bg-solid); font-size: 12px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
.wn-version:first-child h3 { padding-top: 0; }
.wn-pill { padding: 2px 8px; border-radius: 999px; font-size: 10.5px; letter-spacing: 0.04em; color: var(--muted); background: var(--raise-2); }
.wn-pill.new { color: #0b0b0b; background: var(--accent); }
.wn-version ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.wn-item { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 16px; background: var(--raise); animation: modal-in 360ms var(--ease) backwards; }
.wn-item:nth-child(2) { animation-delay: 60ms; }
.wn-item:nth-child(n+3) { animation-delay: 120ms; }
.wn-body { flex: 1; display: flex; flex-direction: column; gap: 3px; }
.wn-item .feature-title { margin-top: 0; }
.wn-divider { display: flex; align-items: center; gap: 12px; margin: 24px 0 4px; font-size: 12px; color: var(--faint); }
.wn-divider::before, .wn-divider::after { content: ""; flex: 1; height: 1px; background: var(--line); }
.modal-foot .link { color: var(--muted); text-decoration: underline; text-underline-offset: 2px; font-size: 12.5px; }
.modal-foot .link:hover { color: var(--text); }
.cheat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 22px; }
.cheat-grid h3 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--faint); margin-bottom: 8px; }
.cheat-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
.global-pill { display: inline-grid; place-items: center; margin-inline-start: 6px; width: 18px; height: 18px; border-radius: 50%; color: var(--accent); background: color-mix(in srgb, var(--accent) 15%, transparent); vertical-align: -3px; }

/* ---------- Ad banner & toasts ---------- */
.ad-banner {
  position: absolute; top: 74px; left: 50%; transform: translateX(-50%); pointer-events: auto;
  display: flex; align-items: center; gap: 12px; padding-block: 8px; padding-inline: 8px 10px; border-radius: 999px;
  background: var(--bg-solid); border: 1px solid var(--line); box-shadow: 0 10px 30px rgba(0,0,0,0.45);
  animation: drop-in 320ms var(--ease); font-size: 13.5px;
}
@keyframes drop-in { from { opacity: 0; transform: translate(-50%, -12px); } }
.ad-tag { background: #fbc02d; color: #111; font-weight: 700; font-size: 11px; padding: 3px 8px; border-radius: 999px; }
.ad-wait { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); }
.ad-banner.ready { border-color: color-mix(in srgb, var(--accent) 60%, transparent); }
.ad-skip { display: inline-flex; align-items: center; gap: 4px; background: var(--accent); color: #0b0b0b; font-weight: 600; padding: 6px 12px; border-radius: 999px; transition: transform 120ms; }
.ad-skip:hover { transform: scale(1.04); }
.room-bars {
  position: absolute; top: 74px; left: 50%; transform: translateX(-50%); width: max-content; max-width: min(640px, 92vw);
  display: flex; flex-direction: column; align-items: center; gap: 8px;
}
.room-bars.below { top: 128px; }
.room-away {
  pointer-events: auto; display: flex; align-items: center; gap: 8px; padding-block: 8px; padding-inline: 14px 16px; border-radius: 999px;
  background: var(--bg-solid); border: 1px solid var(--line); box-shadow: 0 10px 30px rgba(0,0,0,0.45);
  animation: drop-in 320ms var(--ease); font-size: 13.5px;
}
.room-away > .icon { color: var(--accent); flex: none; }
.room-away .link { color: var(--accent); font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
.room-wait {
  pointer-events: auto; display: flex; flex-direction: column; gap: 6px; padding-block: 8px; padding-inline: 14px 8px; border-radius: 22px; max-width: 100%;
  background: var(--bg-solid); border: 1px solid var(--line); box-shadow: 0 10px 30px rgba(0,0,0,0.45);
  animation: drop-in 320ms var(--ease); font-size: 13.5px;
}
.room-wait-line { display: flex; align-items: center; gap: 10px; min-height: 34px; }
.room-wait-line > .icon { color: var(--accent); flex: none; }
.room-wait-text { flex: 1; font-variant-numeric: tabular-nums; }
.room-wait-line .btn { padding: 6px 12px; white-space: nowrap; }
.spinner { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.2); border-top-color: var(--accent); animation: spin 0.9s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.toasts { position: absolute; left: 50%; bottom: 96px; transform: translateX(-50%); display: flex; flex-direction: column-reverse; align-items: center; gap: 8px; }
.toast { display: flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: 999px; background: rgba(36,36,42,0.96); border: 1px solid var(--line); box-shadow: 0 8px 24px rgba(0,0,0,0.4); font-size: 13.5px; animation: toast-in 260ms var(--ease); }
.toast .icon { color: var(--accent); }
.toast.has-action { pointer-events: auto; padding-inline-end: 8px; }
.toast-action { margin-inline-start: 4px; padding: 5px 12px; border-radius: 999px; background: var(--accent); color: #0b0b0b; font-weight: 600; font-size: 13px; }
.toast-action:hover { filter: brightness(1.08); }
@keyframes toast-in { from { opacity: 0; transform: translateY(10px) scale(0.96); } }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }
}
`
