import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  computeBulkFix,
  detectTextLanguage,
  lintWithMultilingualPack,
  mergeSettings,
  parseMultilingualPackJson,
  resolveEffectiveLanguage,
  toContentScriptSettings,
} from '../src/index.js';

const PACKS_DIR = resolve(process.cwd(), 'packs');

describe('#53: Opt-In Multilingual Language Packs (Spanish, French, German)', () => {
  it('defaults enabledLanguages to empty (zero overhead for English-only users) and sanitizes settings', () => {
    expect(DEFAULT_SETTINGS.enabledLanguages).toEqual([]);
    expect(DEFAULT_SETTINGS.siteLanguages).toEqual({});

    const merged = mergeSettings({
      enabledLanguages: ['es', 'fr', 'bogus' as unknown as 'de'],
      siteLanguages: { 'docs.example.com': 'de', 'bad.com': 'zz' as unknown as 'en' },
    });
    expect(merged.enabledLanguages).toEqual(['es', 'fr']);
    expect(merged.siteLanguages).toEqual({ 'docs.example.com': 'de' });
    expect(toContentScriptSettings(merged).enabledLanguages).toEqual(['es', 'fr']);
  });

  it('auto-detects Spanish, French, German, and English cleanly offline', () => {
    expect(detectTextLanguage('Hola, necesito informacion sobre la configuracion del sistema.')).toBe('es');
    expect(detectTextLanguage("Bonjour, nous voulons verifier la securite du systeme aujourd'hui.")).toBe('fr');
    expect(detectTextLanguage('Hallo, wir koennen die Einstellungen fuer das System spaeter aendern.')).toBe('de');
    expect(detectTextLanguage('We should ship this clean update today without any cloud calls.')).toBe('en');

    // Respects opt-in boundary: Spanish text stays 'en' unless 'es' is enabled or explicitly selected
    expect(resolveEffectiveLanguage('Hola, necesito informacion sobre la configuracion.', 'auto', [])).toBe('en');
    expect(resolveEffectiveLanguage('Hola, necesito informacion sobre la configuracion.', 'auto', ['es'])).toBe('es');
    expect(resolveEffectiveLanguage('Hola, necesito informacion.', 'es', [])).toBe('es');
  });

  it('lints and bulk-fixes Spanish (es) accents, contractions, and repeated words offline while masking code', () => {
    const esPack = parseMultilingualPackJson(readFileSync(join(PACKS_DIR, 'es.json'), 'utf8'));
    const input =
      'Hola, necesito informacion rapida a el final de el dia y tambien revisa `configuracion_id` porfavor.';
    const issues = lintWithMultilingualPack(input, esPack, { syntaxMasking: true });
    const bulk = computeBulkFix(input, issues, 'safe');

    expect(bulk.fixedText).toContain('información');
    expect(bulk.fixedText).toContain('al final del día');
    expect(bulk.fixedText).toContain('también');
    expect(bulk.fixedText).toContain('por favor');
    // Masked inline code must remain untouched
    expect(bulk.fixedText).toContain('`configuracion_id`');
  });

  it('lints and bulk-fixes French (fr) diacritics, contractions, and common errors offline', () => {
    const frPack = parseMultilingualPackJson(readFileSync(join(PACKS_DIR, 'fr.json'), 'utf8'));
    const input =
      "Bonjour, nous devons verifier les parametres aujourdhui comme même a le bureau de le directeur.";
    const issues = lintWithMultilingualPack(input, frPack, { syntaxMasking: true });
    const bulk = computeBulkFix(input, issues, 'safe');

    expect(bulk.fixedText).toContain('vérifier');
    expect(bulk.fixedText).toContain('paramètres');
    expect(bulk.fixedText).toContain("aujourd'hui");
    expect(bulk.fixedText).toContain('quand même');
  });

  it('lints and bulk-fixes German (de) umlauts, noun casing, and grammar rules offline', () => {
    const dePack = parseMultilingualPackJson(readFileSync(join(PACKS_DIR, 'de.json'), 'utf8'));
    const input =
      'Wir koennen die einstellungen fuer das system spaeter aendern, seid gestern ist das die einzigste loesung.';
    const issues = lintWithMultilingualPack(input, dePack, { syntaxMasking: true });
    const bulk = computeBulkFix(input, issues, 'safe');

    expect(bulk.fixedText).toContain('können');
    expect(bulk.fixedText).toContain('Einstellungen');
    expect(bulk.fixedText).toContain('für');
    expect(bulk.fixedText).toContain('später');
    expect(bulk.fixedText).toContain('ändern');
    expect(bulk.fixedText).toContain('seit gestern');
    expect(bulk.fixedText).toContain('einzige');
    expect(bulk.fixedText).toContain('Lösung');
  });
});
