import {
  COLOR_THEMES,
  CURATED_STYLE_CARTRIDGES,
  LEXICON_PACKS,
  MULTILINGUAL_PACK_CATALOG,
  applyEnglishProfilePreset,
  buildAnonymousTypoContribution,
  buildUserPluginCartridge,
  computeWeeklyWritingWrapped,
  createDefaultVoiceDna,
  exportStyleCartridgeJson,
  exportUserData,
  exportVocabularyBankJson,
  formatAnonymousContributionMarkdown,
  formatIssueReportsMarkdown,
  formatVocabularyBankMarkdown,
  getDefaultProviderConfig,
  getDefaultSystemOneConfig,
  getLocalBrowserModelSpec,
  isRuleGraduated,
  normalizeDomain,
  parseStyleCartridgeJson,
  type AIProviderType,
  type AimStyleCartridge,
  type CheckMode,
  type ColorTheme,
  type EnglishDialect,
  type EnglishEra,
  type EnglishGenre,
  type EnglishProfilePresetId,
  type FloatingBarPosition,
  type HumanAuthorshipReceipt,
  type HudDensity,
  type LexiconPackId,
  type LocalModelStatus,
  type MistakeLedger,
  type MultilingualOptInId,
  type PracticeDrillQuestion,
  type ReadingCompanionDensity,
  type SiteFilterMode,
  type SnippetEntry,
  type SystemOneProviderType,
  type UserSettings,
} from '@aim-grammar/core';
import { sendRuntimeMessage } from '../shared/messages.js';
import { formatBytes, type PrivacyAuditState } from '../shared/privacyLog.js';
import {
  attachElementScramble,
  attachGlobalStandaloneButtonScrambles,
} from '../shared/scramble.js';

type DashboardTab = 'appearance' | 'tutor' | 'ai' | 'prefs' | 'guide';

const TAB_LABELS: Record<DashboardTab, string> = {
  appearance: 'APPEARANCE & THEMES',
  tutor: 'GRAMMAR TUTOR & DRILLS',
  ai: 'LOCAL & CLOUD AI',
  prefs: 'DICTIONARY, SITES & RULES',
  guide: 'USER GUIDE & DOCS',
};

interface SettingSearchItem {
  id: string;
  tab: DashboardTab;
  title: string;
  keywords: string;
}

const SETTINGS_CATALOG: readonly SettingSearchItem[] = [
  {
    id: 'colorTheme',
    tab: 'appearance',
    title: 'Color Scheme & Themes',
    keywords: 'color scheme theme dark light emerald oled navy cyber amber matrix appearance palette',
  },
  {
    id: 'livePreview',
    tab: 'appearance',
    title: 'Live Floating HUD Preview',
    keywords: 'preview widget pill floating underline theme look',
  },
  {
    id: 'displayPrefs',
    tab: 'appearance',
    title: 'HUD & Workflow Display (Stealth, Scale, Quiet Mode)',
    keywords: 'floating bar badge pill position bottom above auto hover moving fast mode tutor mode workflow display stealth minimalist ghost compact scale size opacity transparent quiet mode eyeball hide alt shift h short form skip',
  },
  {
    id: 'practiceDrill',
    tab: 'tutor',
    title: '60-Second Personal Practice Drill',
    keywords: 'drill quiz practice tutor learn grammar exercise',
  },
  {
    id: 'mistakeLedger',
    tab: 'tutor',
    title: 'Personal Mistake Ledger',
    keywords: 'ledger mistakes history recurring typos clear reset stats',
  },
  {
    id: 'writingWrapped',
    tab: 'tutor',
    title: 'Weekly Writing Wrapped & Rule Graduation',
    keywords: 'wrapped weekly mastery graduated streak progress tutor',
  },
  {
    id: 'vocabularyBank',
    tab: 'tutor',
    title: 'Historical Vocabulary Bank (Saved Period Words)',
    keywords:
      'vocabulary bank saved words historical reading companion literature study list webster wordnet export markdown json',
  },
  {
    id: 'privacyAi',
    tab: 'ai',
    title: 'Offline-Only Privacy & Auto Context AI',
    keywords: 'offline privacy kill switch network auto context ai pause typing',
  },
  {
    id: 'examSafe',
    tab: 'ai',
    title: 'Academic Exam-Safe Lock & Zero-AI Edit Receipt',
    keywords: 'exam safe academic university professor turnitin gptzero proof receipt zero ai deterministic tier 0 sha256 export',
  },
  {
    id: 'privacyFirewall',
    tab: 'ai',
    title: 'Verifiable Privacy Firewall & Audit Log',
    keywords: 'privacy firewall bytes external audit zero telemetry proof log',
  },
  {
    id: 'aiEngine',
    tab: 'ai',
    title: 'AI & Neural Grammar Engine',
    keywords: 'webgpu wasm neural coedit t5 ollama lm studio gemini anthropic claude openai api key model download',
  },
  {
    id: 'systemOneRouter',
    tab: 'ai',
    title: 'System-One Decision Router (d1 / Clef / Jev BYOK)',
    keywords: 'system one systemone jev clef d1 liquid ai openrouter decisions router calibrated noul choice byok',
  },
  {
    id: 'languageRules',
    tab: 'prefs',
    title: 'English Profiles, Dialect, Historical Era & Syntax Masking',
    keywords:
      'english profiles preset dialect american british canadian australian indian era 19th 18th early modern shakespeare classic texts verse poetry fiction dialogue technical masking code blocks urls handles',
  },
  {
    id: 'readingCompanion',
    tab: 'prefs',
    title: 'Historical Literature Reading & Learning Companion',
    keywords:
      'reading companion historical literature shakespeare victorian 18th 19th archaic definitions webster 1913 wordnet density few medium many css highlights webpage glossary',
  },
  {
    id: 'multilingualPacks',
    tab: 'prefs',
    title: 'Opt-In Multilingual Language Packs (Spanish, French, German)',
    keywords: 'multilingual spanish french german es fr de espanol francais deutsch accents umlauts language packs auto detect',
  },
  {
    id: 'lexiconPacks',
    tab: 'prefs',
    title: 'Living Language Dictionary Packs',
    keywords: 'slang gen-z internet gaming dev ai finance crypto trades lexicon packs jargon dictionary',
  },
  {
    id: 'slangShield',
    tab: 'prefs',
    title: 'Code-Switching Shield & Slang Decoder Lens',
    keywords: 'urban dictionary slang decoder alt click register code switching formal casual sfw',
  },
  {
    id: 'voiceCraft',
    tab: 'prefs',
    title: 'Anti-AI-Slop, Voice DNA & Craft Radar',
    keywords: 'slop ai cliche voice dna thesaurus synonyms dictionary double click tone radar echoes glue',
  },
  {
    id: 'slashSnippets',
    tab: 'prefs',
    title: 'Local Slash Snippets (/sig, /today)',
    keywords: 'snippets slash text expander shortcut macro template sig date',
  },
  {
    id: 'styleCartridges',
    tab: 'prefs',
    title: 'Portable Style Cartridges (.aim-pack.json)',
    keywords: 'style guide cartridge pack json terminology casing team share',
  },
  {
    id: 'personalDictionary',
    tab: 'prefs',
    title: 'Personal Dictionary',
    keywords: 'dictionary custom words names jargon spelling ignore',
  },
  {
    id: 'issueReports',
    tab: 'prefs',
    title: 'Reported Issues Queue (Export / Copy for Agent)',
    keywords: 'report issue bug feedback queue export json markdown copy github wrong span false positive',
  },
  {
    id: 'anonymousContrib',
    tab: 'prefs',
    title: 'Data Sovereignty & Voluntary Zero-PII Typo Sharing',
    keywords: 'sovereignty privacy zero pii anonymous typo share contribute telemetry keylogging voluntary',
  },
  {
    id: 'siteControls',
    tab: 'prefs',
    title: 'Site Controls (Blocklist / Allowlist)',
    keywords: 'site controls blocklist allowlist domain pause disable website',
  },
  {
    id: 'softwareUpdates',
    tab: 'prefs',
    title: 'Software Updates (Manual Check for Updates)',
    keywords: 'update updates check version release latest github reload upgrade',
  },
  {
    id: 'ignoredRules',
    tab: 'prefs',
    title: 'Ignored Grammar Rules',
    keywords: 'ignored disabled rules re-enable harper',
  },
  {
    id: 'guideInteractive',
    tab: 'guide',
    title: 'Interactive Quick-Try Sandbox',
    keywords: 'user guide demo sandbox interactive try playground walkthrough examples',
  },
  {
    id: 'guideQuickStart',
    tab: 'guide',
    title: '60-Second Quick Start & Workflow Modes',
    keywords: 'quick start fast mode tutor mode stealth eyeball hide how to use help manual',
  },
  {
    id: 'guideShortcuts',
    tab: 'guide',
    title: 'Keyboard Shortcuts & Inline Lenses',
    keywords: 'shortcuts hotkeys keyboard alt shift s f a m h g thesaurus slang decoder slash snippets',
  },
  {
    id: 'guideAiStack',
    tab: 'guide',
    title: '4-Tier Local-First AI Stack Setup',
    keywords: 'tier 0 1 2 3 harper gemini nano coedit smollm qwen ollama origins byok setup guide',
  },
  {
    id: 'guideExamPrivacy',
    tab: 'guide',
    title: 'Exam-Safe Lock, Zero-AI Receipt & Privacy Firewall Guide',
    keywords: 'exam safe academic zero ai sha256 receipt privacy firewall offline proof guide',
  },
  {
    id: 'guideFeatures',
    tab: 'guide',
    title: 'Living Language, Cadence Meter, Cartridges & Multilingual Guide',
    keywords: 'living language burstiness cadence meter cartridges repo pack multilingual spanish french german guide',
  },
  {
    id: 'guideTroubleshooting',
    tab: 'guide',
    title: 'Companion Apps & Troubleshooting',
    keywords: 'troubleshooting help ollama 403 pill missing reload vscode obsidian desktop hud',
  },
];

let stateSettings: UserSettings;
let stateLedger: MistakeLedger;
const excludedAnonPairs = new Set<string>();
let lastLocalStatus: LocalModelStatus | null = null;
let drills: PracticeDrillQuestion[] = [];
let drillIdx = 0;
let drillScore = 0;
let drillAnswered = false;
let stickyToastTimer: number | null = null;
let flashTimer: number | null = null;

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function applyTheme(theme: ColorTheme): void {
  document.documentElement.setAttribute('data-theme', theme);
}

function showStickyToast(message: string): void {
  const chip = el<HTMLSpanElement>('sticky-toast');
  chip.textContent = message;
  chip.classList.add('visible');
  if (stickyToastTimer !== null) window.clearTimeout(stickyToastTimer);
  stickyToastTimer = window.setTimeout(() => {
    chip.classList.remove('visible');
    stickyToastTimer = null;
  }, 2400);
}

function setAiStatus(message: string, ok: boolean): void {
  const box = el<HTMLDivElement>('ai-status');
  box.textContent = message;
  box.className = `status-banner ${ok ? 'ok' : 'err'}`;
}

function setSystemOneStatus(message: string, ok: boolean): void {
  const box = el<HTMLDivElement>('s1-status');
  if (!box) return;
  box.textContent = message;
  box.className = `status-banner ${ok ? 'ok' : 'err'}`;
}

interface PlainEnglishGuide {
  title: string;
  what: string;
  why: string;
  setup: string;
}

const AI_PROVIDER_GUIDES: Record<AIProviderType, PlainEnglishGuide> = {
  local_browser: {
    title: 'Zero-Daemon Built-In Browser AI (No API Key · Free)',
    what: 'Downloads a compact AI model once from Hugging Face and caches it inside your browser for 100% offline grammar fixing (or offline tone rewrites on WebGPU).',
    why: 'Works on any machine with zero external apps, zero monthly fees, and 0 B internet traffic after the one-time download.',
    setup: 'Pick a model below (CoEdIT Small works on every CPU; SmolLM2 / Qwen unlock offline Tone Rewrites on WebGPU), then click Download & Cache Model.',
  },
  chrome_builtin: {
    title: 'Chrome Built-In AI (Gemini Nano · 0 MB Download)',
    what: "Uses Google Chrome's built-in on-device Gemini Nano model directly inside Chrome 138+ with zero separate download.",
    why: 'Fast hardware-accelerated grammar fixes, tone rewrites, and AI tutoring that stay 100% on your device even with Offline-Only Mode ON.',
    setup: 'Select Chrome Built-In AI, click Save AI Settings, then click Test Engine to verify Gemini Nano is enabled in your Chrome profile.',
  },
  llama_cpp: {
    title: 'Local llama.cpp / llama-server (0 B Internet · Ollama-Free)',
    what: 'Connects directly to a local llama-server running on your PC at http://127.0.0.1:8080/v1.',
    why: 'Run any open-weight GGUF model privately on your own GPU/CPU with zero cloud cost — allowed even with Offline-Only Mode ON.',
    setup: 'Start `llama-server -m your-model.gguf --host 127.0.0.1 --port 8080`, keep Base URL as http://127.0.0.1:8080/v1, leave API Key blank, and click Test Engine.',
  },
  lm_studio: {
    title: 'Local LM Studio Server (0 B Internet · Easy Desktop GUI)',
    what: 'Connects to LM Studio running on your own machine at http://127.0.0.1:1234/v1.',
    why: 'Point-and-click local LLM desktop app — full grammar, tone rewrites, and tutoring with 0 B leaving your computer.',
    setup: 'Open LM Studio → Developer / Local Server tab → load a model and click Start Server, then click Save AI Settings & Test Engine here.',
  },
  ollama: {
    title: 'Local Ollama Server (0 B Internet)',
    what: 'Connects to your local Ollama server at http://localhost:11434.',
    why: 'Use your existing local Ollama models (e.g. llama3.2, qwen2.5vl:3b) privately with 0 B external traffic.',
    setup: 'Start Ollama with `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`, enter your model name (e.g. llama3.2), leave API Key blank, and click Test Engine.',
  },
  openai_compatible: {
    title: 'Cloud or Custom OpenAI-Compatible API (DeepSeek · OpenRouter · OpenAI)',
    what: 'Connects to ANY provider that speaks the standard OpenAI /chat/completions API — including OpenRouter, Direct DeepSeek, OpenAI, vLLM, and Apple MLX.',
    why: 'Lets you bring your own API key for frontier writing quality, full tone rewrites, and AI tutoring with Voice-Lock protection.',
    setup: 'Turn Offline-Only OFF above. For DeepSeek via OpenRouter: Base URL = https://openrouter.ai/api/v1, Model = deepseek/deepseek-chat, Key = sk-or-... · For Direct DeepSeek: Base URL = https://api.deepseek.com/v1, Model = deepseek-chat, Key = sk-... Then click Save & Test Engine.',
  },
  gemini: {
    title: 'Google Gemini API (Bring Your Own Key)',
    what: 'Connects directly to Google Gemini (e.g. gemini-2.5-flash) using your own Google AI Studio API key.',
    why: 'Fast, low-cost cloud rewrites and AI Grammar Tutor with zero middleman servers.',
    setup: 'Turn Offline-Only OFF above, paste your Gemini API key, keep gemini-2.5-flash (or another Gemini model), and click Save & Test Engine.',
  },
  anthropic: {
    title: 'Anthropic Claude API (Bring Your Own Key)',
    what: 'Connects directly to Anthropic Claude (e.g. claude-3-5-haiku-latest) using your own Anthropic API key.',
    why: 'High-nuance writing polish and clear grammar explanations routed directly from your browser to Anthropic.',
    setup: 'Turn Offline-Only OFF above, paste your Anthropic key (sk-ant-...), click Save AI Settings, and approve the one-time host permission.',
  },
  none: {
    title: 'Offline Deterministic Core Only (0 B · Instant <5 ms)',
    what: 'Disables all generative AI models and runs strictly on the built-in Harper Rust/WASM engine, 30K/50K offline LM, and deterministic grammar rules.',
    why: 'Zero RAM overhead, zero downloads, zero API keys, and instant sub-5 ms typo & grammar fixing.',
    setup: 'Nothing to configure — click Save AI Settings and you are done.',
  },
};

