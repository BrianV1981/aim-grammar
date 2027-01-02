export interface PrivacyAuditEvent {
  id: string;
  timestamp: number;
  host: string;
  action:
    | 'cloud_ai'
    | 'local_server_ai'
    | 'model_download'
    | 'live_slang'
    | 'update_check'
    | 'external_glossary_fetch';
  bytesSent: number;
  summary: string;
}

export interface PrivacyAuditState {
  totalExternalBytes: number;
  sessionExternalBytes: number;
  events: PrivacyAuditEvent[];
}

const AUDIT_KEY = 'aim_grammar_privacy_audit_v1';
const MAX_EVENTS = 100;
let sessionExternalBytes = 0;

const utf8Encoder = new TextEncoder();

export function utf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).length;
}

function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h.endsWith('.localhost');
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function loadPrivacyAudit(): Promise<PrivacyAuditState> {
  try {
    const stored = await chrome.storage.local.get(AUDIT_KEY);
    const raw = stored[AUDIT_KEY] as { totalExternalBytes?: number; events?: PrivacyAuditEvent[] } | undefined;
    return {
      totalExternalBytes: typeof raw?.totalExternalBytes === 'number' ? raw.totalExternalBytes : 0,
      sessionExternalBytes,
      events: Array.isArray(raw?.events) ? raw.events : [],
    };
  } catch {
    return { totalExternalBytes: 0, sessionExternalBytes, events: [] };
  }
}

export async function recordPrivacyAuditEvent(input: {
  urlOrHost: string;
  action: PrivacyAuditEvent['action'];
  bytesSent: number;
  summary: string;
}): Promise<PrivacyAuditState> {
  let host = input.urlOrHost;
  try {
    if (host.includes('://')) {
      host = new URL(host).hostname;
    }
  } catch {
    // keep raw host
  }

  const safeBytes = Math.max(0, Math.floor(input.bytesSent));
  const isExternal = !isLoopbackHost(host);
  if (isExternal) {
    sessionExternalBytes += safeBytes;
  }

  const current = await loadPrivacyAudit();
  const event: PrivacyAuditEvent = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    host,
    action: input.action,
    bytesSent: safeBytes,
    summary: input.summary.slice(0, 120),
  };

  const nextTotal = isExternal ? current.totalExternalBytes + safeBytes : current.totalExternalBytes;
  const nextEvents = [event, ...current.events].slice(0, MAX_EVENTS);

  await chrome.storage.local.set({
    [AUDIT_KEY]: {
      totalExternalBytes: nextTotal,
      events: nextEvents,
    },
  });

  return {
    totalExternalBytes: nextTotal,
    sessionExternalBytes,
    events: nextEvents,
  };
}

export async function clearPrivacyAudit(): Promise<PrivacyAuditState> {
  sessionExternalBytes = 0;
  await chrome.storage.local.set({
    [AUDIT_KEY]: { totalExternalBytes: 0, events: [] },
  });
  return { totalExternalBytes: 0, sessionExternalBytes: 0, events: [] };
}
