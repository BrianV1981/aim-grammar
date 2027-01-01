import type { LexiconPackId, SlangLookupResult } from './types.js';

export interface LexiconPackSpec {
  id: LexiconPackId;
  name: string;
  tagline: string;
  words: readonly string[];
}

export interface OfflineGlossaryEntry {
  term: string;
  definition: string;
  example: string;
  register: SlangLookupResult['register'];
  professionalSwaps?: readonly string[];
  sfw: boolean;
}

export const LEXICON_PACKS: readonly LexiconPackSpec[] = [
  {
    id: 'internet_slang',
    name: 'Internet & Gen-Z Slang',
    tagline: 'Modern social, chat & cultural vernacular (lowkey, cooked, rizz, bussin, based, mid)',
    words: [
      'lowkey', 'highkey', 'rizz', 'bussin', 'delulu', 'based', 'mid', 'sus',
      'ghosting', 'ghosted', 'salty', 'clout', 'copium', 'hopium', 'vibes', 'vibing',
      'glazing', 'deadass', 'finna', 'tryna', 'bruh', 'fam', 'yeet', 'yeeted',
      'stan', 'stans', 'simp', 'simping', 'cringe', 'cringey', 'shade', 'slay',
      'slayed', 'aura', 'unhinged', 'gaslight', 'gaslighting', 'gatekeep', 'gatekeeping',
      'doomscroll', 'doomscrolling', 'shitpost', 'shitposting', 'clickbait', 'ragebait',
      'ratioed', 'meme', 'memes', 'memed', 'tldr', 'iykyk', 'ngl', 'tbh', 'imo',
      'imho', 'fomo', 'fud', 'goat', 'goated', 'bestie', 'besties', 'oomf', 'moots',
      'irl', 'afk', 'brb', 'smh', 'fyi', 'btw', 'idk', 'afaik', 'lgtm', 'wysiwyg',
      'brainrot', 'skibidi', 'sigma', 'cap', 'nocap', 'bet', 'periodt', 'snatched',
      'drip', 'flex', 'flexing', 'boomer', 'zoomer', 'normie', 'normies', 'lurker',
      'lurking', 'trolling', 'rickroll', 'rickrolled', 'wholesome', 'aesthetic',
      'manifesting', 'situationship', 'breadcrumbing', 'ick', 'redflag', 'greenflag',
      'gtg', 'omw', 'iirc', 'fwiw', 'nxt', 'imma', 'wanna', 'gonna', 'gotta', 'kinda',
      'sorta', 'yall', 'fr', 'rn', 'dm', 'dms', 'pls', 'plz', 'thx', 'lmk', 'tysm',
      'oof', 'woah', 'eww', 'b4', 'ppl', 'rlly', 'obvi', 'luv', 'aight', 'ikr', 'jk',
      'probs', 'wut', 'chillin', 'vibin', 'goin', 'nothin', 'somethin', 'doin', 'tryin',
      'comin', 'lookin', 'feelin', 'hangin', 'talkin', 'walkin', 'workin', 'runnin',
      'playin', 'stayin', 'gettin', 'makin', 'takin', 'thinkin', 'wp',
    ],
  },
  {
    id: 'gaming',
    name: 'Gaming & Streaming',
    tagline: 'Competitive gaming, MMO, esports & Twitch terminology (nerf, buff, clutch, aggro)',
    words: [
      'nerf', 'nerfed', 'nerfing', 'buff', 'buffed', 'buffing', 'clutch', 'clutched',
      'aggro', 'grief', 'griefing', 'griefer', 'smurf', 'smurfing', 'meta', 'gg',
      'ggwp', 'glhf', 'proc', 'procced', 'proccing', 'kiting', 'kited', 'dps', 'aoe',
      'dot', 'hots', 'cc', 'cd', 'cooldown', 'cooldowns', 'hitbox', 'hitboxes',
      'hurtbox', 'iframes', 'respawn', 'respawned', 'respawning', 'despawn', 'despawned',
      'speedrun', 'speedrunner', 'speedrunning', 'roguelike', 'roguelite', 'metroidvania',
      'soulslike', 'gacha', 'p2w', 'f2p', 'mmorpg', 'fps', 'moba', 'rts', 'pvp', 'pve',
      'npc', 'npcs', 'lootbox', 'minimax', 'minmax', 'minmaxing', 'theorycraft',
      'theorycrafting', 'playthrough', 'playtest', 'playtesting', 'hotfix', 'hotfixed',
      'patchnotes', 'netcode', 'desync', 'rubberbanding', 'aimbot', 'wallhack', 'camping',
      'camper', 'noob', 'newbie', 'tryhard', 'sweaty', 'tilted', 'ragequit', 'oneshot',
      'twoshot', 'squishy', 'tanky', 'glasscannon', 'loadout', 'loadouts', 'esports',
      'streamable', 'vod', 'vods', 'emote', 'emotes', 'pog', 'poggers', 'kappa', 'copypasta',
    ],
  },
  {
    id: 'dev_ai',
    name: 'Software, DevOps & AI',
    tagline: 'Engineering, cloud, LLM & modern tooling vocabulary (monorepo, idempotent, wasm, kubectl)',
    words: [
      'monorepo', 'monorepos', 'polyrepo', 'idempotent', 'idempotency', 'upsert', 'upserted',
      'debounce', 'debounced', 'debouncing', 'throttle', 'throttled', 'throttling',
      'wasm', 'webgpu', 'webgl', 'onnx', 'quantized', 'quantization', 'int8', 'fp16',
      'q4f16', 'gguf', 'lora', 'qlora', 'rag', 'embeddings', 'tokenizer', 'tokenization',
      'agentic', 'subagent', 'subagents', 'worktree', 'worktrees', 'gitops', 'devops',
      'kubectl', 'kubeconfig', 'helm', 'terraform', 'ansible', 'dockerfile', 'dockerized',
      'containerize', 'containerized', 'microservices', 'serverless', 'middleware', 'webhook',
      'webhooks', 'graphql', 'grpc', 'protobuf', 'trpc', 'websocket', 'websockets', 'sse',
      'cors', 'csrf', 'xss', 'sqli', 'jwt', 'jwts', 'oauth', 'oidc', 'passkey', 'passkeys',
      'webauthn', 'e2ee', 'zeroize', 'hydration', 'rehydration', 'ssr', 'ssg', 'isr', 'spa',
      'pwa', 'mv3', 'esbuild', 'vite', 'vitest', 'playwright', 'pnpm', 'bun', 'deno', 'tauri',
      'rustup', 'cargo', 'clippy', 'serde', 'tokio', 'sqlite', 'postgres', 'postgresql',
      'lancedb', 'chromadb', 'qdrant', 'redis', 'valkey', 'kafka', 'nats', 'cloudflare',
      'wrangler', 'tailscale', 'wireguard', 'tmux', 'neovim', 'vscode', 'obsidian',
      'codebase', 'codebases', 'refactor', 'refactored', 'refactoring', 'linter', 'linting',
      'typecheck', 'typechecking', 'tsconfig', 'eslint', 'prettier', 'shim', 'polyfill',
      'polyfills', 'treeshaking', 'sourcemaps', 'hotreload', 'localhost', 'changelog',
      'backport', 'backported', 'hotpatch', 'dogfood', 'dogfooding', 'unblock', 'unblocked',
      'npx', 'sudo', 'nginx', 'hotfix', 'hotfixed', 'hotfixes', 'wifi', 'wi-fi', 'github',
      'gitlab', 'docker', 'kubernetes', 'linux', 'ubuntu', 'macos', 'cronjob', 'jsonc',
      'pandas', 'numpy', 'scipy', 'zsh', 'bash', 'stderr', 'stdin', 'stdout', 'argc', 'argv',
      'scanf', 'printf', 'sizeof', 'instanceof', 'typeof', 'nullptr', 'cashtag',
    ],
  },
  {
    id: 'finance_crypto',
    name: 'Finance, Markets & Crypto',
    tagline: 'Trading, startups, SaaS metrics & Web3 terms (hodl, wagmi, arr, ebitda, rugpull)',
    words: [
      'hodl', 'hodling', 'wagmi', 'ngmi', 'rugpull', 'rugpulled', 'airdrop', 'airdropped',
      'airdrops', 'defi', 'tradfi', 'cefi', 'dex', 'cex', 'amm', 'tvl', 'apy', 'apr',
      'staking', 'unstaking', 'slashing', 'mempool', 'mainnet', 'testnet', 'devnet',
      'multisig', 'seedphrase', 'coldwallet', 'stablecoin', 'stablecoins', 'altcoin',
      'altcoins', 'memecoin', 'memecoins', 'tokenomics', 'onchain', 'offchain', 'l2',
      'rollup', 'rollups', 'zk', 'zkp', 'ebitda', 'arr', 'mrr', 'nrr', 'cac', 'ltv',
      'arpu', 'churn', 'runway', 'capex', 'opex', 'cagr', 'ipo', 'spac', 'etf', 'etfs',
      'reit', 'reits', 'dcf', 'fintech', 'bootstrapped', 'bootstrapping', 'preseed',
      'termsheet', 'captable', 'vesting', 'cliff', 'dilutive', 'nondilutive', 'saas',
      'b2b', 'b2c', 'plg', 'gtm', 'icp', 'okr', 'okrs', 'kpi', 'kpis', 'roi', 'roas',
    ],
  },
  {
    id: 'trades_ops',
    name: 'Trades, Field Service & Ops',
    tagline: 'Home services, pressure/soft washing, contracting & operations terminology',
    words: [
      'softwash', 'softwashing', 'pressurewash', 'powerwash', 'downstreaming', 'downstreamed',
      'xjet', 'sh', 'surfactant', 'surfactants', 'efflorescence', 'oxidation', 'algicide',
      'hypochlorite', 'mildewcide', 'gloeocapsa', 'magma', 'lichen', 'stucco', 'soffit', 'soffits', 'fascia',
      'paver', 'pavers', 'hardscape', 'hardscaping', 'sealcoat', 'sealcoating', 'polymeric',
      'gpm', 'psi', 'skid', 'unloader', 'proportioner', 'injector', 'surfacecleaner',
      'hvac', 'condenser', 'evaporator', 'ductwork', 'subpanel', 'romex', 'gfci', 'afci',
      'pex', 'sharkbite', 'backflow', 'trenchless', 'hydrojetting', 'drywall', 'skimcoat',
      'backsplash', 'underlayment', 'flashing', 'ridgevent', 'joist', 'joists', 'subfloor',
      'sops', 'sop', 'crm', 'dispatching', 'upsell', 'upselling', 'crosssell', 'walkthrough',
      'punchlist', 'changeorder', 'subcontractor', 'subcontractors', 'workorder', 'workorders',
    ],
  },
] as const;