const SYSTEM_ONE_GUIDES: Record<SystemOneProviderType, PlainEnglishGuide> = {
  none: {
    title: 'Recommended Default — Disabled (Zero Extra Setup)',
    what: 'Your instant offline grammar engine + main AI above handle everything directly without a separate gatekeeper model.',
    why: 'Simplest setup for 95% of users. Only enable System-One if you want a fast classifier sitting in front of a slower/paid main AI.',
    setup: 'Leave Disabled — no action needed. (Looking for DeepSeek, OpenRouter chat, or OpenAI? Put those in the AI & Neural Grammar Engine card right above!)',
  },
  llama_cpp_decisions: {
    title: 'Local llama.cpp 1-Token Confidence Gate (0 B Internet)',
    what: 'Asks your local llama-server a multiple-choice question and reads only the 1st token probability scores (logprobs) instead of generating a full reply.',
    why: 'Judges tricky real-word pairs (then/than, wont/won\'t) in milliseconds and skips ~60–70% of heavy main AI calls on clean sentences.',
    setup: 'Run `llama-server -m small-model.gguf --host 127.0.0.1 --port 8080`, keep the default URL, click Save System-1 & Test System-1.',
  },
  logprobs_decisions: {
    title: 'Local LM Studio 1-Token Confidence Gate (0 B Internet)',
    what: 'Uses LM Studio on port 1234 to score multiple-choice grammar checks via 1st-token confidence scores without full text generation.',
    why: 'Private, Ollama-free way to cut false alarms and skip slow main AI calls when your sentence is already clean.',
    setup: 'Start LM Studio Local Server on 127.0.0.1:1234 with any small instruct model loaded, leave API Key blank, then click Save & Test System-1.',
  },
  ollama_systemone: {
    title: 'Local Ollama Decision Model — Liquid AI d1:3b (0 B Internet)',
    what: 'Uses Liquid AI’s specialized d1:3b classifier via Ollama’s /v1/systemone endpoint — evaluates choices in a single pass with 0 generated tokens.',
    why: 'Purpose-built for ultra-fast yes/no & multiple-choice precision (~35 ms) with zero cloud cost and 0 B leaving your PC.',
    setup: 'Install Ollama 0.40+, run `ollama pull d1:3b` and `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`, then click Save & Test System-1.',
  },
  openrouter_decisions: {
    title: 'OpenRouter Decisions API — Cloudflare Clef / TypeSafe Jev (Not Chat Models)',
    what: 'Calls OpenRouter’s special /api/v1/decisions endpoint built specifically for brand-new classifier models like cloudflare/clef-flash and typesafe/jev-1.14 (which output probabilities, not chat text).',
    why: 'Costs fractions of a cent per check and avoids waking your expensive main cloud LLM on clean sentences. NOTE: Chat models like DeepSeek/Claude do NOT work here — put those in the card above.',
    setup: 'Turn Offline-Only OFF above, keep Base URL https://openrouter.ai/api/v1/decisions, use model cloudflare/clef-flash or typesafe/jev-1.14, paste your OpenRouter key (sk-or-...), and click Save & Test System-1.',
  },
  custom_decisions: {
    title: 'Custom Self-Hosted Decisions Endpoint',
    what: 'Connects to your own LAN/VPS server implementing the System-One Decisions protocol (self-hosted Clef, Liquid d1, or Jev).',
    why: 'Full team/enterprise control over your fast decision router without third-party cloud routing.',
    setup: 'Enter your server URL, model slug, and optional bearer token, then click Save & Test System-1 (approve the one-time Chrome host prompt if non-localhost).',
  },
};

function renderGuideCallout(containerId: string, guide: PlainEnglishGuide): void {
  const box = document.getElementById(containerId);
  if (!box) return;
  box.replaceChildren();

  const title = document.createElement('div');
  title.className = 'ai-guide-title';
  title.textContent = guide.title;
  box.appendChild(title);

  const rows: Array<[string, string]> = [
    ['What it does:', guide.what],
    ['Why use it:', guide.why],
    ['How to set up:', guide.setup],
  ];
  for (const [label, body] of rows) {
    const line = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = `${label} `;
    line.append(strong, document.createTextNode(body));
    box.appendChild(line);
  }
}

function syncSystemOneVisibility(provider: SystemOneProviderType): void {
  const fields = el<HTMLDivElement>('s1-config-fields');
  const pill = el<HTMLSpanElement>('s1-provider-pill');
  if (!fields || !pill) return;
  fields.style.display = provider === 'none' ? 'none' : 'flex';
  const isLocalPreset =
    provider === 'llama_cpp_decisions' ||
    provider === 'logprobs_decisions' ||
    provider === 'ollama_systemone';
  pill.textContent =
    provider === 'none'
      ? 'DISABLED'
      : provider === 'llama_cpp_decisions'
        ? 'LLAMA.CPP · 0 B'
        : provider === 'logprobs_decisions'
          ? 'LOGPROBS · 0 B'
          : provider === 'ollama_systemone'
            ? 'LOCAL OLLAMA · 0 B'
            : provider === 'openrouter_decisions'
              ? 'OPENROUTER BYOK'
              : 'CUSTOM BYOK';
  pill.className = isLocalPreset ? 'pill emerald' : 'pill sky';
  renderGuideCallout('s1-provider-guide', SYSTEM_ONE_GUIDES[provider] ?? SYSTEM_ONE_GUIDES.none);
}

