export const SHADOW_STYLES = `
:host,
:host([data-theme="emerald"]) {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  pointer-events: none;
  --ag-font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, system-ui, sans-serif;
  --ag-font-mono: 'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --ag-panel: rgba(8, 12, 11, 0.94);
  --ag-surface: rgba(9, 14, 13, 0.98);
  --ag-input: #0a0f0d;
  --ag-subtle: rgba(255, 255, 255, 0.06);
  --ag-subtle-hover: rgba(255, 255, 255, 0.13);
  --ag-border: rgba(255, 255, 255, 0.11);
  --ag-border-accent: rgba(0, 255, 163, 0.34);
  --ag-accent: #00ffa3;
  --ag-accent-rgb: 0, 255, 163;
  --ag-accent-fg: #030705;
  --ag-secondary: #00b8ff;
  --ag-secondary-rgb: 0, 184, 255;
  --ag-text: #f3f4f6;
  --ag-text-secondary: #cbd5e1;
  --ag-muted: #8b95a5;
  --ag-danger: #ef4444;
  --ag-danger-soft: rgba(239, 68, 68, 0.18);
  --ag-danger-text: #fca5a5;
  --ag-warn: #f59e0b;
  --ag-warn-soft: rgba(245, 158, 11, 0.18);
  --ag-warn-text: #fcd34d;
  --ag-ok-soft: rgba(0, 255, 163, 0.14);
  --ag-ok-text: #6ee7b7;
  --ag-info-soft: rgba(0, 184, 255, 0.16);
  --ag-info-text: #7dd3fc;
  --ag-ai-soft: rgba(168, 85, 247, 0.2);
  --ag-ai-border: rgba(168, 85, 247, 0.4);
  --ag-ai-text: #e9d5ff;
  --ag-shadow: 0 14px 36px rgba(0, 0, 0, 0.72), 0 0 22px rgba(0, 255, 163, 0.1);
  font-family: var(--ag-font-sans);
  color: var(--ag-text);
}

:host([data-theme="oled"]) {
  --ag-panel: rgba(2, 2, 3, 0.97);
  --ag-surface: #040406;
  --ag-input: #09090b;
  --ag-subtle: rgba(255, 255, 255, 0.08);
  --ag-subtle-hover: rgba(255, 255, 255, 0.16);
  --ag-border: rgba(255, 255, 255, 0.14);
  --ag-border-accent: rgba(0, 255, 163, 0.42);
  --ag-accent: #00ffa3;
  --ag-accent-rgb: 0, 255, 163;
  --ag-accent-fg: #000000;
  --ag-secondary: #00b8ff;
  --ag-secondary-rgb: 0, 184, 255;
  --ag-text: #ffffff;
  --ag-text-secondary: #d4d4d8;
  --ag-muted: #737373;
  --ag-shadow: 0 18px 42px rgba(0, 0, 0, 0.92);
}

:host([data-theme="light"]) {
  --ag-panel: rgba(255, 255, 255, 0.96);
  --ag-surface: #ffffff;
  --ag-input: #f1f5f9;
  --ag-subtle: #f1f5f9;
  --ag-subtle-hover: #e2e8f0;
  --ag-border: #cbd5e1;
  --ag-border-accent: rgba(4, 120, 87, 0.36);
  --ag-accent: #047857;
  --ag-accent-rgb: 4, 120, 87;
  --ag-accent-fg: #ffffff;
  --ag-secondary: #0369a1;
  --ag-secondary-rgb: 3, 105, 161;
  --ag-text: #09090b;
  --ag-text-secondary: #334155;
  --ag-muted: #64748b;
  --ag-danger: #dc2626;
  --ag-danger-soft: rgba(220, 38, 38, 0.1);
  --ag-danger-text: #b91c1c;
  --ag-warn: #d97706;
  --ag-warn-soft: rgba(217, 119, 6, 0.12);
  --ag-warn-text: #92400e;
  --ag-ok-soft: rgba(4, 120, 87, 0.11);
  --ag-ok-text: #065f46;
  --ag-info-soft: rgba(3, 105, 161, 0.11);
  --ag-info-text: #075985;
  --ag-ai-soft: rgba(124, 58, 237, 0.11);
  --ag-ai-border: rgba(124, 58, 237, 0.34);
  --ag-ai-text: #6d28d9;
  --ag-shadow: 0 14px 34px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(15, 23, 42, 0.05);
}

:host([data-theme="navy"]) {
  --ag-panel: rgba(8, 16, 32, 0.95);
  --ag-surface: #0a1428;
  --ag-input: #070e1d;
  --ag-subtle: rgba(255, 255, 255, 0.07);
  --ag-subtle-hover: rgba(255, 255, 255, 0.14);
  --ag-border: #1e3566;
  --ag-border-accent: rgba(255, 87, 34, 0.45);
  --ag-accent: #ff5722;
  --ag-accent-rgb: 255, 87, 34;
  --ag-accent-fg: #ffffff;
  --ag-secondary: #38bdf8;
  --ag-secondary-rgb: 56, 189, 248;
  --ag-text: #e2e8f0;
  --ag-text-secondary: #cbd5e1;
  --ag-muted: #8499ba;
  --ag-ok-soft: rgba(16, 185, 129, 0.16);
  --ag-ok-text: #6ee7b7;
  --ag-shadow: 0 16px 40px rgba(2, 6, 23, 0.78), 0 0 22px rgba(255, 87, 34, 0.12);
}

:host([data-theme="cyber"]) {
  --ag-panel: rgba(13, 9, 25, 0.95);
  --ag-surface: #110b22;
  --ag-input: #0b0717;
  --ag-subtle: rgba(168, 85, 247, 0.11);
  --ag-subtle-hover: rgba(168, 85, 247, 0.2);
  --ag-border: rgba(168, 85, 247, 0.28);
  --ag-border-accent: rgba(168, 85, 247, 0.55);
  --ag-accent: #a855f7;
  --ag-accent-rgb: 168, 85, 247;
  --ag-accent-fg: #ffffff;
  --ag-secondary: #22d3ee;
  --ag-secondary-rgb: 34, 211, 238;
  --ag-text: #f5f3ff;
  --ag-text-secondary: #d4cae8;
  --ag-muted: #9387b3;
  --ag-ok-soft: rgba(52, 211, 153, 0.16);
  --ag-ok-text: #6ee7b7;
  --ag-info-soft: rgba(34, 211, 238, 0.16);
  --ag-info-text: #67e8f9;
  --ag-shadow: 0 16px 40px rgba(0, 0, 0, 0.8), 0 0 24px rgba(168, 85, 247, 0.16);
}

:host([data-theme="amber"]) {
  --ag-panel: rgba(16, 12, 6, 0.95);
  --ag-surface: #151007;
  --ag-input: #0e0a04;
  --ag-subtle: rgba(245, 158, 11, 0.1);
  --ag-subtle-hover: rgba(245, 158, 11, 0.18);
  --ag-border: rgba(245, 158, 11, 0.26);
  --ag-border-accent: rgba(245, 158, 11, 0.52);
  --ag-accent: #f59e0b;
  --ag-accent-rgb: 245, 158, 11;
  --ag-accent-fg: #120b02;
  --ag-secondary: #38bdf8;
  --ag-secondary-rgb: 56, 189, 248;
  --ag-text: #fef3c7;
  --ag-text-secondary: #e2cfa4;
  --ag-muted: #9c8a65;
  --ag-ok-soft: rgba(16, 185, 129, 0.16);
  --ag-ok-text: #6ee7b7;
  --ag-shadow: 0 16px 40px rgba(0, 0, 0, 0.8), 0 0 22px rgba(245, 158, 11, 0.12);
}

* { box-sizing: border-box; }
.ag-underline {
  position: fixed;
  pointer-events: auto;
  cursor: pointer;
  border-radius: 1px;
  transition: background-color 0.12s ease;
}
.ag-underline:hover {
  background: rgba(var(--ag-accent-rgb), 0.16);
}
.ag-underline.spelling {
  border-bottom: 3px solid var(--ag-danger);
  border-radius: 2px;
}
.ag-underline.spelling:hover {
  background: var(--ag-danger-soft);
}
.ag-underline.spelling.suggestion {
  border-bottom: 2px dashed var(--ag-warn);
}
.ag-underline.spelling.suggestion:hover {
  background: rgba(var(--ag-accent-rgb), 0.14);
}
.ag-underline.grammar,
.ag-underline.punctuation {
  border-bottom: 2px solid var(--ag-warn);
}
.ag-underline.style,
.ag-underline.clarity {
  border-bottom: 2px dashed var(--ag-secondary);
}
.ag-underline.reading-companion {
  border-bottom: 2px dotted rgba(var(--ag-secondary-rgb), 0.78);
}
.ag-underline.reading-companion:hover {
  background: rgba(var(--ag-secondary-rgb), 0.14);
}

.ag-bar-shell {
  position: fixed;
  display: none;
  pointer-events: none;
}

.ag-bar {
  position: relative;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 999px;
  background: var(--ag-panel);
  border: 1px solid var(--ag-border-accent);
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  font-size: 11.5px;
  line-height: 1;
  user-select: none;
  color: var(--ag-text);
  opacity: var(--ag-bar-idle-opacity, 1);
  zoom: var(--ag-bar-scale, 1);
  transition: opacity 0.16s ease, background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, padding 0.16s ease;
}
.ag-bar:hover,
.ag-bar:focus-within,
.ag-bar[data-menu-open="true"] {
  opacity: 1;
}

.ag-bar[data-density="compact"] {
  padding: 3px 6px;
  gap: 4px;
  font-size: 10.5px;
}
.ag-bar[data-density="compact"] .ag-counts {
  font-size: 10px;
}
.ag-bar[data-density="compact"] .ag-btn {
  padding: 3px 7px;
  font-size: 10px;
}
.ag-bar[data-density="compact"] {
  padding: 3px 5px;
  gap: 4px;
  font-size: 10px;
}

.ag-bar[data-transparent-bg="true"] {
  background: transparent;
  border-color: rgba(var(--ag-accent-rgb), 0.22);
  box-shadow: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.ag-bar[data-transparent-bg="true"]:hover,
.ag-bar[data-transparent-bg="true"]:focus-within,
.ag-bar[data-transparent-bg="true"][data-menu-open="true"] {
  background: var(--ag-panel);
  border-color: var(--ag-border-accent);
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

/* Ultra-Compact Smart-Shrink Capsule (badge default & compact mode) */
.ag-crowded-dot,
.ag-capsule-only {
  display: none;
}

.ag-bar[data-density="badge"],
.ag-bar[data-density="compact"] {
  padding: 2px 4px;
  gap: 3px;
  border-radius: 999px;
}

/* Hide full-bar standard controls in badge & compact modes so capsule stays ultra-compact */
.ag-bar[data-density="badge"] .ag-std-ctrl,
.ag-bar[data-density="compact"] .ag-std-ctrl {
  display: none;
}

/* Always show drag handle, AIM icon, and count/check pill in unobstructed capsule */
.ag-bar[data-density="badge"] .ag-drag-handle,
.ag-bar[data-density="compact"] .ag-drag-handle,
.ag-bar[data-density="badge"] .ag-capsule-only,
.ag-bar[data-density="compact"] .ag-capsule-only {
  display: inline-flex;
}

/* Power (⏻) & Hide (👁) stay tucked until hover so unobstructed capsule is tiny (~78px).
   Zero-shift hover ordering (#98): hover-revealed controls ALWAYS expand strictly on the
   free edge away from the pinned anchor so resting buttons (⋮⋮, ✨, 🔴 N) never shift px! */
.ag-bar[data-density="badge"] .ag-hover-ctrl,
.ag-bar[data-density="compact"] .ag-hover-ctrl {
  display: none;
}
.ag-bar[data-density="badge"]:hover .ag-hover-ctrl,
.ag-bar[data-density="badge"]:focus-within .ag-hover-ctrl,
.ag-bar[data-density="badge"][data-menu-open="true"] .ag-hover-ctrl,
.ag-bar[data-density="compact"]:hover .ag-hover-ctrl,
.ag-bar[data-density="compact"]:focus-within .ag-hover-ctrl,
.ag-bar[data-density="compact"][data-menu-open="true"] .ag-hover-ctrl {
  display: inline-flex;
}

/* Right-anchored capsule: expand ⏻ + 👁 to the LEFT of ⋮⋮ | ✨ | 🔴 N (0px shift on resting buttons) */
.ag-bar[data-density="badge"][data-anchor-side="right"] .ag-hover-ctrl,
.ag-bar[data-density="compact"][data-anchor-side="right"] .ag-hover-ctrl {
  order: 1;
}
.ag-bar[data-density="badge"][data-anchor-side="right"] .ag-drag-handle,
.ag-bar[data-density="compact"][data-anchor-side="right"] .ag-drag-handle {
  order: 2;
}
.ag-bar[data-density="badge"][data-anchor-side="right"] .ag-capsule-only,
.ag-bar[data-density="compact"][data-anchor-side="right"] .ag-capsule-only {
  order: 3;
}

/* Left-anchored capsule: expand ⏻ + 👁 to the RIGHT of ⋮⋮ | ✨ | 🔴 N (0px shift on resting buttons) */
.ag-bar[data-density="badge"][data-anchor-side="left"] .ag-drag-handle,
.ag-bar[data-density="compact"][data-anchor-side="left"] .ag-drag-handle {
  order: 1;
}
.ag-bar[data-density="badge"][data-anchor-side="left"] .ag-capsule-only,
.ag-bar[data-density="compact"][data-anchor-side="left"] .ag-capsule-only {
  order: 2;
}
.ag-bar[data-density="badge"][data-anchor-side="left"] .ag-hover-ctrl,
.ag-bar[data-density="compact"][data-anchor-side="left"] .ag-hover-ctrl {
  order: 3;
}

/* Smart-Shrink: when text crowds the bottom-right corner (or while typing), collapse to a tiny 13px dot */
.ag-crowded-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--ag-accent);
  border: 1.5px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 0 10px rgba(var(--ag-accent-rgb), 0.7);
  cursor: pointer;
  flex-shrink: 0;
}
.ag-crowded-dot.has-errors {
  background: var(--ag-danger);
  box-shadow: 0 0 10px rgba(239, 68, 68, 0.85);
}
.ag-crowded-dot.has-warnings {
  background: var(--ag-warn);
  box-shadow: 0 0 10px rgba(245, 158, 11, 0.8);
}

.ag-bar[data-density="badge"][data-text-crowded="true"],
.ag-bar[data-density="compact"][data-text-crowded="true"] {
  padding: 2px;
  gap: 0;
  background: transparent;
  border-color: transparent;
  box-shadow: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.ag-bar[data-density="badge"][data-text-crowded="true"] > *:not(.ag-crowded-dot),
.ag-bar[data-density="compact"][data-text-crowded="true"] > *:not(.ag-crowded-dot) {
  display: none;
}
.ag-bar[data-density="badge"][data-text-crowded="true"] .ag-crowded-dot,
.ag-bar[data-density="compact"][data-text-crowded="true"] .ag-crowded-dot {
  display: inline-flex;
}

/* Hovering the tiny crowded dot smoothly expands left into the compact capsule (including drag handle!) */
.ag-bar[data-density="badge"][data-text-crowded="true"]:hover,
.ag-bar[data-density="badge"][data-text-crowded="true"]:focus-within,
.ag-bar[data-density="badge"][data-text-crowded="true"][data-menu-open="true"],
.ag-bar[data-density="compact"][data-text-crowded="true"]:hover,
.ag-bar[data-density="compact"][data-text-crowded="true"]:focus-within,
.ag-bar[data-density="compact"][data-text-crowded="true"][data-menu-open="true"] {
  padding: 2px 4px;
  gap: 3px;
  background: var(--ag-panel);
  border-color: var(--ag-border-accent);
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.ag-bar[data-density="badge"][data-text-crowded="true"]:hover .ag-crowded-dot,
.ag-bar[data-density="badge"][data-text-crowded="true"]:focus-within .ag-crowded-dot,
.ag-bar[data-density="badge"][data-text-crowded="true"][data-menu-open="true"] .ag-crowded-dot,
.ag-bar[data-density="compact"][data-text-crowded="true"]:hover .ag-crowded-dot,
.ag-bar[data-density="compact"][data-text-crowded="true"]:focus-within .ag-crowded-dot,
.ag-bar[data-density="compact"][data-text-crowded="true"][data-menu-open="true"] .ag-crowded-dot {
  display: none;
}
.ag-bar[data-density="badge"][data-text-crowded="true"]:hover .ag-drag-handle,
.ag-bar[data-density="badge"][data-text-crowded="true"]:hover .ag-capsule-only,
.ag-bar[data-density="badge"][data-text-crowded="true"]:hover .ag-hover-ctrl,
.ag-bar[data-density="badge"][data-text-crowded="true"]:focus-within .ag-drag-handle,
.ag-bar[data-density="badge"][data-text-crowded="true"]:focus-within .ag-capsule-only,
.ag-bar[data-density="badge"][data-text-crowded="true"]:focus-within .ag-hover-ctrl,
.ag-bar[data-density="badge"][data-text-crowded="true"][data-menu-open="true"] .ag-drag-handle,
.ag-bar[data-density="badge"][data-text-crowded="true"][data-menu-open="true"] .ag-capsule-only,
.ag-bar[data-density="badge"][data-text-crowded="true"][data-menu-open="true"] .ag-hover-ctrl,
.ag-bar[data-density="compact"][data-text-crowded="true"]:hover .ag-drag-handle,
.ag-bar[data-density="compact"][data-text-crowded="true"]:hover .ag-capsule-only,
.ag-bar[data-density="compact"][data-text-crowded="true"]:hover .ag-hover-ctrl,
.ag-bar[data-density="compact"][data-text-crowded="true"]:focus-within .ag-drag-handle,
.ag-bar[data-density="compact"][data-text-crowded="true"]:focus-within .ag-capsule-only,
.ag-bar[data-density="compact"][data-text-crowded="true"]:focus-within .ag-hover-ctrl,
.ag-bar[data-density="compact"][data-text-crowded="true"][data-menu-open="true"] .ag-drag-handle,
.ag-bar[data-density="compact"][data-text-crowded="true"][data-menu-open="true"] .ag-capsule-only,
.ag-bar[data-density="compact"][data-text-crowded="true"][data-menu-open="true"] .ag-hover-ctrl {
  display: inline-flex;
}

.ag-icon-btn {
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 999px;
  justify-content: center;
  border: 1px solid transparent;
  background: transparent;
  color: var(--ag-text-secondary);
  cursor: pointer;
  align-items: center;
  transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}
.ag-icon-btn:hover {
  background: var(--ag-subtle-hover);
  color: var(--ag-text);
  border-color: var(--ag-border);
}
.ag-icon-btn.aim-spark {
  background: rgba(var(--ag-accent-rgb), 0.16);
  border-color: rgba(var(--ag-accent-rgb), 0.36);
  color: var(--ag-accent);
}
.ag-icon-btn.aim-spark:hover {
  background: var(--ag-accent);
  color: var(--ag-accent-fg);
}

.ag-count-pill {
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 999px;
  justify-content: center;
  align-items: center;
  font-family: var(--ag-font-mono);
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}
.ag-count-pill.clean {
  background: rgba(var(--ag-accent-rgb), 0.14);
  border: 1px solid var(--ag-border-accent);
  color: var(--ag-accent);
  padding: 0;
  width: 20px;
}
.ag-count-pill.has-warnings {
  background: var(--ag-warn);
  border-color: var(--ag-warn);
  color: #09090b;
}

.ag-power-menu {
  position: fixed;
  pointer-events: auto;
  width: 238px;
  background: var(--ag-surface);
  color: var(--ag-text);
  border: 1px solid var(--ag-border-accent);
  border-radius: 12px;
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  padding: 10px;
  display: none;
  flex-direction: column;
  gap: 6px;
}
.ag-power-title {
  font-family: var(--ag-font-mono);
  font-size: 11px;
  font-weight: 700;
  color: var(--ag-text);
  margin-bottom: 2px;
}
.ag-power-btn-primary {
  width: 100%;
  justify-content: center;
  padding: 6px 10px;
  border-radius: 8px;
}

.ag-bar[data-density="stealth"] {
  padding: 4px 7px;
  gap: 4px;
  font-size: 10.5px;
  background: transparent;
  border-color: transparent;
  box-shadow: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.ag-bar[data-density="stealth"] .ag-counts {
  font-size: 10px;
}
.ag-bar[data-density="stealth"] .ag-btn {
  padding: 3px 6px;
  font-size: 10px;
}
.ag-bar[data-density="stealth"] .ag-clarity-tag,
.ag-bar[data-density="stealth"] .ag-engine-tag,
.ag-bar[data-density="stealth"] .ag-secondary-ctrl,
.ag-bar[data-density="stealth"] .ag-hover-ctrl {
  display: none;
}
.ag-bar[data-density="stealth"]:hover,
.ag-bar[data-density="stealth"]:focus-within,
.ag-bar[data-density="stealth"][data-menu-open="true"] {
  padding: 4px 7px;
  background: var(--ag-panel);
  border-color: var(--ag-border-accent);
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.ag-bar[data-density="stealth"]:hover .ag-secondary-ctrl,
.ag-bar[data-density="stealth"]:hover .ag-hover-ctrl,
.ag-bar[data-density="stealth"]:focus-within .ag-secondary-ctrl,
.ag-bar[data-density="stealth"]:focus-within .ag-hover-ctrl,
.ag-bar[data-density="stealth"][data-menu-open="true"] .ag-secondary-ctrl,
.ag-bar[data-density="stealth"][data-menu-open="true"] .ag-hover-ctrl {
  display: inline-flex;
}
/* Zero-shift hover ordering in Stealth mode (#98) */
.ag-bar[data-density="stealth"][data-anchor-side="right"] .ag-secondary-ctrl,
.ag-bar[data-density="stealth"][data-anchor-side="right"] .ag-hover-ctrl {
  order: 1;
}
.ag-bar[data-density="stealth"][data-anchor-side="right"] .ag-drag-handle,
.ag-bar[data-density="stealth"][data-anchor-side="right"] .ag-primary-ctrl {
  order: 2;
}
.ag-bar[data-density="stealth"][data-anchor-side="left"] .ag-drag-handle,
.ag-bar[data-density="stealth"][data-anchor-side="left"] .ag-primary-ctrl {
  order: 1;
}
.ag-bar[data-density="stealth"][data-anchor-side="left"] .ag-secondary-ctrl,
.ag-bar[data-density="stealth"][data-anchor-side="left"] .ag-hover-ctrl {
  order: 2;
}

/* Quiet Mode dot-collapse applies strictly to Standard/Stealth modes (#98) so it NEVER
   overrides Compact Capsule ('badge'/'compact') or leaks duplicate controls on hover. */
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]) {
  padding: 4px 8px;
  gap: 5px;
}
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]) .ag-btn,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]) .ag-hover-ctrl,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]) .ag-drag-handle,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]) .ag-clarity-tag,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]) .ag-engine-tag {
  display: none;
}
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]):hover,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]):focus-within,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-menu-open="true"] {
  padding: 4px 8px;
  background: var(--ag-panel);
  border-color: var(--ag-border-accent);
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]):hover .ag-btn,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]):hover .ag-hover-ctrl,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]):hover .ag-drag-handle,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]):focus-within .ag-btn,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]):focus-within .ag-hover-ctrl,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"]):focus-within .ag-drag-handle,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-menu-open="true"] .ag-btn,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-menu-open="true"] .ag-hover-ctrl {
  display: inline-flex;
}
/* Zero-shift hover ordering for Quiet-Dot Standard/Stealth (#98): keep dot + count pinned */
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="right"] .ag-btn,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="right"] .ag-hover-ctrl,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="right"] .ag-drag-handle {
  order: 1;
}
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="right"] .ag-dot,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="right"] .ag-counts {
  order: 2;
}
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="left"] .ag-dot,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="left"] .ag-counts {
  order: 1;
}
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="left"] .ag-btn,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="left"] .ag-hover-ctrl,
.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])[data-anchor-side="left"] .ag-drag-handle {
  order: 2;
}

.ag-drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 18px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--ag-muted);
  cursor: grab;
  border-radius: 4px;
  flex-shrink: 0;
  transition: color 0.12s ease, background 0.12s ease;
}
.ag-drag-handle:hover {
  color: var(--ag-accent);
  background: var(--ag-subtle);
}
.ag-drag-handle:active {
  cursor: grabbing;
}

.ag-snap-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483646;
}
.ag-snap-dot {
  position: fixed;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(8, 12, 11, 0.88);
  border: 1.5px dashed rgba(var(--ag-secondary-rgb), 0.7);
  color: var(--ag-info-text);
  font-family: var(--ag-font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.03em;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  transition: transform 0.1s ease, border-color 0.1s ease, background 0.1s ease, color 0.1s ease;
}
.ag-snap-dot::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ag-secondary);
  box-shadow: 0 0 8px var(--ag-secondary);
}
.ag-snap-dot.active {
  border-style: solid;
  border-color: var(--ag-accent);
  background: rgba(var(--ag-accent-rgb), 0.18);
  color: var(--ag-accent);
  transform: scale(1.06);
  box-shadow: 0 0 18px rgba(var(--ag-accent-rgb), 0.42);
}
.ag-snap-dot.active::before {
  background: var(--ag-accent);
  box-shadow: 0 0 10px var(--ag-accent);
}

.ag-eye-btn {
  padding: 5px 6px;
}
.ag-bar[data-density="badge"] .ag-eye-btn,
.ag-bar[data-density="compact"] .ag-eye-btn {
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 999px;
  justify-content: center;
  align-items: center;
}

.ag-restore-pip {
  position: fixed;
  right: 14px;
  bottom: 14px;
  pointer-events: auto;
  display: none;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  border-radius: 999px;
  background: var(--ag-panel);
  border: 1px solid var(--ag-border);
  color: var(--ag-text-secondary);
  opacity: 0.45;
  cursor: pointer;
  font-family: var(--ag-font-mono);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transition: opacity 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.12s ease;
}
.ag-restore-pip:hover,
.ag-restore-pip:focus-visible {
  opacity: 1;
  border-color: var(--ag-border-accent);
  color: var(--ag-accent);
  transform: scale(1.04);
}
.ag-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ag-accent);
  box-shadow: 0 0 9px var(--ag-accent);
  flex-shrink: 0;
}
.ag-dot.has-errors {
  background: var(--ag-danger);
  box-shadow: 0 0 9px var(--ag-danger);
}
.ag-dot.has-warnings {
  background: var(--ag-warn);
  box-shadow: 0 0 9px var(--ag-warn);
}

.ag-counts {
  color: var(--ag-text-secondary);
  font-family: var(--ag-font-mono);
  font-size: 11px;
  font-weight: 600;
  padding: 0 2px;
  white-space: nowrap;
}
.ag-btn {
  border: 1px solid var(--ag-border);
  border-radius: 999px;
  padding: 5px 9px;
  font-family: var(--ag-font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  color: var(--ag-text);
  background: var(--ag-subtle);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: background 0.13s ease, border-color 0.13s ease, box-shadow 0.13s ease, transform 0.08s ease;
  white-space: nowrap;
}
.ag-btn:hover:not(:disabled) {
  background: var(--ag-subtle-hover);
  border-color: var(--ag-border-accent);
}
.ag-btn:active:not(:disabled) { transform: scale(0.97); }
.ag-btn.primary {
  background: var(--ag-accent);
  border-color: var(--ag-accent);
  color: var(--ag-accent-fg);
  box-shadow: 0 0 12px rgba(var(--ag-accent-rgb), 0.3);
}
.ag-btn.primary:hover:not(:disabled) {
  filter: brightness(1.07);
  box-shadow: 0 0 18px rgba(var(--ag-accent-rgb), 0.48);
}
.ag-btn.spelling {
  background: var(--ag-danger);
  border-color: var(--ag-danger);
  color: #ffffff;
}
.ag-btn.spelling:hover:not(:disabled) { filter: brightness(1.08); }
.ag-btn.mode-tutor {
  background: var(--ag-info-soft);
  border-color: rgba(var(--ag-secondary-rgb), 0.45);
  color: var(--ag-info-text);
}
.ag-btn.ai {
  background: var(--ag-ai-soft);
  border-color: var(--ag-ai-border);
  color: var(--ag-ai-text);
}
.ag-btn.ai:hover:not(:disabled) {
  filter: brightness(1.12);
}
.ag-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ag-popover {
  position: fixed;
  pointer-events: auto;
  width: 348px;
  max-width: calc(100vw - 24px);
  background: var(--ag-surface);
  color: var(--ag-text);
  border: 1px solid var(--ag-border-accent);
  border-radius: 13px;
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  padding: 13px;
  font-size: 13px;
  line-height: 1.45;
}
.ag-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.ag-badge {
  font-family: var(--ag-font-mono);
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 3px 8px;
  border-radius: 999px;
}
.ag-badge.spelling { background: var(--ag-danger-soft); color: var(--ag-danger-text); }
.ag-badge.grammar, .ag-badge.punctuation { background: var(--ag-warn-soft); color: var(--ag-warn-text); }
.ag-badge.style, .ag-badge.clarity { background: var(--ag-info-soft); color: var(--ag-info-text); }

.ag-close {
  background: transparent;
  border: none;
  color: var(--ag-muted);
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  padding: 2px 5px;
  border-radius: 6px;
}
.ag-close:hover { color: var(--ag-text); background: var(--ag-subtle); }

.ag-problem {
  font-family: var(--ag-font-mono);
  font-size: 12px;
  color: var(--ag-danger-text);
  text-decoration: line-through;
  margin-bottom: 4px;
}
.ag-msg {
  color: var(--ag-text-secondary);
  margin: 0 0 10px 0;
  font-size: 12.5px;
}
.ag-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}
.ag-chip {
  border: 1px solid var(--ag-border-accent);
  background: rgba(var(--ag-accent-rgb), 0.13);
  color: var(--ag-accent);
  border-radius: 8px;
  padding: 5px 10px;
  font-family: var(--ag-font-mono);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.12s ease;
}
.ag-chip:hover {
  background: var(--ag-accent);
  color: var(--ag-accent-fg);
  box-shadow: 0 0 14px rgba(var(--ag-accent-rgb), 0.3);
}
.ag-active-learn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 9px;
}
.ag-learn-btn {
  border: 1px solid var(--ag-border);
  background: var(--ag-subtle);
  color: var(--ag-text-secondary);
  border-radius: 7px;
  padding: 4px 8px;
  font-family: var(--ag-font-mono);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.12s ease;
}
.ag-learn-btn:hover {
  border-color: var(--ag-border-accent);
  color: var(--ag-text);
  background: var(--ag-subtle-hover);
}
.ag-learn-btn.report {
  border-color: rgba(245, 158, 11, 0.35);
  color: var(--ag-warn-text);
}
.ag-learn-btn.report:hover {
  border-color: var(--ag-warn);
  background: var(--ag-warn-soft);
}
.ag-custom-fix-box {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 10px;
}
.ag-custom-fix-input {
  flex: 1;
  min-width: 0;
  background: var(--ag-input);
  color: var(--ag-text);
  border: 1px solid var(--ag-border-accent);
  border-radius: 7px;
  padding: 5px 8px;
  font-family: var(--ag-font-mono);
  font-size: 12px;
  outline: none;
}
.ag-custom-fix-input:focus {
  box-shadow: 0 0 0 2px rgba(var(--ag-accent-rgb), 0.22);
}
.ag-report-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 9px;
  background: var(--ag-input);
  border: 1px solid rgba(245, 158, 11, 0.35);
  margin-bottom: 10px;
}
.ag-report-textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: 46px;
  resize: vertical;
  background: rgba(255, 255, 255, 0.03);
  color: var(--ag-text);
  border: 1px solid var(--ag-border);
  border-radius: 7px;
  padding: 6px 8px;
  font-family: var(--ag-font-sans);
  font-size: 12px;
  line-height: 1.4;
  outline: none;
}
.ag-report-textarea:focus {
  border-color: var(--ag-warn);
  box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.2);
}
.ag-report-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.ag-report-hint {
  font-family: var(--ag-font-mono);
  font-size: 10px;
  color: var(--ag-muted);
}

.ag-lesson {
  background: var(--ag-input);
  border: 1px solid rgba(var(--ag-secondary-rgb), 0.3);
  border-radius: 9px;
  padding: 9px 11px;
  margin-bottom: 10px;
  font-size: 12px;
}
.ag-lesson-title {
  font-family: var(--ag-font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ag-info-text);
  margin-bottom: 5px;
}
.ag-lesson p { margin: 4px 0; color: var(--ag-text-secondary); }
.ag-lesson strong { color: var(--ag-text); }
.ag-example {
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--ag-subtle);
  border: 1px solid var(--ag-border);
  font-family: var(--ag-font-mono);
  font-size: 11px;
}
.ag-ex-bad { color: var(--ag-danger-text); display: block; }
.ag-ex-good { color: var(--ag-ok-text); display: block; }

.ag-pop-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  border-top: 1px solid var(--ag-border);
  padding-top: 8px;
}
.ag-link {
  background: transparent;
  border: none;
  color: var(--ag-muted);
  font-family: var(--ag-font-mono);
  font-size: 11px;
  cursor: pointer;
  padding: 3px 6px;
  border-radius: 6px;
}
.ag-link:hover { color: var(--ag-text); background: var(--ag-subtle); }
.ag-link.tutor { color: var(--ag-info-text); font-weight: 700; }

.ag-ai-menu {
  position: fixed;
  pointer-events: auto;
  width: 274px;
  background: var(--ag-surface);
  border: 1px solid var(--ag-border-accent);
  border-radius: 12px;
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ag-ai-item {
  border: 1px solid transparent;
  background: transparent;
  color: var(--ag-text);
  text-align: left;
  padding: 7px 9px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  transition: background 0.12s ease, border-color 0.12s ease;
}
.ag-ai-item:hover:not(:disabled) {
  background: rgba(var(--ag-accent-rgb), 0.12);
  border-color: rgba(var(--ag-accent-rgb), 0.3);
}
.ag-ai-item:disabled { opacity: 0.45; cursor: not-allowed; }
.ag-ai-item small { display: block; color: var(--ag-muted); font-size: 10.5px; font-weight: 400; margin-top: 1px; }

.ag-toast {
  position: fixed;
  right: 18px;
  bottom: 18px;
  pointer-events: auto;
  background: var(--ag-surface);
  color: var(--ag-text);
  border: 1px solid var(--ag-border-accent);
  border-radius: 12px;
  padding: 10px 13px;
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  max-width: 390px;
  font-size: 12.5px;
}
.ag-toast-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ag-receipt {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--ag-border);
  max-height: 180px;
  overflow-y: auto;
  font-size: 11.5px;
}
.ag-receipt-item {
  margin-bottom: 6px;
  color: var(--ag-text-secondary);
  line-height: 1.4;
}
.ag-diff-del {
  background: var(--ag-danger-soft);
  color: var(--ag-danger-text);
  text-decoration: line-through;
  padding: 1px 4px;
  border-radius: 4px;
  font-family: var(--ag-font-mono);
}
.ag-diff-add {
  background: var(--ag-ok-soft);
  color: var(--ag-ok-text);
  padding: 1px 4px;
  border-radius: 4px;
  font-weight: 600;
  font-family: var(--ag-font-mono);
}
.ag-diff-rule {
  color: var(--ag-muted);
  font-size: 10.5px;
  margin-left: 4px;
}
.ag-engine-tag {
  font-family: var(--ag-font-mono);
  font-size: 10px;
  font-weight: 700;
  padding: 3px 7px;
  border-radius: 999px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  background: var(--ag-subtle);
  border: 1px solid var(--ag-border);
  color: var(--ag-text-secondary);
  white-space: nowrap;
}
.ag-engine-tag.neural {
  background: rgba(var(--ag-accent-rgb), 0.14);
  border-color: var(--ag-border-accent);
  color: var(--ag-accent);
}
.ag-engine-tag.ollama {
  background: var(--ag-ok-soft);
  border-color: rgba(var(--ag-accent-rgb), 0.35);
  color: var(--ag-ok-text);
}
.ag-engine-tag.cloud {
  background: var(--ag-info-soft);
  border-color: rgba(var(--ag-secondary-rgb), 0.35);
  color: var(--ag-info-text);
}
.ag-clarity-tag {
  font-family: var(--ag-font-mono);
  font-size: 10px;
  color: var(--ag-muted);
  padding: 0 3px;
  white-space: nowrap;
}
`;