export const SLANG_GLOSSARY: readonly OfflineGlossaryEntry[] = [
  {
    term: 'lowkey',
    definition: 'Quietly, subtly, or somewhat — keeping something understated or partly secret.',
    example: 'I lowkey prefer working offline.',
    register: 'slang',
    professionalSwaps: ['quietly', 'subtly', 'somewhat'],
    sfw: true,
  },
  {
    term: 'highkey',
    definition: 'Openly, strongly, or unmistakably — the opposite of lowkey.',
    example: 'That release highkey saved us hours.',
    register: 'slang',
    professionalSwaps: ['strongly', 'openly', 'clearly'],
    sfw: true,
  },
  {
    term: 'no cap',
    definition: 'Honestly, for real, or without exaggeration ("cap" means a lie).',
    example: 'No cap, this runs faster locally than in the cloud.',
    register: 'slang',
    professionalSwaps: ['honestly', 'genuinely', 'frankly'],
    sfw: true,
  },
  {
    term: 'cooked',
    definition: 'Completely exhausted, ruined, overwhelmed, or out of good options (or "let them cook" = let them create something great).',
    example: 'If that deploy breaks before Friday, we are cooked.',
    register: 'slang',
    professionalSwaps: ['overwhelmed', 'in serious trouble', 'exhausted'],
    sfw: true,
  },
  {
    term: 'delulu',
    definition: 'Playfully delusional or unrealistically optimistic.',
    example: 'Thinking we can rewrite the whole app tonight is a bit delulu.',
    register: 'slang',
    professionalSwaps: ['unrealistic', 'overly optimistic'],
    sfw: true,
  },
  {
    term: 'rizz',
    definition: 'Charisma, charm, or smooth persuasive presence.',
    example: 'He had enough rizz to close the deal on the first call.',
    register: 'slang',
    professionalSwaps: ['charisma', 'rapport', 'charm'],
    sfw: true,
  },
  {
    term: 'bussin',
    definition: 'Exceptionally good, impressive, or delicious.',
    example: 'The new Emerald Matrix theme is bussin.',
    register: 'slang',
    professionalSwaps: ['excellent', 'outstanding', 'impressive'],
    sfw: true,
  },
  {
    term: 'mid',
    definition: 'Mediocre, average, or underwhelming.',
    example: 'Their paid tier felt pretty mid for $15 a month.',
    register: 'slang',
    professionalSwaps: ['mediocre', 'underwhelming', 'average'],
    sfw: true,
  },
  {
    term: 'based',
    definition: 'Confidently true to one’s principles; admirable or unapologetically grounded.',
    example: 'Shipping 100% open-source with zero paywalls is based.',
    register: 'slang',
    professionalSwaps: ['principled', 'admirable', 'commendable'],
    sfw: true,
  },
  {
    term: 'sus',
    definition: 'Suspicious, sketchy, or questionable.',
    example: 'An extension uploading every keystroke feels sus.',
    register: 'slang',
    professionalSwaps: ['suspicious', 'questionable', 'concerning'],
    sfw: true,
  },
  {
    term: 'bet',
    definition: 'Agreed, sounds good, or "you can count on it."',
    example: 'Meet at 2pm? Bet.',
    register: 'slang',
    professionalSwaps: ['agreed', 'confirmed', 'sounds good'],
    sfw: true,
  },
  {
    term: 'deadass',
    definition: 'Completely serious or genuinely.',
    example: 'Are you deadass shipping this tonight?',
    register: 'slang',
    professionalSwaps: ['seriously', 'genuinely', 'truly'],
    sfw: true,
  },
  {
    term: 'glazing',
    definition: 'Over-the-top flattery or excessive praise.',
    example: 'Stop glazing the vendor and check the actual benchmarks.',
    register: 'slang',
    professionalSwaps: ['overpraising', 'flattering excessively'],
    sfw: true,
  },
  {
    term: 'touch grass',
    definition: 'Take a break from screens and step outside to regain perspective.',
    example: 'After 12 hours of debugging, go touch grass.',
    register: 'slang',
    professionalSwaps: ['take a break', 'step away for a bit'],
    sfw: true,
  },
  {
    term: 'salty',
    definition: 'Bitter, resentful, or visibly annoyed over a setback.',
    example: 'No need to get salty about code review feedback.',
    register: 'slang',
    professionalSwaps: ['frustrated', 'resentful', 'upset'],
    sfw: true,
  },
  {
    term: 'ghosting',
    definition: 'Suddenly cutting off all communication without explanation.',
    example: 'The vendor started ghosting us after the renewal.',
    register: 'slang',
    professionalSwaps: ['going unresponsive', 'stopping communication'],
    sfw: true,
  },
  {
    term: 'flex',
    definition: 'A boast, show of strength, or proud demonstration.',
    example: 'Running full neural GEC offline is a huge flex.',
    register: 'slang',
    professionalSwaps: ['strength', 'advantage', 'highlight'],
    sfw: true,
  },
  {
    term: 'vibes',
    definition: 'Atmosphere, overall tone, or intuitive impression.',
    example: 'Great vibes in the kickoff meeting today.',
    register: 'slang',
    professionalSwaps: ['atmosphere', 'tone', 'energy'],
    sfw: true,
  },
  {
    term: 'clout',
    definition: 'Social influence, prestige, or online popularity.',
    example: 'They chased clout instead of building reliable software.',
    register: 'slang',
    professionalSwaps: ['influence', 'credibility', 'reach'],
    sfw: true,
  },
  {
    term: 'copium',
    definition: 'Rationalizing a bad outcome to feel better about it ("cope" + "opium").',
    example: 'Calling a 2-second lag a feature is pure copium.',
    register: 'slang',
    professionalSwaps: ['wishful thinking', 'rationalization'],
    sfw: true,
  },
  {
    term: 'goated',
    definition: 'Greatest of all time; top-tier.',
    example: 'That keyboard shortcut workflow is goated.',
    register: 'slang',
    professionalSwaps: ['top-tier', 'exceptional', 'best-in-class'],
    sfw: true,
  },
  {
    term: 'cringe',
    definition: 'Awkward, embarrassing, or try-hard.',
    example: 'Corporate buzzwords in cold emails feel cringe.',
    register: 'slang',
    professionalSwaps: ['awkward', 'off-putting', 'unnatural'],
    sfw: true,
  },
  {
    term: 'unhinged',
    definition: 'Wildly chaotic, absurd, or out of control (often humorous).',
    example: 'That legacy regex was completely unhinged.',
    register: 'slang',
    professionalSwaps: ['chaotic', 'erratic', 'unpredictable'],
    sfw: true,
  },
  {
    term: 'ratioed',
    definition: 'Receiving far more critical replies than likes/approvals on a social post.',
    example: 'Their price-hike announcement got ratioed immediately.',
    register: 'slang',
    professionalSwaps: ['widely criticized', 'heavily pushed back on'],
    sfw: true,
  },
  {
    term: 'ngl',
    definition: 'Abbreviation for "not gonna lie" — signaling candid honesty.',
    example: 'Ngl, the local WASM speed surprised me.',
    register: 'slang',
    professionalSwaps: ['honestly', 'candidly', 'to be frank'],
    sfw: true,
  },
  {
    term: 'tbh',
    definition: 'Abbreviation for "to be honest."',
    example: 'Tbh, we should cut the extra meeting.',
    register: 'slang',
    professionalSwaps: ['to be honest', 'candidly'],
    sfw: true,
  },
  {
    term: 'imo',
    definition: 'Abbreviation for "in my opinion."',
    example: 'Imo, offline-first is the right default.',
    register: 'slang',
    professionalSwaps: ['in my view', 'in my opinion'],
    sfw: true,
  },
  {
    term: 'iykyk',
    definition: 'Abbreviation for "if you know, you know" — referencing an inside joke or shared experience.',
    example: 'Debugging Chrome MV3 service workers at 5am, iykyk.',
    register: 'slang',
    professionalSwaps: ['as you may know'],
    sfw: true,
  },
  {
    term: 'tldr',
    definition: 'Too Long; Didn’t Read — a quick executive summary.',
    example: 'TLDR: we cut latency by 80%.',
    register: 'slang',
    professionalSwaps: ['summary', 'in brief'],
    sfw: true,
  },
  {
    term: 'bruh',
    definition: 'Casual exclamation of disbelief, exasperation, or camaraderie ("bro").',
    example: 'Bruh, the build failed over one missing semicolon.',
    register: 'slang',
    professionalSwaps: ['honestly', 'surprisingly'],
    sfw: true,
  },
  {
    term: 'fam',
    definition: 'Close friends, team, or community ("family").',
    example: 'Appreciate the quick review, fam.',
    register: 'slang',
    professionalSwaps: ['team', 'everyone'],
    sfw: true,
  },
  {
    term: 'finna',
    definition: 'About to / fixing to do something.',
    example: 'I am finna push the release branch.',
    register: 'slang',
    professionalSwaps: ['about to', 'planning to'],
    sfw: true,
  },
  {
    term: 'tryna',
    definition: 'Informal contraction of "trying to."',
    example: 'We are tryna keep the bundle lightweight.',
    register: 'slang',
    professionalSwaps: ['trying to', 'aiming to'],
    sfw: true,
  },
  {
    term: 'yeet',
    definition: 'To throw, discard, or launch something forcefully or decisively.',
    example: 'Let’s yeet that deprecated dependency.',
    register: 'slang',
    professionalSwaps: ['remove', 'discard', 'drop'],
    sfw: true,
  },
  {
    term: 'clutch',
    definition: 'Performing brilliantly under extreme pressure or at the last second.',
    example: 'That hotfix before the demo was clutch.',
    register: 'gaming',
    professionalSwaps: ['decisive', 'critical', 'well-timed'],
    sfw: true,
  },
  {
    term: 'nerf',
    definition: 'To intentionally weaken or scale back an overpowered feature or ability.',
    example: 'They nerfed the free tier down to 50 checks.',
    register: 'gaming',
    professionalSwaps: ['reduce', 'restrict', 'scale back'],
    sfw: true,
  },
  {
    term: 'buff',
    definition: 'To strengthen, improve, or boost a capability.',
    example: 'We buffed the offline context engine with 14 new rules.',
    register: 'gaming',
    professionalSwaps: ['enhance', 'strengthen', 'improve'],
    sfw: true,
  },
  {
    term: 'aggro',
    definition: 'Hostile attention or aggressive behavior (originally drawing enemy attacks in games).',
    example: 'No need to get aggro in the thread.',
    register: 'gaming',
    professionalSwaps: ['confrontational', 'aggressive'],
    sfw: true,
  },
  {
    term: 'meta',
    definition: 'Most Effective Tactics Available — the currently dominant strategy or convention.',
    example: 'Local-first SLMs are the new browser AI meta.',
    register: 'gaming',
    professionalSwaps: ['standard approach', 'best practice'],
    sfw: true,
  },
  {
    term: 'griefing',
    definition: 'Deliberately disrupting or sabotaging others’ experience.',
    example: 'Spam bots were griefing the issue tracker.',
    register: 'gaming',
    professionalSwaps: ['disrupting', 'sabotaging'],
    sfw: true,
  },
  {
    term: 'tilted',
    definition: 'Emotionally rattled or frustrated, leading to poor decisions.',
    example: 'Step away for 5 minutes if that bug has you tilted.',
    register: 'gaming',
    professionalSwaps: ['frustrated', 'flustered'],
    sfw: true,
  },
  {
    term: 'idempotent',
    definition: 'An operation that produces the same result whether executed once or multiple times.',
    example: 'Make the webhook handler idempotent.',
    register: 'tech',
    sfw: true,
  },
  {
    term: 'monorepo',
    definition: 'A single version-controlled repository housing multiple related packages or apps.',
    example: 'AIM Grammar is a TypeScript monorepo.',
    register: 'tech',
    sfw: true,
  },
  {
    term: 'dogfooding',
    definition: 'Using your own product internally every day to discover real-world rough edges.',
    example: 'Dogfooding v0.3 caught the WebGPU T5 bug immediately.',
    register: 'tech',
    professionalSwaps: ['testing internally', 'using internally'],
    sfw: true,
  },
  {
    term: 'lgtm',
    definition: 'Looks Good To Me — standard code review approval shorthand.',
    example: 'Tests pass and diff is clean — LGTM.',
    register: 'tech',
    professionalSwaps: ['approved', 'looks good to me'],
    sfw: true,
  },
  {
    term: 'hodl',
    definition: 'Hold On for Dear Life — holding an asset long-term through volatility.',
    example: 'Long-term builders just hodl through market noise.',
    register: 'slang',
    professionalSwaps: ['hold long-term'],
    sfw: true,
  },
  {
    term: 'rugpull',
    definition: 'Abruptly abandoning a project or breaking promises after taking users’ trust or funds.',
    example: 'Paywalling previously free features feels like a rugpull.',
    register: 'slang',
    professionalSwaps: ['abrupt reversal', 'bait-and-switch'],
    sfw: true,
  },
  {
    term: 'fomo',
    definition: 'Fear Of Missing Out — anxiety that others are having a more rewarding experience or opportunity.',
    example: 'Don’t rewrite your stack out of FOMO.',
    register: 'slang',
    professionalSwaps: ['fear of missing out', 'urgency'],
    sfw: true,
  },
];

