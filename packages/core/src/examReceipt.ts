import type { IssueCategory, VoiceDnaProfile } from './types.js';

export interface ExamSafeEditEntry {
  timestamp: number;
  hostname: string;
  ruleId: string;
  category: IssueCategory;
  problemText: string;
  replacementText: string;
  engine: 'tier0_deterministic';
}

export interface ExamSafeSessionLog {
  sessionId: string;
  startedAt: number;
  updatedAt: number;
  generativeRewritesCount: number;
  entries: ExamSafeEditEntry[];
}

export interface HumanAuthorshipReceipt {
  version: 1;
  receiptType: 'aim-grammar-zero-ai-proof';
  generatedAt: string;
  sessionId: string;
  examSafeModeActive: boolean;
  verdict: 'VERIFIED_ZERO_AI' | 'GENERATIVE_EDITS_RECORDED';
  summary: {
    totalDeterministicFixes: number;
    spellingFixes: number;
    punctuationFixes: number;
    grammarFixes: number;
    generativeRewritesCount: number;
    externalNetworkBytes: number;
  };
  voiceDna: VoiceDnaProfile;
  integrityHashSha256Hex?: string;
  edits: ExamSafeEditEntry[];
}

const MAX_RECEIPT_ENTRIES = 200;

export function createEmptyExamSession(now = Date.now()): ExamSafeSessionLog {
  const suffix = Math.floor(now % 1_000_000)
    .toString(36)
    .padStart(4, '0');
  return {
    sessionId: `exam-${new Date(now).toISOString().slice(0, 10)}-${suffix}`,
    startedAt: now,
    updatedAt: now,
    generativeRewritesCount: 0,
    entries: [],
  };
}

export function sanitizeExamSession(raw: unknown): ExamSafeSessionLog {
  if (!raw || typeof raw !== 'object') return createEmptyExamSession();
  const obj = raw as Partial<ExamSafeSessionLog>;
  const startedAt = typeof obj.startedAt === 'number' && obj.startedAt > 0 ? obj.startedAt : Date.now();
  const entries: ExamSafeEditEntry[] = Array.isArray(obj.entries)
    ? obj.entries
        .filter(
          (e): e is ExamSafeEditEntry =>
            Boolean(e) &&
            typeof e === 'object' &&
            typeof e.ruleId === 'string' &&
            typeof e.problemText === 'string' &&
            typeof e.replacementText === 'string',
        )
        .slice(0, MAX_RECEIPT_ENTRIES)
        .map((e) => ({
          timestamp: typeof e.timestamp === 'number' ? e.timestamp : startedAt,
          hostname: typeof e.hostname === 'string' ? e.hostname : 'local',
          ruleId: e.ruleId,
          category: e.category ?? 'spelling',
          problemText: e.problemText.slice(0, 120),
          replacementText: e.replacementText.slice(0, 120),
          engine: 'tier0_deterministic' as const,
        }))
    : [];

  return {
    sessionId:
      typeof obj.sessionId === 'string' && obj.sessionId.trim()
        ? obj.sessionId.trim()
        : createEmptyExamSession(startedAt).sessionId,
    startedAt,
    updatedAt: typeof obj.updatedAt === 'number' && obj.updatedAt >= startedAt ? obj.updatedAt : startedAt,
    generativeRewritesCount:
      typeof obj.generativeRewritesCount === 'number' && obj.generativeRewritesCount >= 0
        ? Math.floor(obj.generativeRewritesCount)
        : 0,
    entries,
  };
}

export function recordExamSafeEdit(
  session: ExamSafeSessionLog,
  edit: Omit<ExamSafeEditEntry, 'engine' | 'timestamp'> & { timestamp?: number },
  now = Date.now(),
): ExamSafeSessionLog {
  const entry: ExamSafeEditEntry = {
    timestamp: edit.timestamp ?? now,
    hostname: (edit.hostname || 'local').trim() || 'local',
    ruleId: edit.ruleId,
    category: edit.category,
    problemText: edit.problemText.slice(0, 120),
    replacementText: edit.replacementText.slice(0, 120),
    engine: 'tier0_deterministic',
  };
  return {
    ...session,
    updatedAt: Math.max(session.updatedAt, entry.timestamp),
    entries: [entry, ...session.entries].slice(0, MAX_RECEIPT_ENTRIES),
  };
}

export function recordGenerativeRewriteEvent(
  session: ExamSafeSessionLog,
  now = Date.now(),
): ExamSafeSessionLog {
  return {
    ...session,
    updatedAt: Math.max(session.updatedAt, now),
    generativeRewritesCount: session.generativeRewritesCount + 1,
  };
}