function renderThemeSwatches(activeTheme: ColorTheme): void {
  const grid = el<HTMLDivElement>('theme-swatch-grid');
  grid.innerHTML = '';

  const activeSpec = COLOR_THEMES.find((t) => t.id === activeTheme) ?? COLOR_THEMES[0];
  el<HTMLSpanElement>('active-theme-pill').textContent = activeSpec.name.toUpperCase();

  for (const spec of COLOR_THEMES) {
    const isSelected = spec.id === activeTheme;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-option-card ${isSelected ? 'selected' : ''}`;
    btn.dataset.themeOption = spec.id;

    const swatch = document.createElement('span');
    swatch.className = 'theme-swatch-chip';
    swatch.style.background = spec.bg;
    swatch.style.border = `2px solid ${spec.accent}`;
    swatch.style.boxShadow = isSelected ? `0 0 14px ${spec.accent}44` : 'none';

    const dot = document.createElement('span');
    dot.className = 'theme-swatch-dot';
    dot.style.background = spec.secondary;
    dot.style.boxShadow = `0 0 6px ${spec.secondary}`;
    swatch.appendChild(dot);

    const textWrap = document.createElement('div');
    textWrap.style.minWidth = '0';

    const nameRow = document.createElement('div');
    nameRow.className = 'theme-card-name';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'theme-card-title';
    titleSpan.textContent = spec.name;
    nameRow.appendChild(titleSpan);
    if (isSelected) {
      const tag = document.createElement('span');
      tag.className = 'theme-card-active-tag';
      tag.textContent = 'ACTIVE';
      nameRow.appendChild(tag);
    }

    const sub = document.createElement('div');
    sub.className = 'theme-card-sub';
    sub.textContent = spec.tagline;

    textWrap.append(nameRow, sub);
    btn.append(swatch, textWrap);
    attachElementScramble(titleSpan, btn);

    btn.addEventListener('click', async () => {
      applyTheme(spec.id);
      renderThemeSwatches(spec.id);
      try {
        const res = await sendRuntimeMessage({
          type: 'UPDATE_SETTINGS',
          settings: { theme: spec.id },
        });
        stateSettings = res.settings;
        applyTheme(stateSettings.theme);
        renderThemeSwatches(stateSettings.theme);
        showStickyToast(`THEME: ${spec.name.toUpperCase()} ✓`);
      } catch {
        // revert if save failed
        if (stateSettings) {
          applyTheme(stateSettings.theme);
          renderThemeSwatches(stateSettings.theme);
        }
      }
    });

    grid.appendChild(btn);
  }
}

function updateRailEngineBadge(settings: UserSettings): void {
  const badge = el<HTMLSpanElement>('rail-engine-badge');
  if (settings.examSafeMode) {
    badge.textContent = 'EXAM-SAFE TIER 0 LOCK';
  } else if (settings.ai.provider === 'local_browser') {
    badge.textContent = settings.offlineOnly ? 'ZERO-DAEMON OFFLINE AI' : 'ZERO-DAEMON LOCAL AI';
  } else if (settings.ai.provider === 'chrome_builtin') {
    badge.textContent = 'HARPER + GEMINI NANO';
  } else if (settings.ai.provider === 'llama_cpp') {
    badge.textContent = 'HARPER + LLAMA.CPP';
  } else if (settings.ai.provider === 'lm_studio') {
    badge.textContent = 'HARPER + LM STUDIO';
  } else if (settings.ai.provider === 'ollama') {
    badge.textContent = 'HARPER + OLLAMA';
  } else if (settings.offlineOnly || settings.ai.provider === 'none') {
    badge.textContent = 'OFFLINE HARPER ONLY';
  } else {
    badge.textContent = `HARPER + ${settings.ai.provider.replace('_compatible', '').toUpperCase()}`;
  }
}

function renderDrill(): void {
  const body = el<HTMLDivElement>('drill-body');
  const progress = el<HTMLSpanElement>('drill-progress');

  if (drills.length === 0) {
    progress.textContent = '0 / 0';
    body.textContent = 'No practice drills available yet.';
    return;
  }

  if (drillIdx >= drills.length) {
    progress.textContent = `DONE · ${drillScore}/${drills.length}`;
    body.innerHTML = '';
    const doneMsg = document.createElement('div');
    doneMsg.style.marginBottom = '10px';
    doneMsg.textContent = `Drill complete! You scored ${drillScore} / ${drills.length}.`;
    const restartBtn = document.createElement('button');
    restartBtn.className = 'neon-cta-btn';
    restartBtn.textContent = 'RUN ANOTHER SET';
    restartBtn.addEventListener('click', async () => {
      try {
        const res = await sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 });
        drills = res.drills;
        drillIdx = 0;
        drillScore = 0;
        drillAnswered = false;
        renderDrill();
      } catch {
        // ignore
      }
    });
    body.append(doneMsg, restartBtn);
    return;
  }

  const q = drills[drillIdx];
  progress.textContent = `${drillIdx + 1} / ${drills.length}`;
  body.innerHTML = '';

  const prompt = document.createElement('div');
  prompt.textContent = q.prompt;
  prompt.style.fontWeight = '600';

  const sentence = document.createElement('div');
  sentence.className = 'drill-sentence';
  sentence.textContent = q.sentence;

  const optsWrap = document.createElement('div');
  optsWrap.className = 'drill-options';

  const feedback = document.createElement('div');
  feedback.style.marginTop = '8px';

  q.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.className = 'drill-opt';
    btn.textContent = opt;
    btn.addEventListener('click', () => {
      if (drillAnswered) return;
      drillAnswered = true;
      const isRight = idx === q.correctIndex;
      if (isRight) drillScore++;

      sendRuntimeMessage({ type: 'RECORD_DRILL_OUTCOME', ruleId: q.ruleId, correct: isRight })
        .then((res) => {
          stateLedger = res.ledger;
          renderLedger(stateLedger);
        })
        .catch(() => {});

      Array.from(optsWrap.children).forEach((child, cIdx) => {
        const b = child as HTMLButtonElement;
        if (cIdx === q.correctIndex) b.classList.add('correct');
        else if (cIdx === idx) b.classList.add('wrong');
      });

      feedback.innerHTML = '';
      const msg = document.createElement('div');
      msg.style.color = isRight ? 'var(--ok-text)' : 'var(--warn-text)';
      msg.style.marginBottom = '10px';
      msg.textContent = `${isRight ? 'Correct! ' : `Best answer: "${q.options[q.correctIndex]}". `}${q.explanation}`;

      const nextBtn = document.createElement('button');
      nextBtn.className = 'neon-cta-btn';
      nextBtn.textContent = drillIdx + 1 < drills.length ? 'NEXT QUESTION →' : 'SEE SCORE';
      nextBtn.addEventListener('click', () => {
        drillIdx++;
        drillAnswered = false;
        renderDrill();
      });

      feedback.append(msg, nextBtn);
    });
    optsWrap.appendChild(btn);
  });

  body.append(prompt, sentence, optsWrap, feedback);
}

function renderExamReceiptStatus(receipt: HumanAuthorshipReceipt): void {
  const pill = el<HTMLSpanElement>('exam-verdict-pill');
  const summary = el<HTMLElement>('exam-receipt-summary');
  const verified = receipt.verdict === 'VERIFIED_ZERO_AI';
  pill.className = `pill ${verified ? 'emerald' : 'amber'}`;
  pill.textContent = verified ? 'VERIFIED ZERO-AI' : 'GENERATIVE EDITS LOGGED';
  summary.textContent =
    `Session ${receipt.sessionId} · ${receipt.summary.totalDeterministicFixes} deterministic fixes · ` +
    `${receipt.summary.generativeRewritesCount} generative rewrites · ` +
    `${formatBytes(receipt.summary.externalNetworkBytes)} external WAN`;
}

function renderPrivacyAudit(audit: PrivacyAuditState): void {
  const bytesStr = formatBytes(audit.totalExternalBytes);
  el<HTMLElement>('rail-privacy-badge').textContent = `EXTERNAL SENT: ${bytesStr}`;
  el<HTMLSpanElement>('privacy-bytes-pill').textContent = `EXTERNAL: ${bytesStr}`;

  const list = el<HTMLDivElement>('privacy-audit-list');
  list.innerHTML = '';
  if (audit.events.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent =
      'Zero outbound requests recorded. Harper WASM, Context Rules, WordNet Thesaurus, and cached Local AI send 0 B externally.';
    list.appendChild(empty);
    return;
  }

  for (const ev of audit.events.slice(0, 15)) {
    const row = document.createElement('div');
    row.className = 'row';
    row.style.padding = '6px 0';
    row.style.borderTop = '1px solid var(--border-hairline)';
    const left = document.createElement('div');
    left.className = 'muted';
    left.style.fontFamily = 'var(--font-mono)';
    left.textContent = `${new Date(ev.timestamp).toLocaleTimeString()} · ${ev.host} · ${ev.summary}`;
    const pill = document.createElement('span');
    pill.className = `pill ${ev.action === 'local_server_ai' ? 'emerald' : 'sky'}`;
    pill.textContent = `${formatBytes(ev.bytesSent)}`;
    row.append(left, pill);
    list.appendChild(row);
  }
}

function renderLedger(ledger: MistakeLedger): void {
  el<HTMLElement>('d-total').textContent = String(ledger.totalFixes);
  el<HTMLElement>('d-spelling').textContent = String(ledger.totalSpellingFixes);
  el<HTMLElement>('d-grammar').textContent = String(ledger.totalGrammarFixes);
  const entries = Object.values(ledger.entries).sort((a, b) => b.count - a.count);
  el<HTMLElement>('d-patterns').textContent = String(entries.length);

  // Weekly Writing Wrapped & Rule Graduation
  const wrapped = computeWeeklyWritingWrapped(ledger);
  el<HTMLSpanElement>('wrapped-graduated-count').textContent =
    `${wrapped.graduatedRules.length} GRADUATED`;
  el<HTMLElement>('wrapped-summary').textContent =
    wrapped.fixesLast7Days > 0
      ? `Last 7 days: ${wrapped.fixesLast7Days} fixes (${wrapped.spellingLast7Days} typos, ${wrapped.grammarLast7Days} grammar) · ${wrapped.aiSlopAvoided} AI-slop clichés avoided${wrapped.topFocusRule ? ` · Focus next: ${wrapped.topFocusRule.title}` : ''}.`
      : 'Start fixing or running drills to build your local 7-day mastery report.';
  const gradList = el<HTMLDivElement>('wrapped-graduated-list');
  gradList.innerHTML = '';
  if (wrapped.graduatedRules.length === 0) {
    const none = document.createElement('span');
    none.className = 'muted';
    none.textContent = 'Reach a 5-drill streak or 14 error-free days on any rule to graduate it.';
    gradList.appendChild(none);
  } else {
    for (const g of wrapped.graduatedRules) {
      const chip = document.createElement('span');
      chip.className = 'pill emerald';
      chip.textContent = `✓ ${g.title}`;
      gradList.appendChild(chip);
    }
  }

  const list = el<HTMLDivElement>('ledger-list');
  list.innerHTML = '';
  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent =
      'No mistakes logged yet. Fix typos or grammar issues anywhere on the web (even in Fast Mode) and your recurring patterns will appear here automatically.';
    list.appendChild(empty);
    return;
  }

  for (const entry of entries) {
    const row = document.createElement('div');
    row.className = 'ledger-row';

    const top = document.createElement('div');
    top.className = 'row';
    const title = document.createElement('strong');
    title.textContent = entry.title;
    const badge = document.createElement('span');
    const graduated = isRuleGraduated(entry);
    badge.className = `pill ${graduated ? 'emerald' : entry.category === 'spelling' ? 'red' : 'amber'}`;
    const streak = entry.correctStreak ? ` · ${entry.correctStreak} streak` : '';
    badge.textContent = `${graduated ? 'GRADUATED · ' : ''}${entry.count}x · ${entry.category}${streak}`;
    top.append(title, badge);
    row.appendChild(top);

    const recent = entry.samples.slice(0, 3);
    for (const s of recent) {
      const sampleEl = document.createElement('div');
      sampleEl.className = 'muted';
      sampleEl.style.marginTop = '4px';
      sampleEl.style.fontFamily = 'var(--font-mono)';
      sampleEl.textContent = `${s.problemText} → ${s.fixedText || '(removed)'}  |  "${s.contextSnippet}"`;
      row.appendChild(sampleEl);
    }
    list.appendChild(row);
  }
}

function renderLocalModelStatus(status: LocalModelStatus): void {
  lastLocalStatus = status;
  const selectedModel = el<HTMLSelectElement>('local-model-select').value;
  const matchesSelected = status.modelId === selectedModel;

  const bar = el<HTMLDivElement>('local-model-bar');
  const text = el<HTMLElement>('local-model-status');
  const btn = el<HTMLButtonElement>('btn-preload-local');

  if (!matchesSelected) {
    bar.style.width = '0%';
    bar.style.background = 'linear-gradient(90deg, var(--accent), var(--accent-secondary))';
    text.textContent = 'Model selected. Click Download & Cache Model to warm up this model.';
    btn.disabled = false;
    btn.textContent = 'DOWNLOAD & CACHE MODEL';
    return;
  }

  bar.style.width = `${status.progress}%`;
  bar.style.background =
    status.state === 'error'
      ? 'var(--danger)'
      : 'linear-gradient(90deg, var(--accent), var(--accent-secondary))';
  text.textContent = status.message;
  btn.disabled = status.state === 'downloading' || status.state === 'loading';
  btn.textContent =
    status.state === 'ready'
      ? '✓ CACHED & READY'
      : status.state === 'downloading' || status.state === 'loading'
        ? `LOADING (${status.progress}%)…`
        : 'DOWNLOAD & CACHE MODEL';
}

function syncProviderVisibility(provider: AIProviderType, model: string): void {
  const isLocal = provider === 'local_browser';
  const isBuiltin = provider === 'chrome_builtin';
  const isNone = provider === 'none';
  el<HTMLDivElement>('local-model-box').style.display = isLocal ? 'flex' : 'none';
  el<HTMLDivElement>('external-ai-fields').style.display =
    isLocal || isBuiltin || isNone ? 'none' : 'flex';
  renderGuideCallout(
    'ai-provider-guide',
    AI_PROVIDER_GUIDES[provider] ?? AI_PROVIDER_GUIDES.local_browser,
  );
  if (isLocal) {
    const spec = getLocalBrowserModelSpec(model);
    el<HTMLSelectElement>('local-model-select').value = spec.id;
    const hwHint =
      spec.pipelineTask === 'text-generation'
        ? 'Runs on GPU (WebGPU) · Unlocks full offline Tone Rewrites + AI Tutor'
        : 'Runs on any CPU (SIMD WASM) · Grammar fixing only (no GPU required)';
    el<HTMLElement>('local-model-desc').textContent = `${spec.description} (${spec.sizeLabel} · ${hwHint})`;
    if (lastLocalStatus) {
      renderLocalModelStatus(lastLocalStatus);
    }
  }
}

function updateLiveHudPreview(
  settings: Pick<
    UserSettings,
    | 'floatingBarPosition'
    | 'showFloatingBadge'
    | 'mode'
    | 'hudDensity'
    | 'hudScale'
    | 'hudIdleOpacity'
    | 'hudTransparentBg'
    | 'quietMode'
  >,
): void {
  const bar = el<HTMLDivElement>('live-preview-bar');
  const counts = el<HTMLSpanElement>('live-preview-counts');
  const topSlot = document.getElementById('live-preview-top-slot');
  const insideSlot = document.getElementById('live-preview-inside-slot');
  const bottomSlot = document.getElementById('live-preview-bottom-slot');
  const cornerSlot = document.getElementById('live-preview-corner-slot');
  const caption = document.getElementById('live-preview-caption');
  const modeBadge = document.getElementById('live-preview-mode');
  if (!bar || !counts) return;

  const pos = settings.floatingBarPosition || 'inside_br';
  const showBadge = settings.showFloatingBadge !== false;
  const density = settings.hudDensity || 'badge';
  const transparentBg = Boolean(settings.hudTransparentBg || density === 'stealth');
  const quietDot = Boolean(settings.quietMode);

  bar.style.display = showBadge ? 'inline-flex' : 'none';
  bar.setAttribute('data-density', density);
  bar.setAttribute('data-transparent-bg', transparentBg ? 'true' : 'false');
  bar.setAttribute('data-quiet-dot', quietDot ? 'true' : 'false');

  const isLeft = pos === 'above_left' || pos === 'bottom_left' || pos === 'corner_bl';
  bar.setAttribute('data-anchor-side', isLeft ? 'left' : 'right');
  bar.style.transform = '';
  bar.style.setProperty('zoom', String((settings.hudScale ?? 100) / 100));
  bar.style.opacity = String((settings.hudIdleOpacity ?? 100) / 100);
  counts.textContent = quietDot || density === 'stealth' ? '2' : '1 typo · 1 grammar';
  if (modeBadge) {
    modeBadge.textContent = settings.mode === 'tutor' ? 'Tutor' : 'Fast';
  }

  if (topSlot && insideSlot && bottomSlot && cornerSlot) {
    const useInside = pos === 'inside_br';
    const useTop = pos === 'above' || pos === 'above_left' || pos === 'auto';
    const useCorner = pos === 'corner_br' || pos === 'corner_bl';
    const targetSlot = useInside
      ? insideSlot
      : useCorner
        ? cornerSlot
        : useTop
          ? topSlot
          : bottomSlot;

    cornerSlot.style.display = useCorner ? 'flex' : 'none';
    for (const slot of [topSlot, insideSlot, bottomSlot, cornerSlot]) {
      slot.classList.remove('align-left', 'align-right');
      slot.classList.add(isLeft ? 'align-left' : 'align-right');
    }
    if (bar.parentElement !== targetSlot) {
      targetSlot.appendChild(bar);
    }
  }

  if (caption) {
    const quietSuffix = quietDot ? ' · Quiet Mode ON: hidden when clean, shown only on issues' : '';
    if (!showBadge) {
      caption.textContent = 'Floating Action Pill is hidden — underlines & hover popovers remain active';
    } else if (pos === 'inside_br') {
      caption.textContent =
        `Inside Bottom-Right (Default): sits inside the text box above toolbars · hover expands left without shifting buttons${quietSuffix}`;
    } else if (pos === 'auto') {
      caption.textContent =
        `Smart Auto: bottom-right on clean boxes · detects this emoji/send toolbar & flips Above Top-Right${quietSuffix}`;
    } else if (pos === 'bottom') {
      caption.textContent = `Anchored Bottom-Right: pinned cleanly below the outer chat composer${quietSuffix}`;
    } else if (pos === 'bottom_left') {
      caption.textContent = `Anchored Bottom-Left: tucked below composer away from right-hand Send buttons${quietSuffix}`;
    } else if (pos === 'above') {
      caption.textContent = `Above Editor (Top-Right): floats cleanly over the top-right edge${quietSuffix}`;
    } else if (pos === 'above_left') {
      caption.textContent = `Above Editor (Top-Left): floats cleanly over the top-left edge${quietSuffix}`;
    } else if (pos === 'corner_br') {
      caption.textContent =
        `Fixed Screen Corner (Bottom-Right): stationary docked HUD — never moves as lines grow${quietSuffix}`;
    } else {
      caption.textContent =
        `Fixed Screen Corner (Bottom-Left): stationary docked HUD — never moves as lines grow${quietSuffix}`;
    }
  }
}

function renderSettings(settings: UserSettings): void {
  applyTheme(settings.theme);
  renderThemeSwatches(settings.theme);
  updateRailEngineBadge(settings);

  el<HTMLInputElement>('ai-offline-only').checked = settings.offlineOnly;
  el<HTMLInputElement>('ai-exam-safe').checked = settings.examSafeMode;
  el<HTMLInputElement>('ai-auto-context').checked = settings.autoContextAI && !settings.examSafeMode;
  el<HTMLInputElement>('ai-auto-context').disabled = settings.examSafeMode;
  el<HTMLSelectElement>('ai-provider').value = settings.ai.provider;
  el<HTMLInputElement>('ai-model').value = settings.ai.model;
  el<HTMLInputElement>('ai-base-url').value = settings.ai.baseUrl;
  el<HTMLInputElement>('ai-api-key').value = settings.ai.apiKey;
  syncProviderVisibility(settings.ai.provider, settings.ai.model);

  const s1 = settings.systemOne ?? getDefaultSystemOneConfig('none');
  el<HTMLSelectElement>('s1-provider').value = s1.provider;
  el<HTMLInputElement>('s1-model').value = s1.model;
  el<HTMLInputElement>('s1-base-url').value = s1.baseUrl;
  el<HTMLInputElement>('s1-api-key').value = s1.apiKey;
  el<HTMLInputElement>('s1-conf-threshold').value = String(Math.round(s1.confidenceThreshold * 100));
  el<HTMLElement>('s1-conf-val').textContent = s1.confidenceThreshold.toFixed(2);
  el<HTMLInputElement>('s1-esc-threshold').value = String(Math.round(s1.escalationThreshold * 100));
  el<HTMLElement>('s1-esc-val').textContent = s1.escalationThreshold.toFixed(2);
  el<HTMLInputElement>('s1-escalate-s2').checked = s1.escalateToSystem2;
  syncSystemOneVisibility(s1.provider);

  el<HTMLSelectElement>('pref-english-preset').value = settings.englishPreset;
  el<HTMLSelectElement>('pref-dialect').value = settings.dialect;
  el<HTMLSelectElement>('pref-english-era').value = settings.englishEra;
  const activeGenres = new Set(settings.englishGenres || []);
  el<HTMLInputElement>('pref-genre-verse').checked = activeGenres.has('verse');
  el<HTMLInputElement>('pref-genre-fiction').checked = activeGenres.has('dialect_fiction');
  el<HTMLInputElement>('pref-genre-technical').checked = activeGenres.has('technical');
  el<HTMLSelectElement>('pref-mode').value = settings.mode;
  el<HTMLInputElement>('pref-masking').checked = settings.syntaxMasking;

  const siteProfilesList = document.getElementById('site-profiles-list');
  if (siteProfilesList) {
    siteProfilesList.innerHTML = '';
    const entries = Object.entries(settings.siteProfiles || {}).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
    if (entries.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.style.fontSize = '11px';
      empty.textContent = 'No per-site profile overrides configured.';
      siteProfilesList.appendChild(empty);
    } else {
      for (const [domain, override] of entries) {
        const chip = document.createElement('span');
        chip.className = 'pill sky';
        chip.style.display = 'inline-flex';
        chip.style.alignItems = 'center';
        chip.style.gap = '6px';
        const dialectPrefix = override.dialect ? `${override.dialect} · ` : '';
        const genreSuffix =
          override.genres && override.genres.length > 0 ? ` + ${override.genres.join(', ')}` : '';
        chip.textContent = `${domain}: ${dialectPrefix}${override.era}${genreSuffix}`;
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = '✕';
        delBtn.title = `Remove profile override for ${domain}`;
        delBtn.style.cssText =
          'border:none;background:transparent;color:inherit;cursor:pointer;padding:0 2px;font-weight:700;';
        delBtn.addEventListener('click', async () => {
          try {
            const res = await sendRuntimeMessage({
              type: 'SET_SITE_PROFILE',
              hostname: domain,
              profile: 'default',
            });
            stateSettings = res.settings;
            renderSettings(stateSettings);
            showStickyToast(`CLEARED SITE PROFILE: ${domain.toUpperCase()} ✓`);
          } catch {
            // ignore
          }
        });
        chip.appendChild(delBtn);
        siteProfilesList.appendChild(chip);
      }
    }
  }

  // Historical Literature Reading & Learning Companion (#133) + Saved Vocabulary Bank
  const rcDensityEl = document.getElementById('pref-reading-density') as HTMLSelectElement | null;
  const rcPageToggle = document.getElementById(
    'pref-reading-page-highlighter',
  ) as HTMLInputElement | null;
  const rcStatusPill = document.getElementById('reading-companion-status-pill');
  if (rcDensityEl) {
    rcDensityEl.value = settings.readingCompanionDensity || 'off';
    rcDensityEl.disabled = settings.examSafeMode;
  }
  if (rcPageToggle) {
    rcPageToggle.checked = Boolean(settings.readingCompanionPageHighlighter) && !settings.examSafeMode;
    rcPageToggle.disabled = settings.examSafeMode;
  }
  if (rcStatusPill) {
    if (settings.examSafeMode) {
      rcStatusPill.className = 'pill amber';
      rcStatusPill.textContent = 'EXAM-SAFE LOCKED';
    } else if (settings.readingCompanionDensity === 'off') {
      rcStatusPill.className = 'pill sky';
      rcStatusPill.textContent = 'OFF · 0 KB';
    } else {
      rcStatusPill.className = 'pill emerald';
      rcStatusPill.textContent = `${settings.readingCompanionDensity.toUpperCase()} · 0 B WAN`;
    }
  }

  const rcSitesList = document.getElementById('reading-sites-list');
  if (rcSitesList) {
    rcSitesList.innerHTML = '';
    const entries = Object.entries(settings.readingCompanionSites || {}).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
    if (entries.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.style.fontSize = '11px';
      empty.textContent = 'No per-site Reading Companion overrides configured.';
      rcSitesList.appendChild(empty);
    } else {
      for (const [domain, enabledOnDomain] of entries) {
        const chip = document.createElement('span');
        chip.className = enabledOnDomain ? 'pill emerald' : 'pill amber';
        chip.style.display = 'inline-flex';
        chip.style.alignItems = 'center';
        chip.style.gap = '6px';
        chip.textContent = `${domain}: ${enabledOnDomain ? 'PAGE ON' : 'PAGE OFF'}`;
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = '✕';
        delBtn.title = `Remove Reading Companion override for ${domain}`;
        delBtn.style.cssText =
          'border:none;background:transparent;color:inherit;cursor:pointer;padding:0 2px;font-weight:700;';
        delBtn.addEventListener('click', async () => {
          try {
            const res = await sendRuntimeMessage({
              type: 'SET_READING_COMPANION_SITE',
              hostname: domain,
              enabled: 'default',
            });
            stateSettings = res.settings;
            renderSettings(stateSettings);
            showStickyToast(`CLEARED READING SITE: ${domain.toUpperCase()} ✓`);
          } catch {
            // ignore
          }
        });
        chip.appendChild(delBtn);
        rcSitesList.appendChild(chip);
      }
    }
  }

  const vocabBank = settings.vocabularyBank || [];
  const vocabCountEl = document.getElementById('vocab-bank-count');
  if (vocabCountEl) {
    vocabCountEl.textContent = `${vocabBank.length} SAVED`;
  }
  const vocabListEl = document.getElementById('vocab-bank-list');
  if (vocabListEl) {
    vocabListEl.innerHTML = '';
    if (vocabBank.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.textContent =
        'No historical words saved yet. Turn on Reading Companion and click "★ Save to Vocabulary Bank" on any period word card.';
      vocabListEl.appendChild(empty);
    } else {
      for (const item of vocabBank) {
        const row = document.createElement('div');
        row.className = 'ledger-row';

        const top = document.createElement('div');
        top.className = 'row';
        const title = document.createElement('strong');
        title.style.fontFamily = 'var(--font-mono)';
        title.textContent = `${item.surfaceWord || item.word} (${item.pos})`;

        const rightWrap = document.createElement('div');
        rightWrap.className = 'row';
        rightWrap.style.gap = '6px';
        const eraChip = document.createElement('span');
        eraChip.className = 'pill sky';
        eraChip.textContent =
          item.era === 'early_modern'
            ? 'EARLY MODERN'
            : item.era === '18th'
              ? '18TH C.'
              : '19TH C.';

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'subbar-util-btn';
        rmBtn.style.height = '24px';
        rmBtn.textContent = '×';
        rmBtn.title = `Remove "${item.word}" from Vocabulary Bank`;
        rmBtn.addEventListener('click', async () => {
          try {
            const res = await sendRuntimeMessage({
              type: 'REMOVE_VOCABULARY_WORD',
              word: item.word,
            });
            stateSettings = res.settings;
            renderSettings(stateSettings);
            showStickyToast(`REMOVED ${item.word.toUpperCase()} ✓`);
          } catch {
            // ignore
          }
        });
        rightWrap.append(eraChip, rmBtn);
        top.append(title, rightWrap);

        const glossDiv = document.createElement('div');
        glossDiv.style.marginTop = '4px';
        glossDiv.textContent = item.gloss;

        const metaDiv = document.createElement('div');
        metaDiv.className = 'muted';
        metaDiv.style.fontSize = '11px';
        metaDiv.style.marginTop = '3px';
        const synPart =
          item.synonyms.length > 0 ? `Modern synonyms: ${item.synonyms.join(', ')} · ` : '';
        metaDiv.textContent = `${synPart}${item.eraNote}`;

        row.append(top, glossDiv, metaDiv);
        vocabListEl.appendChild(row);
      }
    }
  }
  el<HTMLInputElement>('pref-badge').checked = settings.showFloatingBadge;
  el<HTMLInputElement>('appearance-badge').checked = settings.showFloatingBadge;
  el<HTMLSelectElement>('appearance-bar-position').value = settings.floatingBarPosition;
  el<HTMLSelectElement>('appearance-hud-density').value = settings.hudDensity;
  el<HTMLInputElement>('appearance-hud-scale').value = String(settings.hudScale);
  el<HTMLSpanElement>('appearance-hud-scale-val').textContent = `${settings.hudScale}%`;
  el<HTMLInputElement>('appearance-hud-opacity').value = String(settings.hudIdleOpacity);
  el<HTMLSpanElement>('appearance-hud-opacity-val').textContent = `${settings.hudIdleOpacity}%`;
  el<HTMLInputElement>('appearance-hud-transparent').checked = settings.hudTransparentBg;
  el<HTMLInputElement>('appearance-quiet-mode').checked = settings.quietMode;
  el<HTMLInputElement>('appearance-autoskip-compact').checked = settings.autoSkipCompactInputs;
  updateLiveHudPreview(settings);

  // Per-site dragged HUD position overrides
  const sitePosRow = document.getElementById('site-bar-positions-row');
  const sitePosList = document.getElementById('site-bar-positions-list');
  if (sitePosRow && sitePosList) {
    const entries = Object.entries(settings.siteBarPositions || {});
    sitePosRow.style.display = entries.length > 0 ? 'flex' : 'none';
    sitePosList.innerHTML = '';
    for (const [domain, pos] of entries.sort((a, b) => a[0].localeCompare(b[0]))) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = `${domain} · ${pos}`;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.title = `Reset ${domain} back to global default`;
      rm.addEventListener('click', async () => {
        try {
          const nextPositions = { ...(stateSettings.siteBarPositions || {}) };
          delete nextPositions[domain];
          const res = await sendRuntimeMessage({
            type: 'UPDATE_SETTINGS',
            settings: { siteBarPositions: nextPositions },
          });
          stateSettings = res.settings;
          renderSettings(stateSettings);
          showStickyToast(`RESET ${domain.toUpperCase()} HUD ✓`);
        } catch {
          // ignore
        }
      });
      chip.appendChild(rm);
      sitePosList.appendChild(chip);
    }
  }
  el<HTMLButtonElement>('appearance-mode-fast').className =
    settings.mode === 'fast' ? 'active' : '';
  el<HTMLButtonElement>('appearance-mode-tutor').className =
    settings.mode === 'tutor' ? 'active tutor' : '';
  el<HTMLSelectElement>('pref-site-mode').value = settings.siteFilterMode;
  el<HTMLInputElement>('pref-code-switch').checked = settings.codeSwitchingShield;
  el<HTMLInputElement>('pref-live-slang').checked = settings.liveSlangLookup;
  el<HTMLInputElement>('pref-slang-sfw').checked = settings.slangSfwFilter;
  el<HTMLInputElement>('pref-anti-slop').checked = settings.antiAiSlop;
  el<HTMLInputElement>('pref-dblclick-thesaurus').checked = settings.doubleClickThesaurus;
  el<HTMLInputElement>('pref-tone-radar').checked = settings.showToneRadar;
  const dnaBurstiness = settings.voiceDna.burstinessScore ?? 72;
  el<HTMLSpanElement>('voice-dna-tag').textContent =
    `${settings.voiceDna.styleTag.toUpperCase()} · HUMANITY ${dnaBurstiness}`;
  el<HTMLElement>('voice-dna-stats').textContent =
    settings.voiceDna.samplesAnalyzed > 0
      ? `Local Voice DNA (${settings.voiceDna.samplesAnalyzed} samples) · ~${settings.voiceDna.avgSentenceWords} words/sentence · ${Math.round(settings.voiceDna.contractionRatio * 100)}% contractions · Burstiness ${dnaBurstiness}/100`
      : 'Local Voice DNA: learns your natural cadence & sentence burstiness automatically as you accept fixes (0 samples yet)';

  // Opt-In Multilingual Language Packs (es / fr / de)
  const mlList = el<HTMLDivElement>('multilingual-packs-list');
  const activeLangs = new Set<MultilingualOptInId>(settings.enabledLanguages ?? []);
  const mlCount = el<HTMLSpanElement>('multilingual-pack-count');
  if (mlCount) mlCount.textContent = `${activeLangs.size} OPT-IN`;
  if (mlList) {
    mlList.innerHTML = '';
    for (const meta of MULTILINGUAL_PACK_CATALOG) {
      const row = document.createElement('div');
      row.className = 'setting-row';
      const info = document.createElement('div');
      const titleWrap = document.createElement('div');
      titleWrap.style.display = 'flex';
      titleWrap.style.alignItems = 'center';
      titleWrap.style.gap = '8px';
      const strong = document.createElement('strong');
      strong.textContent = `${meta.name} (${meta.nativeName})`;
      const codePill = document.createElement('span');
      codePill.className = 'pill sky';
      codePill.textContent = meta.code.toUpperCase();
      titleWrap.append(strong, codePill);
      const sub = document.createElement('div');
      sub.className = 'muted';
      sub.textContent = meta.tagline;
      info.append(titleWrap, sub);

      const toggleLbl = document.createElement('label');
      toggleLbl.className = 'toggle';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = activeLangs.has(meta.code);
      cb.addEventListener('change', async () => {
        const next = new Set(stateSettings.enabledLanguages ?? []);
        if (cb.checked) next.add(meta.code);
        else next.delete(meta.code);
        try {
          const res = await sendRuntimeMessage({
            type: 'UPDATE_SETTINGS',
            settings: { enabledLanguages: Array.from(next) },
          });
          stateSettings = res.settings;
          renderSettings(stateSettings);
          showStickyToast(`${meta.name.toUpperCase()} PACK ${cb.checked ? 'ON' : 'OFF'} ✓`);
        } catch {
          // ignore
        }
      });
      toggleLbl.append(cb, document.createElement('span'));
      row.append(info, toggleLbl);
      mlList.appendChild(row);
    }
  }

  // Living Language Dictionary Packs
  const packsList = el<HTMLDivElement>('lexicon-packs-list');
  const activePacks = new Set<LexiconPackId>(settings.enabledLexiconPacks);
  el<HTMLSpanElement>('lexicon-pack-count').textContent = `${activePacks.size} ACTIVE`;
  packsList.innerHTML = '';
  for (const pack of LEXICON_PACKS) {
    const row = document.createElement('div');
    row.className = 'setting-row';

    const info = document.createElement('div');
    const titleWrap = document.createElement('div');
    titleWrap.style.display = 'flex';
    titleWrap.style.alignItems = 'center';
    titleWrap.style.gap = '8px';

    const strong = document.createElement('strong');
    strong.textContent = pack.name;
    const countPill = document.createElement('span');
    countPill.className = 'pill sky';
    countPill.textContent = `${pack.words.length} WORDS`;
    titleWrap.append(strong, countPill);

    const sub = document.createElement('div');
    sub.className = 'muted';
    sub.textContent = pack.tagline;
    info.append(titleWrap, sub);

    const toggleLbl = document.createElement('label');
    toggleLbl.className = 'toggle';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = activePacks.has(pack.id);
    cb.addEventListener('change', async () => {
      const next = new Set(stateSettings.enabledLexiconPacks);
      if (cb.checked) next.add(pack.id);
      else next.delete(pack.id);
      try {
        const res = await sendRuntimeMessage({
          type: 'UPDATE_SETTINGS',
          settings: { enabledLexiconPacks: Array.from(next) },
        });
        stateSettings = res.settings;
        renderSettings(stateSettings);
        showStickyToast(`${pack.name.toUpperCase()} ${cb.checked ? 'ON' : 'OFF'} ✓`);
      } catch {
        // ignore
      }
    });
    const knob = document.createElement('span');
    toggleLbl.append(cb, knob);

    row.append(info, toggleLbl);
    packsList.appendChild(row);
  }

  // Local Slash Snippets
  const snippetsList = el<HTMLDivElement>('snippets-list');
  const activeSnipCount = settings.snippets.filter((s) => s.enabled).length;
  el<HTMLSpanElement>('snippets-count').textContent = `${activeSnipCount} ACTIVE`;
  snippetsList.innerHTML = '';
  if (settings.snippets.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = 'No snippets yet. Add a trigger like /sig or /zoom above.';
    snippetsList.appendChild(empty);
  } else {
    for (const snip of settings.snippets) {
      const row = document.createElement('div');
      row.className = 'setting-row';
      const left = document.createElement('div');
      const trig = document.createElement('strong');
      trig.style.fontFamily = 'var(--font-mono)';
      trig.style.color = 'var(--accent)';
      trig.textContent = snip.trigger;
      const body = document.createElement('div');
      body.className = 'muted';
      body.textContent = snip.body.slice(0, 90);
      left.append(trig, body);

      const right = document.createElement('div');
      right.className = 'row';
      right.style.gap = '8px';
      const toggleLbl = document.createElement('label');
      toggleLbl.className = 'toggle';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = snip.enabled;
      cb.addEventListener('change', async () => {
        const updated: SnippetEntry[] = stateSettings.snippets.map((s) =>
          s.id === snip.id ? { ...s, enabled: cb.checked } : s,
        );
        const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { snippets: updated } });
        stateSettings = res.settings;
        renderSettings(stateSettings);
      });
      toggleLbl.append(cb, document.createElement('span'));

      const delBtn = document.createElement('button');
      delBtn.className = 'subbar-util-btn';
      delBtn.style.height = '26px';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', async () => {
        const updated = stateSettings.snippets.filter((s) => s.id !== snip.id);
        const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { snippets: updated } });
        stateSettings = res.settings;
        renderSettings(stateSettings);
        showStickyToast('SNIPPET REMOVED ✓');
      });
      right.append(toggleLbl, delBtn);
      row.append(left, right);
      snippetsList.appendChild(row);
    }
  }

  // 1-Click Curated Preset Gallery (100% bundled offline)
  const galleryList = el<HTMLDivElement>('cartridge-gallery-list');
  if (galleryList) {
    galleryList.innerHTML = '';
    const installedIds = new Set(settings.styleCartridges.map((c) => c.id));
    for (const preset of CURATED_STYLE_CARTRIDGES) {
      const installed = installedIds.has(preset.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = installed ? 'pill emerald' : 'subbar-util-btn';
      btn.style.height = '26px';
      btn.style.cursor = 'pointer';
      btn.title = `${preset.description} (${preset.exactCasingTerms.length} casing · ${preset.termReplacements.length} terms · ${preset.dictionaryWords.length} words)`;
      btn.textContent = installed ? `✓ ${preset.name}` : `+ ${preset.name}`;
      btn.addEventListener('click', async () => {
        try {
          const next = installed
            ? stateSettings.styleCartridges.filter((c) => c.id !== preset.id)
            : [
                ...stateSettings.styleCartridges.filter((c) => c.id !== preset.id),
                {
                  ...preset,
                  dictionaryWords: [...preset.dictionaryWords],
                  exactCasingTerms: [...preset.exactCasingTerms],
                  termReplacements: preset.termReplacements.map((r) => ({ ...r })),
                },
              ];
          const res = await sendRuntimeMessage({
            type: 'UPDATE_SETTINGS',
            settings: { styleCartridges: next },
          });
          stateSettings = res.settings;
          renderSettings(stateSettings);
          showStickyToast(
            installed
              ? `REMOVED ${preset.name.toUpperCase()} ✓`
              : `LOADED ${preset.name.toUpperCase()} ✓`,
          );
        } catch {
          // ignore
        }
      });
      galleryList.appendChild(btn);
    }
  }

  // Portable Style Cartridges
  const cartList = el<HTMLDivElement>('cartridges-list');
  cartList.innerHTML = '';
  if (settings.styleCartridges.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = 'No style cartridges loaded. Import a .aim-pack.json or click + Starter Pack.';
    cartList.appendChild(empty);
  } else {
    for (const pack of settings.styleCartridges) {
      const row = document.createElement('div');
      row.className = 'setting-row';
      const left = document.createElement('div');
      const nameEl = document.createElement('strong');
      nameEl.textContent = pack.name;
      const meta = document.createElement('div');
      meta.className = 'muted';
      const macroCount = pack.macros?.length ?? 0;
      meta.textContent = `${pack.exactCasingTerms.length} casing · ${pack.termReplacements.length} terms · ${pack.dictionaryWords.length} words${macroCount > 0 ? ` · ${macroCount} macros` : ''}`;
      left.append(nameEl, meta);

      const right = document.createElement('div');
      right.className = 'row';
      right.style.gap = '6px';
      const expBtn = document.createElement('button');
      expBtn.className = 'subbar-util-btn';
      expBtn.style.height = '26px';
      expBtn.textContent = 'EXPORT';
      expBtn.addEventListener('click', () => {
        const blob = new Blob([exportStyleCartridgeJson(pack)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${pack.id}.aim-pack.json`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      });

      const toggleLbl = document.createElement('label');
      toggleLbl.className = 'toggle';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = pack.enabled;
      cb.addEventListener('change', async () => {
        const updated: AimStyleCartridge[] = stateSettings.styleCartridges.map((c) =>
          c.id === pack.id ? { ...c, enabled: cb.checked } : c,
        );
        const res = await sendRuntimeMessage({
          type: 'UPDATE_SETTINGS',
          settings: { styleCartridges: updated },
        });
        stateSettings = res.settings;
        renderSettings(stateSettings);
      });
      toggleLbl.append(cb, document.createElement('span'));

      const delBtn = document.createElement('button');
      delBtn.className = 'subbar-util-btn';
      delBtn.style.height = '26px';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', async () => {
        const updated = stateSettings.styleCartridges.filter((c) => c.id !== pack.id);
        const res = await sendRuntimeMessage({
          type: 'UPDATE_SETTINGS',
          settings: { styleCartridges: updated },
        });
        stateSettings = res.settings;
        renderSettings(stateSettings);
        showStickyToast('CARTRIDGE REMOVED ✓');
      });
      right.append(expBtn, toggleLbl, delBtn);
      row.append(left, right);
      cartList.appendChild(row);
    }
  }

  // Dictionary chips
  const dictList = el<HTMLDivElement>('dict-list');
  dictList.innerHTML = '';
  if (settings.personalDictionary.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = 'No custom words added yet.';
    dictList.appendChild(empty);
  } else {
    for (const word of settings.personalDictionary) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = word;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        try {
          const res = await sendRuntimeMessage({ type: 'REMOVE_FROM_DICTIONARY', word });
          stateSettings = res.settings;
          renderSettings(stateSettings);
          showStickyToast('WORD REMOVED ✓');
        } catch {
          // ignore
        }
      });
      chip.appendChild(rm);
      dictList.appendChild(chip);
    }
  }

  // Personal Typo Memory & Adaptive Profile stats + chips
  const profileStatsEl = document.getElementById('personal-profile-stats');
  if (profileStatsEl) {
    const fixCount = Object.keys(settings.personalReplacements || {}).length;
    const boostCount = Object.keys(settings.suggestionBoosts || {}).length;
    const missCount = (settings.missLog || []).length;
    profileStatsEl.textContent = `${settings.personalDictionary.length} dictionary words · ${fixCount} custom fixes · ${boostCount} boosted pairs · ${missCount} logged misses`;
  }

  const personalFixesList = document.getElementById('personal-fixes-list');
  if (personalFixesList) {
    personalFixesList.innerHTML = '';
    const entries = Object.entries(settings.personalReplacements || {});
    if (entries.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.textContent =
        'No custom typo fixes taught yet. Click "Wrong / Type my own fix" on any red underline or import a local Profile JSON.';
      personalFixesList.appendChild(empty);
    } else {
      for (const [from, to] of entries.sort((a, b) => a[0].localeCompare(b[0]))) {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = `${from} → ${to}`;
        const rm = document.createElement('button');
        rm.textContent = '×';
        rm.addEventListener('click', async () => {
          try {
            const res = await sendRuntimeMessage({
              type: 'REMOVE_PERSONAL_REPLACEMENT',
              problemText: from,
            });
            stateSettings = res.settings;
            renderSettings(stateSettings);
            showStickyToast('CUSTOM FIX REMOVED ✓');
          } catch {
            // ignore
          }
        });
        chip.appendChild(rm);
        personalFixesList.appendChild(chip);
      }
    }
  }

  // Domain list chips (textContent only — zero innerHTML interpolation)
  const domains =
    settings.siteFilterMode === 'allowlist' ? settings.allowedDomains : settings.blockedDomains;
  const domainList = el<HTMLDivElement>('domain-list');
  domainList.innerHTML = '';
  if (domains.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = `No ${settings.siteFilterMode} domains configured.`;
    domainList.appendChild(empty);
  } else {
    for (const domain of domains) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = domain;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        try {
          const updated = domains.filter((d) => d !== domain);
          const patch =
            settings.siteFilterMode === 'allowlist'
              ? { allowedDomains: updated }
              : { blockedDomains: updated };
          const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: patch });
          stateSettings = res.settings;
          renderSettings(stateSettings);
          showStickyToast('SITE LIST UPDATED ✓');
        } catch {
          // ignore
        }
      });
      chip.appendChild(rm);
      domainList.appendChild(chip);
    }
  }

  // Data Sovereignty & Voluntary Zero-PII Anonymous Typo Sharing
  const anonCountEl = document.getElementById('anon-contrib-count');
  const anonListEl = document.getElementById('anon-contrib-list');
  if (anonCountEl && anonListEl) {
    const contrib = buildAnonymousTypoContribution(settings, stateLedger);
    const includedCount = contrib.pairs.filter(
      (p) => !excludedAnonPairs.has(`${p.typo}=>${p.fix}`),
    ).length;
    anonCountEl.textContent = `${includedCount} SAFE PAIR${includedCount === 1 ? '' : 'S'}`;
    anonListEl.innerHTML = '';
    if (contrib.pairs.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.textContent =
        'No generic lowercase typo pairs logged yet. As you fix typos locally, strictly scrubbed lowercase pairs will appear here for optional review.';
      anonListEl.appendChild(empty);
    } else {
      for (const pair of contrib.pairs.slice(0, 40)) {
        const key = `${pair.typo}=>${pair.fix}`;
        const lbl = document.createElement('label');
        lbl.className = 'chip';
        lbl.style.cursor = 'pointer';
        lbl.style.display = 'inline-flex';
        lbl.style.alignItems = 'center';
        lbl.style.gap = '6px';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !excludedAnonPairs.has(key);
        cb.style.width = '13px';
        cb.style.height = '13px';
        cb.addEventListener('change', () => {
          if (cb.checked) excludedAnonPairs.delete(key);
          else excludedAnonPairs.add(key);
          const nextCount = buildAnonymousTypoContribution(
            stateSettings,
            stateLedger,
          ).pairs.filter((p) => !excludedAnonPairs.has(`${p.typo}=>${p.fix}`)).length;
          anonCountEl.textContent = `${nextCount} SAFE PAIR${nextCount === 1 ? '' : 'S'}`;
        });
        const txt = document.createElement('span');
        txt.textContent = `${pair.typo} → ${pair.fix} (${pair.count}×)`;
        lbl.append(cb, txt);
        anonListEl.appendChild(lbl);
      }
    }
  }

  // Reported Issues Queue (Local Only · 0 B WAN)
  const reports = settings.issueReports || [];
  const reportsCountEl = document.getElementById('issue-reports-count');
  if (reportsCountEl) {
    reportsCountEl.textContent = `${reports.length} REPORT${reports.length === 1 ? '' : 'S'}`;
  }
  const reportsList = document.getElementById('issue-reports-list');
  if (reportsList) {
    reportsList.innerHTML = '';
    if (reports.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.textContent =
        'No issues reported yet. Click "⚑ Report Issue" on any underline popup to log a wrong span, bad suggestion, or false positive locally.';
      reportsList.appendChild(empty);
    } else {
      for (const rep of [...reports].reverse()) {
        const row = document.createElement('div');
        row.className = 'ledger-row';

        const top = document.createElement('div');
        top.className = 'row';
        const title = document.createElement('strong');
        title.style.fontFamily = 'var(--font-mono)';
        title.textContent = `"${rep.problemText}" · ${rep.ruleId} (${rep.category})`;

        const rightBtns = document.createElement('div');
        rightBtns.className = 'row';
        rightBtns.style.gap = '6px';

        const ghBtn = document.createElement('button');
        ghBtn.type = 'button';
        ghBtn.className = 'subbar-util-btn';
        ghBtn.style.height = '24px';
        ghBtn.textContent = 'GITHUB';
        ghBtn.title = 'Open pre-filled GitHub issue in a new tab (manual submit)';
        ghBtn.addEventListener('click', () => {
          const issueTitle = `[Report] ${rep.ruleId}: "${rep.problemText}"${rep.expectedFix ? ` -> "${rep.expectedFix}"` : ''}`
            .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
            .replace(/[\r\n]+/g, ' ')
            .replace(/(^|[^A-Za-z0-9_])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/g, '$1@\u200B$2')
            .replace(/\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)\b/g, '$1/\u200B$2#\u200B$3')
            .trim();
          const issueBody = formatIssueReportsMarkdown([rep]);
          const url = `https://github.com/BrianV1981/aim-grammar/issues/new?title=${encodeURIComponent(issueTitle)}&body=${encodeURIComponent(issueBody)}`;
          window.open(url, '_blank', 'noopener,noreferrer');
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'subbar-util-btn';
        delBtn.style.height = '24px';
        delBtn.textContent = '×';
        delBtn.title = 'Remove this report';
        delBtn.addEventListener('click', async () => {
          try {
            const res = await sendRuntimeMessage({ type: 'DELETE_ISSUE_REPORT', id: rep.id });
            stateSettings = res.settings;
            renderSettings(stateSettings);
            showStickyToast('REPORT REMOVED ✓');
          } catch {
            // ignore
          }
        });

        rightBtns.append(ghBtn, delBtn);
        top.append(title, rightBtns);
        row.appendChild(top);

        if (rep.contextSentence) {
          const ctx = document.createElement('div');
          ctx.className = 'muted';
          ctx.style.fontFamily = 'var(--font-mono)';
          ctx.style.marginTop = '4px';
          ctx.textContent = `Context: "${rep.contextSentence}"`;
          row.appendChild(ctx);
        }
        if (rep.expectedFix || rep.note) {
          const detail = document.createElement('div');
          detail.style.marginTop = '4px';
          detail.style.fontSize = '12px';
          detail.textContent = `${rep.expectedFix ? `Expected: "${rep.expectedFix}"` : ''}${rep.expectedFix && rep.note ? ' · ' : ''}${rep.note ? `Note: ${rep.note}` : ''}`;
          row.appendChild(detail);
        }
        const meta = document.createElement('div');
        meta.className = 'muted';
        meta.style.fontSize = '10.5px';
        meta.style.marginTop = '3px';
        const sugg = rep.suggestionsShown.length > 0 ? rep.suggestionsShown.join(', ') : '(none)';
        meta.textContent = `Suggestions shown: ${sugg} · ${new Date(rep.timestamp).toLocaleString()}${rep.hostname ? ` · ${rep.hostname}` : ''}`;
        row.appendChild(meta);

        reportsList.appendChild(row);
      }
    }
  }

  // Disabled rules chips
  const rulesList = el<HTMLDivElement>('disabled-rules-list');
  rulesList.innerHTML = '';
  if (settings.disabledRules.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = 'All grammar rules are active.';
    rulesList.appendChild(empty);
  } else {
    for (const ruleId of settings.disabledRules) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = ruleId;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        try {
          const res = await sendRuntimeMessage({
            type: 'UPDATE_SETTINGS',
            settings: { disabledRules: settings.disabledRules.filter((r) => r !== ruleId) },
          });
          stateSettings = res.settings;
          renderSettings(stateSettings);
          showStickyToast('RULE RE-ENABLED ✓');
        } catch {
          // ignore
        }
      });
      chip.appendChild(rm);
      rulesList.appendChild(chip);
    }
  }
}