const PACK_MAP = new Map<LexiconPackId, LexiconPackSpec>(
  LEXICON_PACKS.map((p) => [p.id, p]),
);

const GLOSSARY_MAP = new Map<string, OfflineGlossaryEntry>(
  SLANG_GLOSSARY.map((entry) => [entry.term.toLowerCase(), entry]),
);

export function getLexiconPackSpec(id: LexiconPackId): LexiconPackSpec | undefined {
  return PACK_MAP.get(id);
}

/**
 * Returns deduplicated lowercase words from all enabled Living Language packs.
 */
export function getEnabledLexiconWords(packIds: readonly LexiconPackId[] = []): string[] {
  const out = new Set<string>();
  for (const id of packIds) {
    const pack = PACK_MAP.get(id);
    if (!pack) continue;
    for (const w of pack.words) {
      out.add(w);
    }
  }
  return Array.from(out);
}

/**
 * Looks up a word or short phrase in the offline Living Language & Slang Glossary.
 */
export function lookupOfflineSlang(rawTerm: string): SlangLookupResult | null {
  const normalized = rawTerm.trim().toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
  if (!normalized) return null;
  const entry = GLOSSARY_MAP.get(normalized);
  if (!entry) return null;
  return {
    term: entry.term,
    normalized,
    definition: entry.definition,
    example: entry.example,
    register: entry.register,
    professionalSwaps: entry.professionalSwaps ? [...entry.professionalSwaps] : undefined,
    source: 'offline_glossary',
    sfw: entry.sfw,
  };
}