export function buildHumanAuthorshipReceipt(
  session: ExamSafeSessionLog,
  options: {
    examSafeModeActive: boolean;
    voiceDna: VoiceDnaProfile;
    externalNetworkBytes: number;
    now?: number;
  },
): HumanAuthorshipReceipt {
  const now = options.now ?? Date.now();
  const safeExternalBytes = Math.max(0, Math.floor(options.externalNetworkBytes || 0));
  const spellingFixes = session.entries.filter((e) => e.category === 'spelling').length;
  const punctuationFixes = session.entries.filter((e) => e.category === 'punctuation').length;
  const grammarFixes = session.entries.length - spellingFixes - punctuationFixes;

  const verdict: HumanAuthorshipReceipt['verdict'] =
    session.generativeRewritesCount === 0 && safeExternalBytes === 0
      ? 'VERIFIED_ZERO_AI'
      : 'GENERATIVE_EDITS_RECORDED';

  return {
    version: 1,
    receiptType: 'aim-grammar-zero-ai-proof',
    generatedAt: new Date(now).toISOString(),
    sessionId: session.sessionId,
    examSafeModeActive: options.examSafeModeActive,
    verdict,
    summary: {
      totalDeterministicFixes: session.entries.length,
      spellingFixes,
      punctuationFixes,
      grammarFixes,
      generativeRewritesCount: session.generativeRewritesCount,
      externalNetworkBytes: safeExternalBytes,
    },
    voiceDna: { ...options.voiceDna },
    edits: session.entries.map((e) => ({ ...e })),
  };
}

/**
 * Computes a tamper-evident SHA-256 integrity digest (unkeyed checksum) over the canonical JSON
 * payload of a HumanAuthorshipReceipt.
 */
export async function signHumanAuthorshipReceipt(
  receipt: HumanAuthorshipReceipt,
): Promise<HumanAuthorshipReceipt> {
  const { integrityHashSha256Hex: _existing, ...payload } = receipt;
  const canonical = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(canonical);

  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return { ...payload, integrityHashSha256Hex: hex };
  }
  return payload;
}

export function formatHumanAuthorshipReceiptMarkdown(receipt: HumanAuthorshipReceipt): string {
  const lines: string[] = [
    '# AIM Grammar — Human-Authorship & Zero-AI Edit Receipt',
    '',
    `- **Verdict:** \`${receipt.verdict}\``,
    `- **Session ID:** \`${receipt.sessionId}\``,
    `- **Generated:** ${receipt.generatedAt}`,
    `- **Academic Exam-Safe Lock:** ${receipt.examSafeModeActive ? 'ACTIVE (Tier 0 deterministic rules only)' : 'OFF'}`,
    `- **Generative AI Rewrites:** **${receipt.summary.generativeRewritesCount}**`,
    `- **External Network Egress:** **${receipt.summary.externalNetworkBytes} B**`,
    `- **Deterministic Fixes Applied:** ${receipt.summary.totalDeterministicFixes} (${receipt.summary.spellingFixes} spelling, ${receipt.summary.punctuationFixes} punctuation, ${receipt.summary.grammarFixes} grammar)`,
    `- **Voice DNA Cadence:** ${receipt.voiceDna.styleTag} (~${receipt.voiceDna.avgSentenceWords} words/sentence, ${Math.round(receipt.voiceDna.contractionRatio * 100)}% contractions, ${receipt.voiceDna.samplesAnalyzed} samples)`,
  ];

  if (receipt.integrityHashSha256Hex) {
    lines.push(`- **SHA-256 Integrity Digest:** \`${receipt.integrityHashSha256Hex}\``);
  }

  lines.push('', '## Deterministic Edit Log', '');
  if (receipt.edits.length === 0) {
    lines.push('_No deterministic fixes recorded in this session yet._');
  } else {
    lines.push('| Timestamp (UTC) | Site | Rule | Category | Original | Deterministic Fix |');
    lines.push('|---|---|---|---|---|---|');
    for (const edit of receipt.edits) {
      const ts = new Date(edit.timestamp).toISOString();
      const orig = edit.problemText.replace(/\|/g, '\\|');
      const rep = (edit.replacementText || '(removed)').replace(/\|/g, '\\|');
      lines.push(`| ${ts} | ${edit.hostname} | \`${edit.ruleId}\` | ${edit.category} | \`${orig}\` | \`${rep}\` |`);
    }
  }
  lines.push('');
  return lines.join('\n');
}