async function ensureCustomOriginPermission(baseUrl: string): Promise<void> {
  if (!baseUrl.trim()) return;
  try {
    const parsed = new URL(baseUrl.trim());
    const originPattern = `${parsed.origin}/*`;
    if (chrome.permissions?.contains && chrome.permissions?.request) {
      const has = await chrome.permissions.contains({ origins: [originPattern] });
      if (!has) {
        await chrome.permissions.request({ origins: [originPattern] });
      }
    }
  } catch {
    // Ignore invalid URLs or dismissed prompts; server call will surface error cleanly
  }
}

function activateTab(tabName: string): void {
  const valid: DashboardTab =
    tabName === 'appearance' ||
    tabName === 'tutor' ||
    tabName === 'ai' ||
    tabName === 'prefs' ||
    tabName === 'guide'
      ? tabName
      : 'appearance';

  document.querySelectorAll<HTMLButtonElement>('.settings-rail-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === valid);
  });
  document.querySelectorAll<HTMLElement>('.panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${valid}`);
  });
  el<HTMLSpanElement>('active-crumb').textContent = `/ ${TAB_LABELS[valid]}`;
  el<HTMLElement>('main-scroll').scrollTop = 0;
}

function setupSettingsSearch(): void {
  const input = el<HTMLInputElement>('settings-search');
  const clearBtn = el<HTMLButtonElement>('settings-search-clear');
  const resultsEl = el<HTMLDivElement>('settings-search-results');
  const navEl = el<HTMLElement>('settings-rail-nav');

  const renderSearch = () => {
    const q = input.value.trim().toLowerCase();
    clearBtn.classList.toggle('visible', q.length > 0);
    if (!q) {
      resultsEl.style.display = 'none';
      navEl.style.display = 'flex';
      return;
    }

    navEl.style.display = 'none';
    resultsEl.style.display = 'flex';
    resultsEl.innerHTML = '';

    const hits = SETTINGS_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.keywords.includes(q) ||
        TAB_LABELS[item.tab].toLowerCase().includes(q),
    );

    if (hits.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.style.padding = '12px 10px';
      empty.textContent = 'No matching settings';
      resultsEl.appendChild(empty);
      return;
    }

    for (const hit of hits) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'settings-rail-hit';

      const title = document.createElement('span');
      title.className = 'settings-rail-hit-title';
      title.textContent = hit.title;

      const sec = document.createElement('span');
      sec.className = 'settings-rail-hit-sec';
      sec.textContent = TAB_LABELS[hit.tab];

      btn.append(title, sec);
      btn.addEventListener('click', () => {
        input.value = '';
        renderSearch();
        activateTab(hit.tab);
        history.replaceState(null, '', `#${hit.tab}`);

        window.setTimeout(() => {
          const card = document.querySelector<HTMLElement>(`[data-setting-card="${hit.id}"]`);
          if (!card) return;
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          document
            .querySelectorAll<HTMLElement>('[data-setting-card][data-flash="1"]')
            .forEach((c) => c.removeAttribute('data-flash'));
          card.setAttribute('data-flash', '1');
          if (flashTimer !== null) window.clearTimeout(flashTimer);
          flashTimer = window.setTimeout(() => {
            card.removeAttribute('data-flash');
            flashTimer = null;
          }, 2000);
        }, 40);
      });
      resultsEl.appendChild(btn);
    }
  };

  input.addEventListener('input', renderSearch);
  clearBtn.addEventListener('click', () => {
    input.value = '';
    renderSearch();
    input.focus();
  });
}

