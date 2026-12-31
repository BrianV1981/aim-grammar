import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, importUserData, mergeSettings } from '../src/storage.js';

describe('QA Phase 1 Core Security Hardening (#92 BUG-11)', () => {
  it('blocks unsafe prototype keys in siteRegisters and siteLanguages via mergeSettings and importUserData', () => {
    const poisoned = JSON.parse(
      JSON.stringify({
        siteRegisters: {
          constructor: 'casual',
          toString: 'professional',
          prototype: 'technical',
          '__proto__': 'casual',
          'docs.example.com': 'technical',
        },
        siteLanguages: {
          constructor: 'fr',
          toString: 'de',
          valueOf: 'es',
          '__proto__': 'fr',
          'mail.example.com': 'es',
        },
      }),
    );

    const merged = mergeSettings(poisoned);
    expect(Object.hasOwn(merged.siteRegisters, 'constructor')).toBe(false);
    expect(Object.hasOwn(merged.siteRegisters, 'tostring')).toBe(false);
    expect(Object.hasOwn(merged.siteRegisters, 'toString')).toBe(false);
    expect(Object.hasOwn(merged.siteRegisters, 'prototype')).toBe(false);
    expect(merged.siteRegisters['docs.example.com']).toBe('technical');

    expect(Object.hasOwn(merged.siteLanguages, 'constructor')).toBe(false);
    expect(Object.hasOwn(merged.siteLanguages, 'tostring')).toBe(false);
    expect(Object.hasOwn(merged.siteLanguages, 'toString')).toBe(false);
    expect(Object.hasOwn(merged.siteLanguages, 'valueof')).toBe(false);
    expect(merged.siteLanguages['mail.example.com']).toBe('es');

    const backupJson = JSON.stringify({
      version: 1,
      exportedAt: Date.now(),
      settings: poisoned,
    });
    const imported = importUserData(backupJson, DEFAULT_SETTINGS);
    expect(Object.hasOwn(imported.settings.siteRegisters, 'constructor')).toBe(false);
    expect(Object.hasOwn(imported.settings.siteRegisters, 'tostring')).toBe(false);
    expect(Object.hasOwn(imported.settings.siteLanguages, 'constructor')).toBe(false);
    expect(Object.hasOwn(imported.settings.siteLanguages, 'tostring')).toBe(false);
    expect(imported.settings.siteRegisters['docs.example.com']).toBe('technical');
    expect(imported.settings.siteLanguages['mail.example.com']).toBe('es');
  });
});
