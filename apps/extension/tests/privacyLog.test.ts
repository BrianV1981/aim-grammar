import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearPrivacyAudit,
  formatBytes,
  loadPrivacyAudit,
  recordPrivacyAuditEvent,
} from '../src/shared/privacyLog.js';

const store: Record<string, unknown> = {};
(globalThis as unknown as { chrome: unknown }).chrome = {
  storage: {
    local: {
      get: vi.fn(async (key: string) => ({ [key]: store[key] })),
      set: vi.fn(async (obj: Record<string, unknown>) => Object.assign(store, obj)),
    },
  },
};

describe('Phase D (#24): Verifiable Privacy Firewall & Audit Log', () => {
  beforeEach(async () => {
    for (const k of Object.keys(store)) delete store[k];
    await clearPrivacyAudit();
  });

  it('keeps external bytes at 0 B for localhost Ollama calls and counts external bytes accurately', async () => {
    await recordPrivacyAuditEvent({
      urlOrHost: 'http://localhost:11434/api/chat',
      action: 'local_server_ai',
      bytesSent: 420,
      summary: 'Local Ollama rewrite',
    });

    let audit = await loadPrivacyAudit();
    expect(audit.totalExternalBytes).toBe(0);
    expect(audit.sessionExternalBytes).toBe(0);
    expect(audit.events).toHaveLength(1);
    expect(formatBytes(audit.totalExternalBytes)).toBe('0 B');

    await recordPrivacyAuditEvent({
      urlOrHost: 'https://api.urbandictionary.com/v0/define',
      action: 'live_slang',
      bytesSent: 1500,
      summary: 'Opt-in slang lookup',
    });

    audit = await loadPrivacyAudit();
    expect(audit.totalExternalBytes).toBe(1500);
    expect(formatBytes(audit.totalExternalBytes)).toBe('1.5 KB');

    const cleared = await clearPrivacyAudit();
    expect(cleared.totalExternalBytes).toBe(0);
    expect(cleared.events).toHaveLength(0);
  });
});