interface GuideSandboxSegment {
  text: string;
  kind?: 'err' | 'warn' | 'info' | 'code';
  replacement?: string;
  rule?: string;
  tip?: string;
}

interface GuideSandboxScenario {
  id: string;
  badge: string;
  summary: string;
  receiptNote: string;
  segments: readonly GuideSandboxSegment[];
}

const GUIDE_SANDBOX_SCENARIOS: readonly GuideSandboxScenario[] = [
  {
    id: 'messy',
    badge: 'TIER 0 · 0 B WAN',
    summary: '3 deterministic fixes (stray semicolon, merged word, context typo)',
    receiptNote: 'Fixed 3 issues locally in <5 ms: comp;laints → complaints, Thankyou → Thank you, should of → should have.',
    segments: [
      { text: 'We received zero ' },
      { text: 'comp;laints', kind: 'err', replacement: 'complaints', rule: 'StraySemicolon', tip: 'Heals accidental mid-word semicolons without mangling code.' },
      { text: ' after the launch! ' },
      { text: 'Thankyou', kind: 'err', replacement: 'Thank you', rule: 'MergedWords', tip: 'Edit-distance-guarded word splitter restores missing spaces.' },
      { text: ' — we ' },
      { text: 'should of', kind: 'warn', replacement: 'should have', rule: 'ContextGrammar', tip: 'Catches common spoken grammar slips deterministically offline.' },
      { text: ' shipped this sooner.' },
    ],
  },
  {
    id: 'code',
    badge: 'SYNTAX MASKING · 0 FPs',
    summary: '2 prose fixes · 3 technical tokens protected (0% code corruption)',
    receiptNote: 'Fixed 2 prose typos (teh → the, deploymnet → deployment) while masking kubectl, --dry-run=client, and fetchUserData untouched.',
    segments: [
      { text: 'Run ' },
      { text: 'kubectl apply --dry-run=client', kind: 'code' },
      { text: ' before ' },
      { text: 'teh', kind: 'err', replacement: 'the', rule: 'SpellCheck', tip: '4-token contextual LM reranker fixes fast-typing transpositions.' },
      { text: ' ' },
      { text: 'deploymnet', kind: 'err', replacement: 'deployment', rule: 'SpellCheck', tip: 'Fixes prose typos right next to code spans.' },
      { text: ' of ' },
      { text: 'fetchUserData()', kind: 'code' },
      { text: '.' },
    ],
  },
  {
    id: 'slop',
    badge: 'CADENCE 68/100 · HUMAN',
    summary: '2 AI-slop clichés flagged · Burstiness & Humanity Cadence scored offline',
    receiptNote: 'Replaced 2 robotic clichés (delve into → explore, seamlessly integrate → connect cleanly) — Cadence boosted from 42 → 79/100.',
    segments: [
      { text: 'Let us ' },
      { text: 'delve into', kind: 'info', replacement: 'explore', rule: 'AntiAiSlop', tip: 'Flags overused LLM filler phrases and suggests crisp human verbs.' },
      { text: ' how local plugins ' },
      { text: 'seamlessly integrate', kind: 'info', replacement: 'connect cleanly', rule: 'AntiAiSlop', tip: 'Keeps prose direct, grounded, and natural.' },
      { text: ' without cloud keylogging.' },
    ],
  },
  {
    id: 'exam',
    badge: 'VERIFIED_ZERO_AI · SHA-256',
    summary: 'Exam-Safe Lock active · 2 deterministic Tier 0 spelling fixes logged',
    receiptNote: 'Receipt Verdict: VERIFIED_ZERO_AI · Generative Rewrites: 0 · External Bytes: 0 B · Deterministic Fixes: 2 (shoudl → should, evidance → evidence).',
    segments: [
      { text: 'The primary thesis ' },
      { text: 'shoudl', kind: 'err', replacement: 'should', rule: 'SpellCheck', tip: 'Allowed under Exam-Safe Lock (deterministic Tier 0 spelling only).' },
      { text: ' cite empirical ' },
      { text: 'evidance', kind: 'err', replacement: 'evidence', rule: 'SpellCheck', tip: 'Recorded in your exportable SHA-256 Human-Authorship Receipt.' },
      { text: ' from the 1968 study.' },
    ],
  },
  {
    id: 'es',
    badge: 'LAZY PACK · ES · 0 B',
    summary: '3 Spanish offline fixes via assets/lang/es.json (honored by Alt+Shift+A)',
    receiptNote: 'Fixed 3 Spanish issues offline: informacion → información, tambien → también, porfavor → por favor.',
    segments: [
      { text: 'Hola, necesito ' },
      { text: 'informacion', kind: 'err', replacement: 'información', rule: 'SpanishAccents', tip: 'Restores missing Spanish diacritics offline.' },
      { text: ' rápida y ' },
      { text: 'tambien', kind: 'err', replacement: 'también', rule: 'SpanishAccents', tip: 'Zero English bundle bloat; lazy-loaded only when enabled.' },
      { text: ' revisa el reporte ' },
      { text: 'porfavor', kind: 'warn', replacement: 'por favor', rule: 'SpanishSpacing', tip: 'Fixes common Spanish spacing & contraction slips (a el → al).' },
      { text: '.' },
    ],
  },
];

function setupUserGuidePanel(): void {
  const tabsWrap = document.getElementById('guide-sandbox-tabs');
  const textEl = document.getElementById('guide-sandbox-text');
  const statusEl = document.getElementById('guide-sandbox-status');
  const badgeEl = document.getElementById('guide-sandbox-badge');
  const receiptEl = document.getElementById('guide-sandbox-receipt');
  const fixBtn = document.getElementById('guide-sandbox-fix') as HTMLButtonElement | null;
  const resetBtn = document.getElementById('guide-sandbox-reset') as HTMLButtonElement | null;

  document.querySelectorAll<HTMLButtonElement>('[data-jump-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.jumpTab;
      if (target) {
        activateTab(target);
        history.replaceState(null, '', `#${target}`);
      }
    });
  });

  if (!tabsWrap || !textEl || !statusEl || !badgeEl || !receiptEl || !fixBtn || !resetBtn) return;

  let activeId = GUIDE_SANDBOX_SCENARIOS[0].id;
  let fixedIndices = new Set<number>();
  let selectedTip = '';

  const renderSandbox = () => {
    const scenario =
      GUIDE_SANDBOX_SCENARIOS.find((s) => s.id === activeId) ?? GUIDE_SANDBOX_SCENARIOS[0];
    badgeEl.textContent = scenario.badge;

    tabsWrap.querySelectorAll<HTMLButtonElement>('[data-guide-scenario]').forEach((b) => {
      b.classList.toggle('active', b.dataset.guideScenario === scenario.id);
    });

    textEl.replaceChildren();
    let remaining = 0;
    scenario.segments.forEach((seg, idx) => {
      if (!seg.kind) {
        textEl.appendChild(document.createTextNode(seg.text));
        return;
      }
      if (seg.kind === 'code') {
        const codeSpan = document.createElement('span');
        codeSpan.className = 'guide-tok-code';
        codeSpan.title = 'Protected by Syntax Masking (0% false positives)';
        codeSpan.textContent = seg.text;
        textEl.appendChild(codeSpan);
        return;
      }
      if (fixedIndices.has(idx) && seg.replacement) {
        const fixedSpan = document.createElement('strong');
        fixedSpan.style.color = 'var(--ok-text)';
        fixedSpan.textContent = seg.replacement;
        textEl.appendChild(fixedSpan);
        return;
      }
      remaining += 1;
      const tok = document.createElement('span');
      tok.className = `guide-tok-${seg.kind}`;
      tok.title = `${seg.rule ?? 'Rule'}: click to apply "${seg.replacement ?? seg.text}"`;
      tok.textContent = seg.text;
      tok.addEventListener('click', () => {
        fixedIndices.add(idx);
        selectedTip = `${seg.rule ?? 'Rule'}: "${seg.text}" → "${seg.replacement ?? seg.text}" — ${seg.tip ?? ''}`;
        renderSandbox();
      });
      textEl.appendChild(tok);
    });

    statusEl.textContent = remaining === 0 ? 'All issues resolved · 0 B external' : scenario.summary;
    fixBtn.disabled = remaining === 0;
    fixBtn.textContent = remaining === 0 ? 'ALL FIXED ✓' : `FIX SAFE (${remaining})`;

    if (remaining === 0) {
      receiptEl.textContent = scenario.receiptNote;
      receiptEl.classList.add('visible');
    } else if (selectedTip) {
      receiptEl.textContent = selectedTip;
      receiptEl.classList.add('visible');
    } else {
      receiptEl.textContent = '';
      receiptEl.classList.remove('visible');
    }
  };

  tabsWrap.querySelectorAll<HTMLButtonElement>('[data-guide-scenario]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeId = btn.dataset.guideScenario || GUIDE_SANDBOX_SCENARIOS[0].id;
      fixedIndices = new Set<number>();
      selectedTip = '';
      renderSandbox();
    });
  });

  fixBtn.addEventListener('click', () => {
    const scenario =
      GUIDE_SANDBOX_SCENARIOS.find((s) => s.id === activeId) ?? GUIDE_SANDBOX_SCENARIOS[0];
    scenario.segments.forEach((seg, idx) => {
      if (seg.kind && seg.kind !== 'code' && seg.replacement) {
        fixedIndices.add(idx);
      }
    });
    selectedTip = '';
    renderSandbox();
  });

  resetBtn.addEventListener('click', () => {
    fixedIndices = new Set<number>();
    selectedTip = '';
    renderSandbox();
  });

  renderSandbox();
}

async function init(): Promise<void> {
  const verEl = document.getElementById('dashboard-version');
  if (verEl) {
    verEl.textContent = `v${chrome.runtime.getManifest().version}`;
  }

  document.querySelectorAll<HTMLButtonElement>('.settings-rail-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab || 'appearance';
      activateTab(tab);
      history.replaceState(null, '', `#${tab}`);
    });
  });

  setupSettingsSearch();
  setupUserGuidePanel();
  attachGlobalStandaloneButtonScrambles(document);
  attachElementScramble(document.getElementById('hero-slogan-grad'));
  attachElementScramble(document.getElementById('brand-wordmark'));

  if (window.location.hash) {
    activateTab(window.location.hash.replace(/^#/, ''));
  } else {
    activateTab('appearance');
  }
  window.addEventListener('hashchange', () => {
    activateTab(window.location.hash.replace(/^#/, ''));
  });

  try {
    const [state, drillRes, localStatusRes, privacyRes, examRes] = await Promise.all([
      sendRuntimeMessage({ type: 'GET_STATE' }),
      sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 }),
      sendRuntimeMessage({ type: 'GET_LOCAL_MODEL_STATUS' }),
      sendRuntimeMessage({ type: 'GET_PRIVACY_AUDIT' }),
      sendRuntimeMessage({ type: 'GET_EXAM_RECEIPT' }),
    ]);

    stateSettings = state.settings;
    stateLedger = state.ledger;
    drills = drillRes.drills;

    renderSettings(stateSettings);
    renderLocalModelStatus(localStatusRes.status);
    renderLedger(stateLedger);
    renderDrill();
    renderPrivacyAudit(privacyRes.audit);
    renderExamReceiptStatus(examRes.receipt);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setAiStatus(`Failed to load extension state: ${msg}`, false);
    showStickyToast('LOAD ERROR');
  }

  chrome.runtime.onMessage.addListener((msg: { type?: string; status?: LocalModelStatus }) => {
    if (msg?.type === 'OFFSCREEN_MODEL_STATUS' && msg.status) {
      renderLocalModelStatus(msg.status);
    }
  });

  // Live-sync settings (e.g., color theme or mode toggled from Popup while Dashboard is open)
  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    const next = changes.aim_grammar_settings_v1?.newValue as UserSettings | undefined;
    if (next && typeof next === 'object') {
      stateSettings = next;
      renderSettings(stateSettings);
    }
  });

  // Appearance HUD quick controls (synced with Prefs tab)
  el<HTMLInputElement>('appearance-badge').addEventListener('change', async (e) => {
    try {
      const showFloatingBadge = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { showFloatingBadge },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(showFloatingBadge ? 'FLOATING PILL ON ✓' : 'FLOATING PILL HIDDEN ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('appearance-bar-position').addEventListener('change', async (e) => {
    try {
      const floatingBarPosition = (e.target as HTMLSelectElement).value as FloatingBarPosition;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { floatingBarPosition },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`PILL POSITION: ${floatingBarPosition.toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('appearance-hud-density').addEventListener('change', async (e) => {
    try {
      const hudDensity = (e.target as HTMLSelectElement).value as HudDensity;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { hudDensity },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`HUD DENSITY: ${hudDensity.toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('appearance-hud-scale').addEventListener('input', (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    el<HTMLSpanElement>('appearance-hud-scale-val').textContent = `${val}%`;
    if (stateSettings) updateLiveHudPreview({ ...stateSettings, hudScale: val });
  });
  el<HTMLInputElement>('appearance-hud-scale').addEventListener('change', async (e) => {
    try {
      const hudScale = Number((e.target as HTMLInputElement).value);
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { hudScale },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`HUD SCALE: ${stateSettings.hudScale}% ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('appearance-hud-opacity').addEventListener('input', (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    el<HTMLSpanElement>('appearance-hud-opacity-val').textContent = `${val}%`;
    if (stateSettings) updateLiveHudPreview({ ...stateSettings, hudIdleOpacity: val });
  });
  el<HTMLInputElement>('appearance-hud-opacity').addEventListener('change', async (e) => {
    try {
      const hudIdleOpacity = Number((e.target as HTMLInputElement).value);
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { hudIdleOpacity },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`IDLE OPACITY: ${stateSettings.hudIdleOpacity}% ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('appearance-hud-transparent').addEventListener('change', async (e) => {
    try {
      const hudTransparentBg = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { hudTransparentBg },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(hudTransparentBg ? 'GHOST BG ON ✓' : 'GHOST BG OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('appearance-quiet-mode').addEventListener('change', async (e) => {
    try {
      const quietMode = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { quietMode },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(quietMode ? 'QUIET MODE ON ✓' : 'QUIET MODE OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('appearance-autoskip-compact').addEventListener('change', async (e) => {
    try {
      const autoSkipCompactInputs = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { autoSkipCompactInputs },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(autoSkipCompactInputs ? 'COMPACT AUTO-SKIP ON ✓' : 'COMPACT AUTO-SKIP OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('appearance-mode-fast').addEventListener('click', async () => {
    if (stateSettings.mode === 'fast') return;
    try {
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { mode: 'fast' } });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast('FAST MODE ACTIVE ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('appearance-mode-tutor').addEventListener('click', async () => {
    if (stateSettings.mode === 'tutor') return;
    try {
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { mode: 'tutor' } });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast('TUTOR MODE ACTIVE ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('ai-provider').addEventListener('change', (e) => {
    const provider = (e.target as HTMLSelectElement).value as AIProviderType;
    const defaults = getDefaultProviderConfig(provider);
    el<HTMLInputElement>('ai-base-url').value = defaults.baseUrl;
    el<HTMLInputElement>('ai-model').value = defaults.model;
    syncProviderVisibility(provider, defaults.model);
  });

  el<HTMLSelectElement>('s1-provider').addEventListener('change', (e) => {
    const provider = (e.target as HTMLSelectElement).value as SystemOneProviderType;
    const defaults = getDefaultSystemOneConfig(provider);
    el<HTMLInputElement>('s1-base-url').value = defaults.baseUrl;
    el<HTMLInputElement>('s1-model').value = defaults.model;
    syncSystemOneVisibility(provider);
  });

  el<HTMLInputElement>('s1-conf-threshold').addEventListener('input', (e) => {
    const val = Number((e.target as HTMLInputElement).value) / 100;
    el<HTMLElement>('s1-conf-val').textContent = val.toFixed(2);
  });

  el<HTMLInputElement>('s1-esc-threshold').addEventListener('input', (e) => {
    const val = Number((e.target as HTMLInputElement).value) / 100;
    el<HTMLElement>('s1-esc-val').textContent = val.toFixed(2);
  });

  const readSystemOneForm = () => ({
    provider: el<HTMLSelectElement>('s1-provider').value as SystemOneProviderType,
    model: el<HTMLInputElement>('s1-model').value.trim(),
    baseUrl: el<HTMLInputElement>('s1-base-url').value.trim(),
    apiKey: el<HTMLInputElement>('s1-api-key').value.trim(),
    confidenceThreshold: Number(el<HTMLInputElement>('s1-conf-threshold').value) / 100,
    escalationThreshold: Number(el<HTMLInputElement>('s1-esc-threshold').value) / 100,
    escalateToSystem2: el<HTMLInputElement>('s1-escalate-s2').checked,
  });

  el<HTMLButtonElement>('btn-save-s1').addEventListener('click', async () => {
    const s1 = readSystemOneForm();
    try {
      if (s1.provider !== 'none' && s1.baseUrl) {
        await ensureCustomOriginPermission(s1.baseUrl);
      }
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { systemOne: s1 },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      setSystemOneStatus(
        s1.provider === 'none'
          ? 'System-One Decision Router disabled (Tier 0 Fast-Path only).'
          : `Saved System-1 (${s1.provider}: ${s1.model}).`,
        true,
      );
      showStickyToast('SYSTEM-1 SAVED ✓');
    } catch (err) {
      setSystemOneStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLButtonElement>('btn-test-s1').addEventListener('click', async () => {
    const s1 = readSystemOneForm();
    try {
      if (s1.provider !== 'none' && s1.baseUrl) {
        await ensureCustomOriginPermission(s1.baseUrl);
      }
      const saved = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { systemOne: s1 },
      });
      stateSettings = saved.settings;
      renderSettings(stateSettings);
      setSystemOneStatus('Testing single-pass System-1 decision endpoint…', true);
      const res = await sendRuntimeMessage({ type: 'TEST_SYSTEM_ONE_CONNECTION' });
      setSystemOneStatus(res.reply, res.ok);
      const auditRes = await sendRuntimeMessage({ type: 'GET_PRIVACY_AUDIT' });
      renderPrivacyAudit(auditRes.audit);
      if (res.ok) {
        showStickyToast('SYSTEM-1 READY ✓');
      }
    } catch (err) {
      setSystemOneStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLSelectElement>('local-model-select').addEventListener('change', (e) => {
    const modelId = (e.target as HTMLSelectElement).value;
    el<HTMLInputElement>('ai-model').value = modelId;
    syncProviderVisibility('local_browser', modelId);
  });

  el<HTMLButtonElement>('btn-preload-local').addEventListener('click', async () => {
    const modelId = el<HTMLSelectElement>('local-model-select').value;
    const btn = el<HTMLButtonElement>('btn-preload-local');
    const bar = el<HTMLDivElement>('local-model-bar');
    const statusEl = el<HTMLElement>('local-model-status');

    btn.disabled = true;
    btn.textContent = 'INITIALIZING…';
    bar.style.width = '5%';
    bar.style.background = 'linear-gradient(90deg, var(--accent), var(--accent-secondary))';
    statusEl.textContent = 'Starting local neural engine & connecting to Hugging Face…';
    setAiStatus(
      'Downloading and caching local neural model in browser storage (one-time download)…',
      true,
    );

    try {
      const updated = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: {
          ai: {
            ...(stateSettings?.ai ?? getDefaultProviderConfig('local_browser')),
            provider: 'local_browser',
            model: modelId,
          },
        },
      });
      stateSettings = updated.settings;
      updateRailEngineBadge(stateSettings);
      const { status } = await sendRuntimeMessage({ type: 'PRELOAD_LOCAL_MODEL', modelId });
      renderLocalModelStatus(status);
      setAiStatus(`Local neural engine ready on ${status.device.toUpperCase()}!`, true);
      showStickyToast('MODEL READY ✓');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      btn.disabled = false;
      btn.textContent = 'DOWNLOAD & CACHE MODEL';
      bar.style.width = '0%';
      bar.style.background = 'var(--danger)';
      statusEl.textContent = msg;
      setAiStatus(msg, false);
    }
  });

  el<HTMLInputElement>('ai-offline-only').addEventListener('change', async (e) => {
    const offlineOnly = (e.target as HTMLInputElement).checked;
    try {
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { offlineOnly } });
      stateSettings = res.settings;
      updateRailEngineBadge(stateSettings);
      setAiStatus(
        offlineOnly
          ? 'Offline-Only enabled. Zero outbound network requests will be made (cached local models still work).'
          : 'Offline-Only disabled. Configured local or cloud AI is now available.',
        true,
      );
      showStickyToast(offlineOnly ? 'OFFLINE KILL SWITCH ON ✓' : 'OFFLINE KILL SWITCH OFF ✓');
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLInputElement>('ai-exam-safe').addEventListener('change', async (e) => {
    const examSafeMode = (e.target as HTMLInputElement).checked;
    try {
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { examSafeMode } });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      const examRes = await sendRuntimeMessage({ type: 'GET_EXAM_RECEIPT' });
      renderExamReceiptStatus(examRes.receipt);
      setAiStatus(
        examSafeMode
          ? 'Academic Exam-Safe Lock active: Tier 0 deterministic rules only; all generative AI rewrites hard-locked off.'
          : 'Academic Exam-Safe Lock disabled.',
        true,
      );
      showStickyToast(examSafeMode ? 'EXAM-SAFE LOCK ON ✓' : 'EXAM-SAFE LOCK OFF ✓');
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLButtonElement>('btn-export-exam-json').addEventListener('click', async () => {
    try {
      const { receipt } = await sendRuntimeMessage({ type: 'GET_EXAM_RECEIPT' });
      renderExamReceiptStatus(receipt);
      const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${receipt.sessionId}-zero-ai-receipt.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showStickyToast('ZERO-AI RECEIPT EXPORTED ✓');
    } catch {
      showStickyToast('RECEIPT EXPORT FAILED');
    }
  });

  el<HTMLButtonElement>('btn-export-exam-md').addEventListener('click', async () => {
    try {
      const { receipt, markdown } = await sendRuntimeMessage({ type: 'GET_EXAM_RECEIPT' });
      renderExamReceiptStatus(receipt);
      const blob = new Blob([markdown], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${receipt.sessionId}-zero-ai-proof.md`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showStickyToast('MARKDOWN PROOF EXPORTED ✓');
    } catch {
      showStickyToast('PROOF EXPORT FAILED');
    }
  });

  el<HTMLButtonElement>('btn-copy-exam-md').addEventListener('click', async () => {
    try {
      const { receipt, markdown } = await sendRuntimeMessage({ type: 'GET_EXAM_RECEIPT' });
      renderExamReceiptStatus(receipt);
      await navigator.clipboard.writeText(markdown);
      showStickyToast('PROOF COPIED ✓');
    } catch {
      showStickyToast('COPY FAILED');
    }
  });

  el<HTMLButtonElement>('btn-reset-exam-session').addEventListener('click', async () => {
    try {
      await sendRuntimeMessage({ type: 'RESET_EXAM_SESSION' });
      const { receipt } = await sendRuntimeMessage({ type: 'GET_EXAM_RECEIPT' });
      renderExamReceiptStatus(receipt);
      showStickyToast('NEW ASSIGNMENT SESSION ✓');
    } catch {
      showStickyToast('SESSION RESET FAILED');
    }
  });

  el<HTMLInputElement>('ai-auto-context').addEventListener('change', async (e) => {
    const autoContextAI = (e.target as HTMLInputElement).checked;
    try {
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { autoContextAI },
      });
      stateSettings = res.settings;
      setAiStatus(
        autoContextAI
          ? 'Auto Sentence-Context AI enabled. Your configured model will underline deep context errors after you pause typing.'
          : 'Auto Sentence-Context AI disabled. Use ✨ Smart Fix (Alt+Shift+A) on demand.',
        true,
      );
      showStickyToast(autoContextAI ? 'AUTO CONTEXT AI ON ✓' : 'AUTO CONTEXT AI OFF ✓');
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLButtonElement>('btn-save-ai').addEventListener('click', async () => {
    const provider = el<HTMLSelectElement>('ai-provider').value as AIProviderType;
    const model =
      provider === 'local_browser'
        ? el<HTMLSelectElement>('local-model-select').value
        : el<HTMLInputElement>('ai-model').value.trim();
    const baseUrl = el<HTMLInputElement>('ai-base-url').value.trim();
    const apiKey = el<HTMLInputElement>('ai-api-key').value.trim();
    try {
      if (provider !== 'local_browser' && provider !== 'none' && baseUrl) {
        await ensureCustomOriginPermission(baseUrl);
      }
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { ai: { provider, model, baseUrl, apiKey } },
      });
      stateSettings = res.settings;
      updateRailEngineBadge(stateSettings);
      setAiStatus('AI provider settings saved locally.', true);
      showStickyToast('AI SETTINGS SAVED ✓');
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLButtonElement>('btn-test-ai').addEventListener('click', async () => {
    const provider = el<HTMLSelectElement>('ai-provider').value as AIProviderType;
    const model =
      provider === 'local_browser'
        ? el<HTMLSelectElement>('local-model-select').value
        : el<HTMLInputElement>('ai-model').value.trim();
    const baseUrl = el<HTMLInputElement>('ai-base-url').value.trim();
    const apiKey = el<HTMLInputElement>('ai-api-key').value.trim();
    try {
      if (provider !== 'local_browser' && provider !== 'none' && baseUrl) {
        await ensureCustomOriginPermission(baseUrl);
      }
      const saved = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { ai: { provider, model, baseUrl, apiKey } },
      });
      stateSettings = saved.settings;
      updateRailEngineBadge(stateSettings);
      setAiStatus(
        provider === 'local_browser'
          ? 'Running live neural grammar test in browser…'
          : 'Testing connection…',
        true,
      );
      const result = await sendRuntimeMessage({ type: 'TEST_AI_CONNECTION' });
      setAiStatus(`Ready! ${result.reply.slice(0, 140)}`, true);
      showStickyToast('ENGINE READY ✓');
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  // Preferences — English Profiles, Dialect, Era & Genre Extras (#131)
  el<HTMLSelectElement>('pref-english-preset').addEventListener('change', async (e) => {
    if (!stateSettings) return;
    const preset = (e.target as HTMLSelectElement).value as EnglishProfilePresetId;
    if (preset === 'custom') return;
    try {
      const patch = applyEnglishProfilePreset(stateSettings, preset);
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: patch });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`PROFILE PRESET: ${preset.replace(/_/g, ' ').toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('pref-dialect').addEventListener('change', async (e) => {
    try {
      const dialect = (e.target as HTMLSelectElement).value as EnglishDialect;
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { dialect } });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`DIALECT: ${dialect.toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('pref-english-era').addEventListener('change', async (e) => {
    try {
      const englishEra = (e.target as HTMLSelectElement).value as EnglishEra;
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { englishEra } });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`ERA TOLERANCE: ${englishEra.replace(/_/g, ' ').toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  const readSelectedDashboardGenres = (): EnglishGenre[] => {
    const genres: EnglishGenre[] = [];
    if (el<HTMLInputElement>('pref-genre-verse').checked) genres.push('verse');
    if (el<HTMLInputElement>('pref-genre-fiction').checked) genres.push('dialect_fiction');
    if (el<HTMLInputElement>('pref-genre-technical').checked) genres.push('technical');
    return genres;
  };

  for (const genreInputId of ['pref-genre-verse', 'pref-genre-fiction', 'pref-genre-technical']) {
    el<HTMLInputElement>(genreInputId).addEventListener('change', async () => {
      try {
        const englishGenres = readSelectedDashboardGenres();
        const res = await sendRuntimeMessage({
          type: 'UPDATE_SETTINGS',
          settings: { englishGenres },
        });
        stateSettings = res.settings;
        renderSettings(stateSettings);
        showStickyToast(
          englishGenres.length > 0
            ? `GENRES: ${englishGenres.join(', ').toUpperCase()} ✓`
            : 'GENRES: DEFAULT ✓',
        );
      } catch {
        // ignore
      }
    });
  }

  el<HTMLButtonElement>('btn-add-site-profile').addEventListener('click', async () => {
    const hostInput = el<HTMLInputElement>('site-profile-host-input');
    const hostname = normalizeDomain(hostInput.value);
    if (!hostname) return;
    const rawDialect =
      (document.getElementById('site-profile-dialect-select') as HTMLSelectElement | null)?.value ??
      '';
    const era = el<HTMLSelectElement>('site-profile-era-select').value as EnglishEra;
    const genres: EnglishGenre[] = [];
    if (el<HTMLInputElement>('site-profile-genre-verse').checked) genres.push('verse');
    if (el<HTMLInputElement>('site-profile-genre-fiction').checked) genres.push('dialect_fiction');
    if (el<HTMLInputElement>('site-profile-genre-technical').checked) genres.push('technical');
    const profile = rawDialect
      ? { dialect: rawDialect as EnglishDialect, era, genres }
      : { era, genres };
    try {
      const res = await sendRuntimeMessage({
        type: 'SET_SITE_PROFILE',
        hostname,
        profile,
      });
      stateSettings = res.settings;
      hostInput.value = '';
      renderSettings(stateSettings);
      showStickyToast(`PINNED SITE PROFILE: ${hostname.toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  document.getElementById('pref-reading-density')?.addEventListener('change', async (e) => {
    try {
      const readingCompanionDensity = (e.target as HTMLSelectElement)
        .value as ReadingCompanionDensity;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { readingCompanionDensity },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`READING COMPANION: ${readingCompanionDensity.toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  document
    .getElementById('pref-reading-page-highlighter')
    ?.addEventListener('change', async (e) => {
      try {
        const readingCompanionPageHighlighter = (e.target as HTMLInputElement).checked;
        const res = await sendRuntimeMessage({
          type: 'UPDATE_SETTINGS',
          settings: { readingCompanionPageHighlighter },
        });
        stateSettings = res.settings;
        renderSettings(stateSettings);
        showStickyToast(
          readingCompanionPageHighlighter
            ? 'WEBPAGE HIGHLIGHTER ON ✓'
            : 'WEBPAGE HIGHLIGHTER OFF ✓',
        );
      } catch {
        // ignore
      }
    });

  document.getElementById('btn-add-reading-site')?.addEventListener('click', async () => {
    const hostInput = document.getElementById('reading-site-host-input') as HTMLInputElement | null;
    const modeSelect = document.getElementById(
      'reading-site-mode-select',
    ) as HTMLSelectElement | null;
    if (!hostInput) return;
    const hostname = normalizeDomain(hostInput.value);
    if (!hostname) return;
    const enabled = (modeSelect?.value ?? 'enable') !== 'disable';
    try {
      const res = await sendRuntimeMessage({
        type: 'SET_READING_COMPANION_SITE',
        hostname,
        enabled,
      });
      stateSettings = res.settings;
      hostInput.value = '';
      renderSettings(stateSettings);
      showStickyToast(`READING SITE: ${hostname.toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  document
    .getElementById('btn-fetch-external-glossary')
    ?.addEventListener('click', async () => {
      const urlInput = document.getElementById(
        'reading-external-url-input',
      ) as HTMLInputElement | null;
      const statusBox = document.getElementById('reading-external-status') as HTMLDivElement | null;
      const url = urlInput?.value.trim() ?? '';
      if (!url || !statusBox) return;
      statusBox.className = 'status-banner ok';
      statusBox.textContent = 'Checking Privacy Firewall & downloading external glossary pack…';
      try {
        if (!stateSettings?.offlineOnly && !stateSettings?.examSafeMode) {
          await ensureCustomOriginPermission(url);
        }
        const res = await sendRuntimeMessage({ type: 'FETCH_EXTERNAL_GLOSSARY_PACK', url });
        statusBox.className = 'status-banner ok';
        statusBox.textContent = `Loaded external glossary "${res.packId}" (${res.entryCount} words · ${formatBytes(res.bytesFetched)}).`;
        const auditRes = await sendRuntimeMessage({ type: 'GET_PRIVACY_AUDIT' });
        renderPrivacyAudit(auditRes.audit);
        showStickyToast(`LOADED ${res.entryCount} GLOSSARY WORDS ✓`);
      } catch (err) {
        statusBox.className = 'status-banner err';
        statusBox.textContent =
          err instanceof Error ? err.message : 'External glossary pack blocked.';
        showStickyToast('EXTERNAL PACK BLOCKED');
      }
    });

  document.getElementById('btn-export-vocab-md')?.addEventListener('click', () => {
    const bank = stateSettings?.vocabularyBank ?? [];
    const blob = new Blob([formatVocabularyBankMarkdown(bank)], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aim-grammar-vocabulary-bank-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showStickyToast('EXPORTED VOCABULARY (.MD) ✓');
  });

  document.getElementById('btn-export-vocab-json')?.addEventListener('click', () => {
    const bank = stateSettings?.vocabularyBank ?? [];
    const blob = new Blob([exportVocabularyBankJson(bank)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aim-grammar-vocabulary-bank-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showStickyToast('EXPORTED VOCABULARY (.JSON) ✓');
  });

  document.getElementById('btn-clear-vocab-bank')?.addEventListener('click', async () => {
    if ((stateSettings?.vocabularyBank ?? []).length === 0) return;
    try {
      const res = await sendRuntimeMessage({ type: 'CLEAR_VOCABULARY_BANK' });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast('VOCABULARY BANK CLEARED ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('pref-mode').addEventListener('change', async (e) => {
    try {
      const mode = (e.target as HTMLSelectElement).value as CheckMode;
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { mode } });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`${mode.toUpperCase()} MODE ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-masking').addEventListener('change', async (e) => {
    try {
      const syntaxMasking = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { syntaxMasking },
      });
      stateSettings = res.settings;
      showStickyToast(syntaxMasking ? 'MASKING ON ✓' : 'MASKING OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-badge').addEventListener('change', async (e) => {
    try {
      const showFloatingBadge = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { showFloatingBadge },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(showFloatingBadge ? 'FLOATING PILL ON ✓' : 'FLOATING PILL HIDDEN ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('pref-site-mode').addEventListener('change', async (e) => {
    try {
      const siteFilterMode = (e.target as HTMLSelectElement).value as SiteFilterMode;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { siteFilterMode },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`SITE MODE: ${siteFilterMode.toUpperCase()} ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-code-switch').addEventListener('change', async (e) => {
    try {
      const codeSwitchingShield = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { codeSwitchingShield },
      });
      stateSettings = res.settings;
      showStickyToast(codeSwitchingShield ? 'CODE-SWITCHING SHIELD ON ✓' : 'SHIELD OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-live-slang').addEventListener('change', async (e) => {
    try {
      const liveSlangLookup = (e.target as HTMLInputElement).checked;
      if (liveSlangLookup) {
        await ensureCustomOriginPermission('https://api.urbandictionary.com/');
      }
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { liveSlangLookup },
      });
      stateSettings = res.settings;
      showStickyToast(liveSlangLookup ? 'LIVE URBAN DICT ON ✓' : 'OFFLINE GLOSSARY ONLY ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-slang-sfw').addEventListener('change', async (e) => {
    try {
      const slangSfwFilter = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { slangSfwFilter },
      });
      stateSettings = res.settings;
      showStickyToast(slangSfwFilter ? 'SFW FILTER ON ✓' : 'SFW FILTER OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-anti-slop').addEventListener('change', async (e) => {
    try {
      const antiAiSlop = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { antiAiSlop } });
      stateSettings = res.settings;
      showStickyToast(antiAiSlop ? 'ANTI-AI-SLOP ON ✓' : 'ANTI-AI-SLOP OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-dblclick-thesaurus').addEventListener('change', async (e) => {
    try {
      const doubleClickThesaurus = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { doubleClickThesaurus },
      });
      stateSettings = res.settings;
      showStickyToast(doubleClickThesaurus ? 'THESAURUS ON ✓' : 'THESAURUS OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-tone-radar').addEventListener('change', async (e) => {
    try {
      const showToneRadar = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { showToneRadar },
      });
      stateSettings = res.settings;
      showStickyToast(showToneRadar ? 'TONE RADAR ON ✓' : 'TONE RADAR OFF ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('btn-reset-voice-dna').addEventListener('click', async () => {
    try {
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { voiceDna: createDefaultVoiceDna() },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast('VOICE DNA RESET ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('btn-clear-privacy-log').addEventListener('click', async () => {
    try {
      const res = await sendRuntimeMessage({ type: 'CLEAR_PRIVACY_AUDIT' });
      renderPrivacyAudit(res.audit);
      showStickyToast('PRIVACY LOG CLEARED ✓');
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('btn-add-snippet').addEventListener('click', async () => {
    const trigInput = el<HTMLInputElement>('input-snippet-trigger');
    const bodyInput = el<HTMLInputElement>('input-snippet-body');
    const trigger = trigInput.value.trim();
    const body = bodyInput.value;
    if (trigger.length < 2 || !body.trim()) return;
    try {
      const entry: SnippetEntry = {
        id: `snip-${Date.now()}`,
        trigger,
        body,
        enabled: true,
      };
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { snippets: [...stateSettings.snippets, entry] },
      });
      stateSettings = res.settings;
      trigInput.value = '';
      bodyInput.value = '';
      renderSettings(stateSettings);
      showStickyToast(`SNIPPET ${trigger} ADDED ✓`);
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('btn-add-starter-cartridge').addEventListener('click', async () => {
    const starter: AimStyleCartridge = {
      version: 1,
      id: 'aim-sovereign-house',
      name: 'AIM Sovereign House Style',
      author: 'AIM Ecosystem',
      description: 'Enforces exact brand/tech casing and crisp Operator terminology.',
      enabled: true,
      dictionaryWords: ['aimconnect', 'aimgrammar'],
      exactCasingTerms: ['AIM Grammar', 'PostgreSQL', 'TypeScript', 'WebGPU', 'GitHub'],
      termReplacements: [
        { from: 'end user', to: 'Operator', reason: 'Prefer Sovereign Operator terminology.' },
      ],
    };
    const next = [
      ...stateSettings.styleCartridges.filter((c) => c.id !== starter.id),
      starter,
    ];
    try {
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { styleCartridges: next },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast('STARTER CARTRIDGE LOADED ✓');
    } catch {
      // ignore
    }
  });

  const cartInput = el<HTMLInputElement>('input-import-cartridge');
  el<HTMLButtonElement>('btn-import-cartridge').addEventListener('click', () => {
    cartInput.click();
  });
  cartInput.addEventListener('change', async () => {
    const file = cartInput.files?.[0];
    if (!file) return;
    try {
      const pack = parseStyleCartridgeJson(await file.text());
      const next = [
        ...stateSettings.styleCartridges.filter((c) => c.id !== pack.id),
        pack,
      ];
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { styleCartridges: next },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
      showStickyToast(`IMPORTED ${pack.name.toUpperCase()} ✓`);
    } catch (err) {
      showStickyToast(err instanceof Error ? err.message.slice(0, 28) : 'IMPORT ERROR');
    } finally {
      cartInput.value = '';
    }
  });

  el<HTMLButtonElement>('btn-add-dict').addEventListener('click', async () => {
    const input = el<HTMLInputElement>('input-dict-word');
    const word = input.value.trim();
    if (!word) return;
    try {
      await sendRuntimeMessage({ type: 'ADD_TO_DICTIONARY', word });
      const fresh = await sendRuntimeMessage({ type: 'GET_STATE' });
      stateSettings = fresh.settings;
      input.value = '';
      renderSettings(stateSettings);
      showStickyToast('WORD ADDED ✓');
    } catch {
      // ignore
    }
  });

  // Personal Typo Memory: manual teach + 1-click local Profile JSON import/export
  const btnAddTypo = document.getElementById('btn-add-typo-fix');
  if (btnAddTypo) {
    btnAddTypo.addEventListener('click', async () => {
      const fromInput = el<HTMLInputElement>('input-typo-from');
      const toInput = el<HTMLInputElement>('input-typo-to');
      const problemText = fromInput.value.trim();
      const replacementText = toInput.value.trim();
      if (!problemText || !replacementText) return;
      try {
        await sendRuntimeMessage({
          type: 'SAVE_PERSONAL_FIX',
          problemText,
          replacementText,
        });
        const fresh = await sendRuntimeMessage({ type: 'GET_STATE' });
        stateSettings = fresh.settings;
        fromInput.value = '';
        toInput.value = '';
        renderSettings(stateSettings);
        showStickyToast('TYPO MEMORY SAVED ✓');
      } catch {
        // ignore
      }
    });
  }

  const btnImportProfile = document.getElementById('btn-import-profile');
  const inputImportProfile = document.getElementById('input-import-profile') as HTMLInputElement | null;
  if (btnImportProfile && inputImportProfile) {
    btnImportProfile.addEventListener('click', () => inputImportProfile.click());
    inputImportProfile.addEventListener('change', async () => {
      const file = inputImportProfile.files?.[0];
      if (!file) return;
      try {
        const json = await file.text();
        const res = await sendRuntimeMessage({ type: 'IMPORT_PERSONAL_PROFILE', json });
        stateSettings = res.settings;
        renderSettings(stateSettings);
        showStickyToast(
          `IMPORTED +${res.addedWords}W / +${res.addedReplacements}F ✓`,
        );
      } catch (err) {
        showStickyToast(err instanceof Error ? err.message.slice(0, 32) : 'PROFILE IMPORT ERROR');
      } finally {
        inputImportProfile.value = '';
      }
    });
  }

  const btnExportProfile = document.getElementById('btn-export-profile');
  if (btnExportProfile) {
    btnExportProfile.addEventListener('click', async () => {
      try {
        const { profile } = await sendRuntimeMessage({ type: 'EXPORT_PERSONAL_PROFILE' });
        const blob = new Blob([JSON.stringify(profile, null, 2)], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `aim-grammar-personal-profile-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showStickyToast('PROFILE EXPORTED ✓');
      } catch {
        showStickyToast('EXPORT FAILED');
      }
    });
  }

  const btnExportUserPlugin = document.getElementById('btn-export-user-plugin');
  if (btnExportUserPlugin) {
    btnExportUserPlugin.addEventListener('click', () => {
      const pack = buildUserPluginCartridge({
        name: 'My AIM Grammar Macro & Dictionary Pack',
        snippets: stateSettings?.snippets ?? [],
        personalDictionary: stateSettings?.personalDictionary ?? [],
      });
      const blob = new Blob([exportStyleCartridgeJson(pack)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${pack.id}.aim-pack.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showStickyToast('EXPORTED .AIM-PACK PLUGIN ✓');
    });
  }

  const getFilteredAnonContribution = () => {
    const raw = buildAnonymousTypoContribution(stateSettings, stateLedger);
    const pairs = raw.pairs.filter((p) => !excludedAnonPairs.has(`${p.typo}=>${p.fix}`));
    return { ...raw, pairCount: pairs.length, pairs };
  };

  const btnCopyAnonMd = document.getElementById('btn-copy-anon-md');
  if (btnCopyAnonMd) {
    btnCopyAnonMd.addEventListener('click', async () => {
      const contrib = getFilteredAnonContribution();
      if (contrib.pairs.length === 0) {
        showStickyToast('NO SAFE PAIRS SELECTED');
        return;
      }
      try {
        await navigator.clipboard.writeText(formatAnonymousContributionMarkdown(contrib));
        showStickyToast(`COPIED ${contrib.pairs.length} ZERO-PII PAIRS ✓`);
      } catch {
        showStickyToast('CLIPBOARD BLOCKED — USE EXPORT JSON');
      }
    });
  }

  const btnExportAnonJson = document.getElementById('btn-export-anon-json');
  if (btnExportAnonJson) {
    btnExportAnonJson.addEventListener('click', () => {
      const contrib = getFilteredAnonContribution();
      if (contrib.pairs.length === 0) {
        showStickyToast('NO SAFE PAIRS SELECTED');
        return;
      }
      const blob = new Blob([JSON.stringify(contrib, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aim-grammar-anonymous-typos.json';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showStickyToast(`EXPORTED ${contrib.pairs.length} ZERO-PII PAIRS ✓`);
    });
  }

  const btnPortalAnonShare = document.getElementById('btn-portal-anon-share');
  if (btnPortalAnonShare) {
    btnPortalAnonShare.addEventListener('click', () => {
      const contrib = getFilteredAnonContribution();
      if (contrib.pairs.length === 0) {
        showStickyToast('NO SAFE PAIRS SELECTED');
        return;
      }
      const title = `Community Typo Pack: ${contrib.pairs.length} Zero-PII lowercase typo pairs`;
      const details = formatAnonymousContributionMarkdown(contrib);
      const version = chrome.runtime?.getManifest?.()?.version || '';
      const params = new URLSearchParams({
        category: 'typo_pack',
        version,
        title,
        details: details.slice(0, 6500),
      });
      window.open(
        `https://aim-grammar-tickets.aim-ecosystem.workers.dev/?${params.toString()}`,
        '_blank',
        'noopener,noreferrer',
      );
      showStickyToast('OPENED TICKET PORTAL ✓');
    });
  }

  const btnGithubAnonShare = document.getElementById('btn-github-anon-share');
  if (btnGithubAnonShare) {
    btnGithubAnonShare.addEventListener('click', () => {
      const contrib = getFilteredAnonContribution();
      if (contrib.pairs.length === 0) {
        showStickyToast('NO SAFE PAIRS SELECTED');
        return;
      }
      const title = `[Community Typo Pack] ${contrib.pairs.length} Zero-PII lowercase typo pairs`;
      const body = formatAnonymousContributionMarkdown(contrib);
      const url = `https://github.com/BrianV1981/aim-grammar/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  const btnOpenReportsPortal = document.getElementById('btn-open-reports-portal');
  if (btnOpenReportsPortal) {
    btnOpenReportsPortal.addEventListener('click', async () => {
      const reports = stateSettings?.issueReports || [];
      if (reports.length === 0) {
        showStickyToast('NO REPORTS TO SUBMIT');
        return;
      }
      const version = chrome.runtime?.getManifest?.()?.version || '';
      const title =
        reports.length === 1
          ? `${reports[0].ruleId}: "${reports[0].problemText}"${reports[0].expectedFix ? ` -> "${reports[0].expectedFix}"` : ''}`
          : `Report Batch: ${reports.length} AIM Grammar issue reports`;
      const fullMd = formatIssueReportsMarkdown(reports);
      const params = new URLSearchParams({
        category: 'false_positive',
        version,
        title,
        ...(reports.length === 1
          ? {
              flagged: reports[0].problemText,
              rule: reports[0].ruleId,
              expected: reports[0].expectedFix || '',
              suggestions: reports[0].suggestionsShown.join(', '),
            }
          : {}),
        details: fullMd.slice(0, 6500),
      });
      const portalUrl = `https://aim-grammar-tickets.aim-ecosystem.workers.dev/?${params.toString()}`;
      if (portalUrl.length <= 7500) {
        window.open(portalUrl, '_blank', 'noopener,noreferrer');
        showStickyToast('OPENED TICKET PORTAL ✓');
        return;
      }
      try {
        await navigator.clipboard.writeText(fullMd);
      } catch {
        // ignore
      }
      const fallbackParams = new URLSearchParams({
        category: 'false_positive',
        version,
        title,
        details: `Full report batch (${reports.length} items) copied to clipboard — press Ctrl+V / Cmd+V to paste.`,
      });
      window.open(
        `https://aim-grammar-tickets.aim-ecosystem.workers.dev/?${fallbackParams.toString()}`,
        '_blank',
        'noopener,noreferrer',
      );
      showStickyToast('COPIED BATCH + OPENED PORTAL ✓');
    });
  }

  const btnOpenReportsGithub = document.getElementById('btn-open-reports-github');
  if (btnOpenReportsGithub) {
    btnOpenReportsGithub.addEventListener('click', async () => {
      const reports = stateSettings?.issueReports || [];
      if (reports.length === 0) {
        showStickyToast('NO REPORTS TO OPEN');
        return;
      }
      const rawTitle =
        reports.length === 1
          ? `[Report] ${reports[0].ruleId}: "${reports[0].problemText}"${reports[0].expectedFix ? ` -> "${reports[0].expectedFix}"` : ''}`
          : `[Report Batch] ${reports.length} AIM Grammar issue reports`;
      const title = rawTitle
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/(^|[^A-Za-z0-9_])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/g, '$1@\u200B$2')
        .replace(/\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)\b/g, '$1/\u200B$2#\u200B$3')
        .trim();
      const fullMd =
        `${formatIssueReportsMarkdown(reports)}\n\n` +
        '> _Please review and remove any private text before clicking **Submit new issue**._';
      const fullUrl = `https://github.com/BrianV1981/aim-grammar/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(fullMd)}`;
      if (fullUrl.length <= 7500) {
        window.open(fullUrl, '_blank', 'noopener,noreferrer');
        showStickyToast('OPENED GITHUB ISSUE ✓');
        return;
      }
      // Safe fallback when batch exceeds browser/GitHub URL length limits
      try {
        await navigator.clipboard.writeText(fullMd);
      } catch {
        // ignore clipboard denial; user still has Copy All button
      }
      const fallbackBody =
        `The full report batch (${reports.length} items) was copied to your clipboard — press **Ctrl+V / Cmd+V** here to paste it.\n\n` +
        '> _Review and remove any private text before submitting._';
      const fallbackUrl = `https://github.com/BrianV1981/aim-grammar/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(fallbackBody)}`;
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
      showStickyToast('COPIED BATCH + OPENED GITHUB ✓');
    });
  }

  const btnCopyReportsMd = document.getElementById('btn-copy-reports-md');
  if (btnCopyReportsMd) {
    btnCopyReportsMd.addEventListener('click', async () => {
      const reports = stateSettings?.issueReports || [];
      if (reports.length === 0) {
        showStickyToast('NO REPORTS TO COPY');
        return;
      }
      try {
        const md = formatIssueReportsMarkdown(reports);
        await navigator.clipboard.writeText(md);
        showStickyToast(`COPIED ${reports.length} REPORT${reports.length === 1 ? '' : 'S'} (MD) ✓`);
      } catch {
        showStickyToast('CLIPBOARD BLOCKED — USE EXPORT JSON');
      }
    });
  }

  const btnExportReportsJson = document.getElementById('btn-export-reports-json');
  if (btnExportReportsJson) {
    btnExportReportsJson.addEventListener('click', () => {
      const reports = stateSettings?.issueReports || [];
      if (reports.length === 0) {
        showStickyToast('NO REPORTS TO EXPORT');
        return;
      }
      const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        totalReports: reports.length,
        reports,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aim-grammar-reports.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showStickyToast(`EXPORTED ${reports.length} REPORT${reports.length === 1 ? '' : 'S'} ✓`);
    });
  }

  const btnClearReports = document.getElementById('btn-clear-reports');
  if (btnClearReports) {
    btnClearReports.addEventListener('click', async () => {
      const reports = stateSettings?.issueReports || [];
      if (reports.length === 0) return;
      try {
        const res = await sendRuntimeMessage({ type: 'CLEAR_ISSUE_REPORTS' });
        stateSettings = res.settings;
        renderSettings(stateSettings);
        showStickyToast('ALL REPORTS CLEARED ✓');
      } catch {
        showStickyToast('CLEAR FAILED');
      }
    });
  }

  el<HTMLButtonElement>('btn-add-domain').addEventListener('click', async () => {
    const input = el<HTMLInputElement>('input-domain');
    const domain = normalizeDomain(input.value);
    if (!domain) return;
    try {
      const isAllow = stateSettings.siteFilterMode === 'allowlist';
      const current = isAllow ? stateSettings.allowedDomains : stateSettings.blockedDomains;
      if (!current.includes(domain)) {
        const patch = isAllow
          ? { allowedDomains: [...current, domain] }
          : { blockedDomains: [...current, domain] };
        const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: patch });
        stateSettings = res.settings;
        renderSettings(stateSettings);
        showStickyToast('DOMAIN ADDED ✓');
      }
      input.value = '';
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('btn-reset-ledger').addEventListener('click', async () => {
    try {
      const res = await sendRuntimeMessage({ type: 'RESET_LEDGER' });
      stateLedger = res.ledger;
      renderLedger(stateLedger);
      const drillRes2 = await sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 });
      drills = drillRes2.drills;
      drillIdx = 0;
      drillScore = 0;
      drillAnswered = false;
      renderDrill();
      showStickyToast('LEDGER CLEARED ✓');
    } catch {
      // ignore
    }
  });

  // Manual opt-in Check for Updates (never runs automatically; respects Offline-Only Mode) (#108)
  const runManualUpdateCheck = async () => {
    const statusBox = document.getElementById('update-check-status') as HTMLDivElement | null;
    const pill = document.getElementById('update-version-pill') as HTMLSpanElement | null;
    const btn = document.getElementById('btn-check-updates') as HTMLButtonElement | null;
    if (!statusBox) return;

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'CHECKING…';
    }
    statusBox.className = 'status-banner ok';
    statusBox.textContent = 'Checking GitHub Releases…';

    try {
      if (!stateSettings?.offlineOnly) {
        await ensureCustomOriginPermission('https://api.github.com/');
      }
      const res = await sendRuntimeMessage({ type: 'CHECK_FOR_UPDATES' });
      statusBox.replaceChildren();

      if (res.offlineBlocked) {
        statusBox.className = 'status-banner err';
        statusBox.appendChild(document.createTextNode(`${res.message} `));
        if (pill) {
          pill.className = 'pill amber';
          pill.textContent = 'OFFLINE-ONLY';
        }
        showStickyToast('BLOCKED BY OFFLINE-ONLY (0 B)');
        return;
      }

      statusBox.className = 'status-banner ok';
      statusBox.appendChild(document.createTextNode(res.message));

      if (res.updateAvailable) {
        if (pill) {
          pill.className = 'pill amber';
          pill.textContent = `v${res.latestVersion} AVAILABLE`;
        }
        const link = document.createElement('a');
        link.href = res.releaseUrl;
        link.target = '_blank';
        link.rel = 'noreferrer';
        link.textContent = ` Download v${res.latestVersion} →`;
        link.style.color = 'var(--accent)';
        link.style.fontWeight = '700';
        link.style.marginLeft = '6px';
        statusBox.appendChild(link);

        const hint = document.createElement('div');
        hint.className = 'muted';
        hint.style.marginTop = '4px';
        hint.textContent =
          'Unpacked Chrome/Brave/Edge install: unzip over your existing folder and click ↻ Reload in chrome://extensions.';
        statusBox.appendChild(hint);
        showStickyToast(`UPDATE v${res.latestVersion} AVAILABLE`);
      } else {
        if (pill) {
          pill.className = 'pill emerald';
          pill.textContent = `UP TO DATE · v${res.currentVersion}`;
        }
        showStickyToast('UP TO DATE ✓');
      }

      const auditRes = await sendRuntimeMessage({ type: 'GET_PRIVACY_AUDIT' });
      renderPrivacyAudit(auditRes.audit);
    } catch (err) {
      statusBox.className = 'status-banner err';
      statusBox.textContent = err instanceof Error ? err.message : 'Update check failed.';
      if (pill) {
        pill.className = 'pill amber';
        pill.textContent = 'CHECK FAILED';
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'CHECK FOR UPDATES';
      }
    }
  };

  document.getElementById('btn-check-updates')?.addEventListener('click', () => {
    void runManualUpdateCheck();
  });
  document.getElementById('btn-header-check-updates')?.addEventListener('click', () => {
    activateTab('prefs');
    history.replaceState(null, '', '#prefs');
    const card = document.querySelector<HTMLElement>('[data-setting-card="softwareUpdates"]');
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    void runManualUpdateCheck();
  });

  // Export JSON backup (API key redacted; deferred revokeObjectURL)
  el<HTMLButtonElement>('btn-export-json').addEventListener('click', () => {
    const backup = exportUserData(stateSettings, stateLedger);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aim-grammar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showStickyToast('BACKUP EXPORTED ✓');
  });

  // Import JSON backup (preserves existing local API key)
  const importInput = el<HTMLInputElement>('input-import-json');
  el<HTMLButtonElement>('btn-import-json').addEventListener('click', () => {
    importInput.click();
  });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = await sendRuntimeMessage({ type: 'IMPORT_BACKUP', json: text });
      stateSettings = restored.settings;
      stateLedger = restored.ledger;
      renderSettings(stateSettings);
      renderLedger(stateLedger);
      const drillRes2 = await sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 });
      drills = drillRes2.drills;
      drillIdx = 0;
      drillScore = 0;
      drillAnswered = false;
      renderDrill();
      activateTab('ai');
      setAiStatus('Backup imported cleanly (existing API key preserved).', true);
      showStickyToast('BACKUP RESTORED ✓');
    } catch (err) {
      activateTab('ai');
      setAiStatus(err instanceof Error ? err.message : 'Failed to import backup.', false);
    } finally {
      importInput.value = '';
    }
  });
}

void init();
