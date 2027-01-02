import {
  Dialect,
  LocalLinter,
  SuggestionKind,
  createBinaryModuleFromUrl,
  type BinaryModule,
  type Lint,
  type Linter,
  type Suggestion,
} from 'harper.js';
import { runAiSlopRules } from './aiSlopRules.js';
import { getCartridgeDictionaryWords, runStyleCartridges } from './cartridges.js';
import {
  detectAccidentalSplitWords,
  detectMergedWords,
  detectSpaceShiftWords,
  detectStrayPunctuationWords,
  runContextGrammarRules,
} from './contextRules.js';
import {
  CORE_TWO_CHAR_ENGLISH_WORDS,
  IDIOMATIC_TWO_WORD_SPLITS,
  getOfflineBigramStrength,
  getWordFrequencyRank,
  getWordFrequencyTier,
} from './contextualLm.js';
import { getEnabledLexiconWords } from './lexicons.js';
import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import { detectTextLanguage } from './multilingual.js';
import {
  CORE_KNOWN_PROFILE_RULE_IDS,
  EMPTY_MERGED_ENGLISH_PROFILE,
  applyEnglishProfileToIssues,
  isSpanProtectedByProfile,
  mergeEnglishProfileLayers,
} from './profiles.js';
import { runCodeSwitchingShield } from './registerShield.js';
import {
  CURATED_THUMB_TYPO_TARGETS,
  extractContextWindow,
  keyboardWeightedDistance,
  rerankSpellingSuggestions,
  shouldPreferSpellCheckOverSplit,
  solveSpellingIssuesIteratively,
} from './reranker.js';
import { buildGrammarLesson, mapLintKindToCategory } from './tutor.js';
import type {
  AimStyleCartridge,
  EnglishDialect,
  EnglishProfileLayer,
  GrammarIssue,
  IssueSuggestion,
  LexiconPackId,
  MergedEnglishProfile,
  SuggestionActionKind,
  TextSpan,
  WritingRegister,
} from './types.js';

const SAFE_BULK_FIX_KINDS = new Set([
  'Spelling',
]);

const SAFE_BULK_FIX_RULES = new Set([
  'SpellCheck',
  'The',
  'AnA',
  'RepeatedWords',
  'SentenceCapitalization',
  'CapitalizePersonalPronouns',
  'OrthographicConsistency',
  'WrongApostrophe',
  'Spaces',
  'CommaFixes',
  'CorrectNumberSuffix',
  'UnclosedQuotes',
  'InflectedVerbAfterTo',
  'AdjectiveDoubleDegree',
  'ModalBeAdjective',
  'OneOfTheSingular',
  'LongTimeAgo',
  'FewUnitsOfTimeAgo',
  'ArriveTo',
  'CompoundNouns',
  'PronounVerbAgreement',
  'PronounInflectionBe',
  'ItsPossessive',
  'TheyreToTheir',
  'DidPast',
  'SplitWords',
  'TransposedSpace',
  'InThe',
  'Someone',
  'Everyone',
  'Everybody',
  'Myself',
  'Cant',
  'Lots',
  'DiscourseMarkers',
]);

// Stylistic / typographic churn rules that stay visible as hover suggestions but are
// held out of 1-click bulk autocorrect to preserve user punctuation & formatting intent (#81).
const STYLISTIC_CHURN_HOLD_RULES = new Set([
  'OkToOkay',
  'RedundantThat',
  'Dashes',
  'NumericRangeEnDash',
  'UseEllipsisCharacter',
  'NoFrenchSpaces',
  'AndIn',
]);

// Calendar days, months, and major languages — exempt from Proper-Noun SpellCheck hold (#111/#114)
// so typos like "Firday"->"Friday", "Tueday"->"Tuesday", "Octber"->"October", "Enlish"->"English" still fix.
const CALENDAR_AND_LANGUAGE_WORDS = new Set([
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december',
  'english', 'spanish', 'french', 'german', 'italian', 'portuguese',
  'chinese', 'japanese', 'korean', 'russian', 'arabic', 'hindi',
]);

// European nobiliary surname particles (e.g. "van der Berg", "de la Cruz", "von Neumann")
const SURNAME_PARTICLES = new Set([
  'van', 'von', 'der', 'den', 'de', 'del', 'della', 'di', 'da', 'dos', 'das', 'du', 'des', 'la', 'le', 'ter', 'ten',
]);

// Formal sentence-initial discourse markers allowed for 1-click comma insertion ("However," / "Therefore,"),
// while casual/mid-sentence markers like "also" stay advisory hover suggestions (#81).
const SAFE_SENTENCE_INITIAL_DISCOURSE_MARKERS = new Set([
  'However', 'Therefore', 'Hence', 'Instead', 'Furthermore', 'Moreover',
  'Meanwhile', 'Nevertheless', 'Consequently', 'Additionally', 'Finally',
  'Overall', 'Similarly', 'Otherwise', 'Thus', 'Indeed', 'Accordingly',
]);

// Universal everyday units, real nouns missing from Harper, and casual mobile SMS shorthands (#81, #82)
// so SpellCheck never mangles "mins"->"miss", "pavers"->"pacers", "u"->"up", "ur"->"up", "pls"->"plus", etc.
export const MOBILE_EVERYDAY_SAFELIST = new Set([
  'mins', 'min', 'hrs', 'secs', 'wks', 'wk', 'yrs', 'yr', 'sqft',
  'pavers', 'infrastructures', 'likeability',
  'venmo', 'zelle', 'cashapp', 'paypal', 'etsy', 'publix',
  'u', 'ur', 'rn', 'imma', 'idk', 'btw', 'thx', 'lmk', 'pls', 'plz',
  'bday', 'tmrw', 'prolly', 'msg', 'msgs', 'pic', 'pics', 'tho', 'cuz',
  'tbh', 'imo', 'imho', 'fyi', 'asap', 'brb', 'omg', 'smh', 'nvm', 'np',
  'ty', 'yw', 'dm', 'dms', 'afaik', 'irl', 'kbd', 'convo', 'convos', 'fav', 'fave',
  // #113 expanded everyday casual / slang / common interjections
  'gtg', 'omw', 'iirc', 'fwiw', 'nxt', 'tysm', 'wanna', 'gonna', 'gotta', 'kinda', 'sorta',
  'yall', 'fr', 'ngl', 'hola', 'aloha', 'bonjour', 'merci', 'gracias', 'danke', 'ciao',
  'oof', 'woah', 'eww', 'b4', 'ppl', 'rlly', 'obvi', 'luv', 'aight', 'ikr', 'jk', 'probs', 'wut',
  "i'ma", 'ima', "'tis", "'twas", 'tis', 'twas', "what're", "where're", "who're", "how're",
  'chillin', 'vibin', 'goin', 'nothin', 'somethin', 'doin', 'tryin', 'comin', 'lookin', 'feelin',
  'hangin', 'talkin', 'walkin', 'workin', 'runnin', 'playin', 'stayin', 'gettin', 'makin', 'takin', 'thinkin',
  'gg', 'wp', 'nerf', 'cashtag',
  // #113 everyday medical, legal, food & trades terms that Harper mangles into unrelated words
  'hypochlorite', 'afebrile', 'lisinopril', 'albuterol', 'sertraline', 'metformin',
  'echocardiogram', 'emesis', 'gastroenterology', 'endocrinology', 'coli',
  'indemnitee', 'indemnitor', 'certiorari', 'grantor', 'grantee', 'laches',
  'pollo', 'pescado', 'carne',
]);

// Cross-dialect British/Commonwealth spellings that are silently accepted across all English
// dialects (#105, #113, #129 Q4 reconciliation).
//
// Intentional two-tier dialect design (Q4):
//   1. UNIVERSAL_VARIANT_SAFELIST (silent acceptance): asymmetric homographs (cheque/check,
//      tyre/tire, kerb/curb, storey/story, draught/draft, programme/program) and Commonwealth
//      forms that Harper's American dictionary would otherwise mangle into unrelated English words
//      (e.g. kerb->herb, gaol->goal, sceptic->septic, plough->plush) plus core -ise/-t forms
//      locked by existing American-default regression suites.
//   2. Educational Dialect Tutor demotion (`isBritishToAmericanVariant` under `American`;
//      `isAmericanToCommonwealthVariant` under `British`/`Canadian`/`Australian`/`Indian`):
//      productive 1:1 regional spelling pairs (-our/-or, -re/-er, -ce/-se, -ll-/-l-, -wards/-ward,
//      -ae-/-oe-/-e-, -logue/-log, judgement/judgment, enquire/inquire, etc.) surface as non-auto
//      hover suggestions (`safeForBulkFix: false`, `safeForSpellingFix: false`) with a Tutor card.
export const UNIVERSAL_VARIANT_SAFELIST = new Set([
  'grey', 'kerb', 'kerbs', 'pretence', 'pretences', 'sceptic', 'sceptics', 'sceptical', 'scepticism',
  'tyre', 'tyres', 'draught', 'draughts', 'plough', 'ploughs', 'mould', 'moulds', 'moult',
  'pyjamas', 'artefact', 'artefacts', 'storey', 'storeys', 'programme', 'programmes',
  'cheque', 'cheques', 'gaol', 'aluminium', 'manoeuvre', 'manoeuvres', 'oesophagus',
  'oestrogen', 'paediatric', 'paediatrics', 'anaemia', 'anaesthesia', 'diarrhoea', 'foetus',
  'leukaemia', 'orthopaedic', 'sulphur', 'woollen', 'jewellery', 'counsellor', 'marvellous',
  'skilful', 'wilful', 'enrol', 'enrolment', 'fulfil', 'fulfilment', 'instil', 'distil',
  'analyse', 'paralyse', 'catalyse', 'dialyse', 'cosy', 'dozy', 'whisky', 'yoghourt',
  'omelette', 'catalogue', 'dialogue', 'monologue', 'prologue', 'epilogue', 'analogue',
  'harbour', 'harbours', 'harboured', 'spelt', 'dreamt', 'learnt', 'burnt', 'leapt', 'knelt', 'smelt', 'spoilt',
  'apologise', 'apologised', 'apologising', 'summarise', 'summarised', 'summarising',
  'prioritise', 'prioritised', 'prioritising', 'organise', 'organised', 'organising',
  'realise', 'realised', 'realising', 'recognise', 'recognised', 'recognising',
  'emphasise', 'emphasised', 'emphasising', 'criticise', 'criticised', 'criticising',
  'optimise', 'optimised', 'optimising', 'customise', 'customised', 'customising',
  'standardise', 'modernise', 'specialise', 'stabilise', 'memorise', 'categorise',
  'authorise', 'minimise', 'maximise', 'utilise', 'finalise', 'normalise', 'visualise',
]);

const PROTECTED_EMBEDDED_PHRASES_RE = new RegExp(
  '(?:(?<![\\p{L}\\p{N}_]))(?:' +
    [
      'force majeure', 'lis pendens', 'in personam', 'in rem',
      'pendente lite', 'ex parte', 'per curiam', 'obiter dictum',
      'respondeat superior', 'ultra vires', 'e\\.\\s*coli',
      'magna cum laude', 'summa cum laude', 'cum laude', 'carpe diem',
      'bona fide', 'pro bono', 'quid pro quo', 'status quo',
      'de facto', 'de jure', 'prima facie', 'res ipsa loquitur', 'res ipsa',
      'habeas corpus', 'stare decisis', 'amicus curiae', 'mens rea', 'actus reus',
      'pro se', 'nolo contendere', 'voir dire', 'subpoena duces tecum',
      'caveat emptor', 'modus operandi', 'ad hoc', 'ad hominem',
      'a priori', 'a posteriori', 'per se', 'inter alia', 'mutatis mutandis',
      'et al', 'nota bene', 'ipso facto', 'persona non grata', 'terra firma',
      'memento mori', 'tempus fugit', 'veni,\\s*vidi,\\s*vici', 'fait accompli',
      'laissez-faire', 'joie de vivre', 'à la carte', 'a la carte', 'au gratin',
      'au pair', "hors d'oeuvres", "hors d'oeuvre", 'papier-mâché', 'papier-mache',
      'eh bien', 'mi casa es su casa', 'muy bien', 'no problemo', 'buen provecho',
      'grazie mille', 'dolce far niente', 'tutto bene',
      'guten morgen', 'guten tag', 'auf wiedersehen', 'danke schön',
      'buenos dias', 'buenos días', 'buenas noches', 'hasta la vista', 'hasta luego',
      'por favor', 'muchas gracias', 'de nada', "c'est la vie", 'faux pas',
      'je ne sais quoi', 'bon appétit', 'bon appetit', 'bon voyage', 'au revoir',
      "s'il vous plaît", 'tête-à-tête', 'crème brûlée', 'déjà vu', 'deja vu',
      "raison d'être", 'savoir faire', 'dolce vita', 'al dente', 'ciao bella',
      'arrivederci', 'sayonara', 'konnichiwa', 'arigato', 'namaste', 'shalom',
      'mazel tov', 'salam alaikum', 'inshallah', 'mahalo', 'schadenfreude',
      'zeitgeist', 'wanderlust', 'doppelgänger', 'wi-fi',
    ].join('|') +
    ')(?![\\p{L}\\p{N}_])',
  'giu',
);

function collectProtectedPhraseRanges(text: string): TextSpan[] {
  const ranges: TextSpan[] = [];
  PROTECTED_EMBEDDED_PHRASES_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = PROTECTED_EMBEDDED_PHRASES_RE.exec(text)) !== null) {
    ranges.push({ start: m.index, end: m.index + m[0].length });
  }
  return ranges;
}

const LATIN_DIACRITIC_RE = /[àâäçéèêëîïôöùûüÿñáíóúýæœß]/i;
const ABBREV_BEFORE_CAP_RE =
  /\b(?:Inc|Jr|Sr|St|Ave|Blvd|Rd|Ln|Ct|Pl|Sq|Apt|Ste|Bldg|Mr|Mrs|Ms|Dr|Prof|Rev|Sen|Rep|Gov|Gen|Col|Capt|Lt|Lieut|Maj|Brig|Adm|Sgt|Hon|Supt|Pres|Ltd|Corp|Co|Bros|Mme|Mlle|Messrs|Messieurs|No|Vol|Ch|Sec|Fig|Eq|pp|ed|est|approx|ca|cf|viz|al|ibid|op|cit|vs|v|etc|e\.g|i\.e|U\.S|U\.S\.C|A\.D|B\.C|P\.O|M\.D|Ph\.D|Dept|Govt|Assoc|Jan|Feb|Mar|Apr|Aug|Sept|Oct|Nov|Dec)\.[)\]"'\u201d\u2019,]*\s+$/i;
const MULTI_ROMAN_BEFORE_CAP_RE = /\b[IVXLCDM]{2,}\.\s+$/;
const HYPHEN_PREFIX_SAFELIST = new Set([
  'anti', 'auto', 'bio', 'cardio', 'chemo', 'co', 'counter', 'cryo', 'cyber',
  'de', 'dis', 'electro', 'endo', 'epi', 'exo', 'extra', 'gastro', 'geo',
  'hemi', 'hepato', 'hetero', 'homo', 'hydro', 'hyper', 'hypo', 'immuno',
  'infra', 'inter', 'intra', 'iso', 'macro', 'meta', 'micro', 'mid', 'mini',
  'mono', 'multi', 'myo', 'nano', 'neo', 'nephro', 'neuro', 'non', 'oligo',
  'onco', 'ortho', 'osteo', 'oto', 'para', 'patho', 'peri', 'pharmaco', 'photo',
  'physio', 'poly', 'post', 'pre', 'pro', 'proto', 'pseudo', 'psycho', 'pulmo',
  'radio', 're', 'retro', 'semi', 'sero', 'socio', 'sub', 'super', 'supra',
  'tele', 'thermo', 'thrombo', 'trans', 'tri', 'ultra', 'uni', 'uro', 'vaso',
]);
const CLINICAL_SCIENTIFIC_SUFFIX_RE =
  /(?:olone|oid|ae|ate|ite|ose|ase|mab|nib|pril|sartan|statin|olol|prazole|mycin|cillin|cycline|itis|osis|otic|itic|emia|aemia|uria|pathy|lysis|ectomy|otomy|ostomy|plasty|scopy|megaly|penia|plegia|rrhea|spasm|stasis|enteral|bursal|bursally|tendinous|ophthalmia)$/i;
const PRODUCTIVE_PREFIX_STEM_RE =
  /^(?:un|non|re|pre|post|anti|intra|extra|hyper|hypo|auto|micro|macro|multi|semi|trans|peri|para|vaso|cardio|neuro)([a-z]{5,})$/;
const SENTENCE_CAP_LITERARY_OR_CLAUSE_RE =
  /(?:[?!][)\]"'\u201d\u2019\u00bb]*|(?:[:;\u2014\u2013]|--)[)\]"'\u201d\u2019]*)\s+$/;
const LEADING_ELLIPSIS_BEFORE_CAP_RE = /(?:\.{3}|\u2026)[ \t]*$/;

const LEGAL_TWO_LETTER_ONSETS = new Set([
  'SC', 'SK', 'SL', 'SM', 'SN', 'SP', 'ST', 'SW', 'SH', 'SQ', 'FL', 'FR', 'RH',
]);
const EXPLICIT_VOWEL_SOUND_INITIALISMS = new Set([
  'HOA', 'LED', 'MIT', 'NIH', 'NEA', 'SLA',
]);
const AMBIGUOUS_ARTICLE_ACRONYMS = new Set(['SQL', 'FAQ', 'IV']);
const PRONOUNCEABLE_H_ACRONYMS = new Set(['HUD', 'HIPAA', 'HEPA']);
const SILENT_H_ROOT_RE =
  /^(?:honou?r(?:s|ed|ing|able|ably|ary|arium|ific)?|hour(?:s|ly|glass)?|heir(?:s|ess|esses|loom|looms|ship)?|honest(?:y|ly)?|herb(?:s|al|alist|alists|icide|icides|ivore|ivores|ivorous)?|homage(?:s)?|hors)$/i;
const CONTESTED_H_WORDS_RE =
  /^(?:historic(?:al|ally)?|hotel(?:s)?|humble(?:r|st|d)?|habitual(?:ly)?|hereditary|heroic(?:ally)?|hypothes(?:is|es|ize|ise))$/i;

const BRITISH_TO_AMERICAN_EXACT_PAIRS: Record<string, string> = {
  grey: 'gray',
  ageing: 'aging',
  judgement: 'judgment',
  judgements: 'judgments',
  acknowledgement: 'acknowledgment',
  acknowledgements: 'acknowledgments',
  abridgement: 'abridgment',
  cheque: 'check',
  cheques: 'checks',
  tyre: 'tire',
  tyres: 'tires',
  kerb: 'curb',
  kerbs: 'curbs',
  plough: 'plow',
  ploughs: 'plows',
  ploughed: 'plowed',
  ploughing: 'plowing',
  mould: 'mold',
  moulds: 'molds',
  moulded: 'molded',
  moulding: 'molding',
  mouldy: 'moldy',
  moult: 'molt',
  moults: 'molts',
  pyjamas: 'pajamas',
  artefact: 'artifact',
  artefacts: 'artifacts',
  storey: 'story',
  storeys: 'stories',
  storeyed: 'storied',
  gaol: 'jail',
  gaols: 'jails',
  gaoler: 'jailer',
  gaolers: 'jailers',
  aluminium: 'aluminum',
  sulphur: 'sulfur',
  cosy: 'cozy',
  cosily: 'cozily',
  cosiness: 'coziness',
  whisky: 'whiskey',
  yoghourt: 'yogurt',
  yoghurt: 'yogurt',
  omelette: 'omelet',
  omelettes: 'omelets',
  draught: 'draft',
  draughts: 'drafts',
  draughty: 'drafty',
  sceptic: 'skeptic',
  sceptics: 'skeptics',
  sceptical: 'skeptical',
  scepticism: 'skepticism',
  axe: 'ax',
  chequered: 'checkered',
  behove: 'behoove',
  behoves: 'behooves',
  behoved: 'behooved',
  connexion: 'connection',
  connexions: 'connections',
  inflexion: 'inflection',
  reflexion: 'reflection',
  shew: 'show',
  shewed: 'showed',
  shewn: 'shown',
  waggon: 'wagon',
  waggons: 'wagons',
  waggoner: 'wagoner',
  mamma: 'mama',
  moustache: 'mustache',
  moustaches: 'mustaches',
  smoulder: 'smolder',
  smouldered: 'smoldered',
  smouldering: 'smoldering',
  smoulders: 'smolders',
  despatch: 'dispatch',
  despatched: 'dispatched',
  despatches: 'dispatches',
  despatching: 'dispatching',
  enquire: 'inquire',
  enquired: 'inquired',
  enquires: 'inquires',
  enquiring: 'inquiring',
  enquiry: 'inquiry',
  enquiries: 'inquiries',
  furore: 'furor',
  glycerine: 'glycerin',
  liquorice: 'licorice',
  nought: 'naught',
  phial: 'vial',
  phials: 'vials',
  speciality: 'specialty',
  specialities: 'specialties',
  verandah: 'veranda',
  verandahs: 'verandas',
  spelt: 'spelled',
  dreamt: 'dreamed',
  learnt: 'learned',
  burnt: 'burned',
  leapt: 'leaped',
  knelt: 'kneeled',
  smelt: 'smelled',
  spoilt: 'spoiled',
  whilst: 'while',
  amongst: 'among',
  amidst: 'amid',
  jewellery: 'jewelry',
  manoeuvre: 'maneuver',
  manoeuvres: 'maneuvers',
  manoeuvred: 'maneuvered',
  manoeuvring: 'maneuvering',
  carburettor: 'carburetor',
  chilli: 'chili',
  cypher: 'cipher',
  stanch: 'staunch',
  enrol: 'enroll',
  fulfil: 'fulfill',
  distil: 'distill',
  instil: 'instill',
  appal: 'appall',
  enthral: 'enthrall',
  enrolment: 'enrollment',
  fulfilment: 'fulfillment',
  instalment: 'installment',
  instalments: 'installments',
  skilful: 'skillful',
  wilful: 'willful',
  wilfully: 'willfully',
  skilfully: 'skillfully',
};

const NON_RE_VARIANT_TARGETS = new Set([
  'later', 'water', 'other', 'after', 'under', 'over', 'never', 'ever', 'enter',
  'letter', 'better', 'matter', 'father', 'mother', 'sister', 'brother', 'master',
]);

/**
 * Detects pure British/Commonwealth -> American English regional spelling conversions
 * so default American Fix Safe demotes them to educational suggestion-only cards rather
 * than silently rewriting valid regional English (#119).
 */
export function isBritishToAmericanVariant(problemText: string, replacementText: string): boolean {
  const p = problemText.trim().toLowerCase();
  const r = replacementText.trim().toLowerCase();
  if (!p || !r || p === r || /\s/.test(p)) return false;

  if (Object.hasOwn(BRITISH_TO_AMERICAN_EXACT_PAIRS, p) && BRITISH_TO_AMERICAN_EXACT_PAIRS[p] === r) {
    return true;
  }

  // -our -> -or (honour->honor, colour->color, flavour->flavor, neighbour->neighbor, behaviour->behavior)
  // Exclude "fourty" -> "forty" (genuine typo, not British English)
  if (
    p.length >= 5 &&
    p !== 'fourty' &&
    !/^four/.test(p) &&
    p.replace(/our(s|ed|ing|er|ers|able|ably|ful|less|ite|ites|ism|ist|ists|ous|hood)?$/, 'or$1') === r
  ) {
    return true;
  }

  // -re -> -er (centre->center, theatre->theater, metre->meter, fibre->fiber, sombre->somber)
  if (
    p.length >= 5 &&
    !NON_RE_VARIANT_TARGETS.has(r) &&
    /(?:[a-z][tbgv]|ch)re(s|d)?$/.test(p) &&
    p.replace(/re(s|d)?$/, 'er$1') === r
  ) {
    return true;
  }

  // -ce <-> -se (defence->defense, offence->offense, licence->license, pretence->pretense, practise->practice)
  if (
    /^(?:defen|offen|licen|preten|practi)[cs](?:e|es|ed|ing|less|ful|ive|ible|ibility)$/.test(p) &&
    p.replace(/[cs](?=(?:e|es|ed|ing|less|ful|ive|ible|ibility)$)/, (ch) => (ch === 'c' ? 's' : 'c')) === r
  ) {
    return true;
  }

  // -ise/-yse -> -ize/-yze (realise->realize, organise->organize, analyse->analyze, civilisation->civilization)
  if (
    p.length >= 6 &&
    p.replace(/([iy])s(e|es|ed|ing|er|ers|ation|ations|able|ability)$/, '$1z$2') === r
  ) {
    return true;
  }

  // Doubled -ll- / -pp- -> single -l- / -p- (travelling->traveling, cancelled->canceled, marvellous->marvelous, worshipped->worshiped)
  if (
    p.length >= 6 &&
    (p.replace(/ll(ed|ing|er|ers|or|ors|ous|en)$/, 'l$1') === r ||
      (p.length >= 7 && p.replace(/pp(ed|ing|er|ers)$/, 'p$1') === r))
  ) {
    return true;
  }

  // -wards -> -ward (afterwards->afterward, towards->toward, forwards->forward, backwards->backward)
  if (/^[a-z]{2,}wards$/.test(p) && p.slice(0, -1) === r) {
    return true;
  }

  // -ae- / -oe- -> -e- (anaemia->anemia, encyclopaedia->encyclopedia, mediaeval->medieval, foetus->fetus)
  if (
    p.length >= 6 &&
    ((p.includes('ae') && p.replace(/ae/g, 'e') === r) ||
      (p.includes('oe') && p.replace(/oe/g, 'e') === r))
  ) {
    return true;
  }

  // -logue -> -log (catalogue->catalog, dialogue->dialog, prologue->prolog)
  if (p.length >= 7 && p.replace(/logue(s|d)?$/, 'log$1') === r) {
    return true;
  }

  // -mme -> -m (programme->program, kilogramme->kilogram)
  if (p.length >= 6 && p.replace(/mme(s)?$/, 'm$1') === r) {
    return true;
  }

  return false;
}

// Universal standard English inflections missing from Harper's non-US dialect dictionaries (#129):
// both US "fulfill" and UK/Commonwealth "fulfil" double the final "l" in "fulfilled"/"fulfilling".
const NON_US_HARPER_DICTIONARY_GAPS = new Set(['fulfilled', 'fulfilling']);

// Standard Canadian Oxford Dictionary spellings falsely flagged by Harper's Dialect.Canadian (#129):
// Canadian English natively uses "skeptic*" and "distill*" alongside "-our" and "-re".
const CANADIAN_STANDARD_OXFORD_WORDS = new Set([
  'skeptic',
  'skeptics',
  'skeptical',
  'skepticism',
  'distill',
  'distills',
  'distilled',
  'distilling',
]);

// Exact verified American -> British/Commonwealth dictionary pairs (#129 Phase I.2).
// Every key is a valid American English dictionary word; asymmetric homographs (check/cheque,
// story/storey, draft/draught, tire/tyre, curb/kerb, program/programme, practice/practise,
// license/licence) are intentionally excluded from fallback synthesis and only match when
// Harper itself emits a lint proposing the Commonwealth counterpart.
export const AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS: Record<string, string> = {
  gray: 'grey',
  grays: 'greys',
  grayed: 'greyed',
  graying: 'greying',
  grayish: 'greyish',
  aging: 'ageing',
  judgment: 'judgement',
  judgments: 'judgements',
  acknowledgment: 'acknowledgement',
  acknowledgments: 'acknowledgements',
  abridgment: 'abridgement',
  abridgments: 'abridgements',
  lodgment: 'lodgement',
  plow: 'plough',
  plows: 'ploughs',
  plowed: 'ploughed',
  plowing: 'ploughing',
  snowplow: 'snowplough',
  mold: 'mould',
  molds: 'moulds',
  molded: 'moulded',
  molding: 'molding',
  moldy: 'mouldy',
  molt: 'moult',
  molts: 'moults',
  molted: 'moulted',
  molting: 'moulting',
  pajamas: 'pyjamas',
  pajama: 'pyjama',
  artifact: 'artefact',
  artifacts: 'artefacts',
  jail: 'gaol',
  jails: 'gaols',
  jailed: 'gaoled',
  jailer: 'gaoler',
  jailers: 'gaolers',
  aluminum: 'aluminium',
  sulfur: 'sulphur',
  sulfuric: 'sulphuric',
  sulfate: 'sulphate',
  sulfates: 'sulphates',
  sulfide: 'sulphide',
  cozy: 'cosy',
  cozier: 'cosier',
  coziest: 'cosiest',
  cozily: 'cosily',
  coziness: 'cosiness',
  yogurt: 'yoghurt',
  yogurts: 'yoghurts',
  omelet: 'omelette',
  omelets: 'omelettes',
  skeptic: 'sceptic',
  skeptics: 'sceptics',
  skeptical: 'sceptical',
  skepticism: 'scepticism',
  ax: 'axe',
  checkered: 'chequered',
  behoove: 'behove',
  behooves: 'behoves',
  behooved: 'behoved',
  mustache: 'moustache',
  mustaches: 'moustaches',
  smolder: 'smoulder',
  smolders: 'smoulders',
  smoldered: 'smouldered',
  smoldering: 'smouldering',
  inquire: 'enquire',
  inquires: 'enquires',
  inquired: 'enquired',
  inquiring: 'inquiring',
  inquiry: 'enquiry',
  inquiries: 'enquiries',
  furor: 'furore',
  glycerin: 'glycerine',
  licorice: 'liquorice',
  specialty: 'speciality',
  specialties: 'specialities',
  veranda: 'verandah',
  verandas: 'verandahs',
  spelled: 'spelt',
  dreamed: 'dreamt',
  learned: 'learnt',
  burned: 'burnt',
  leaped: 'leapt',
  kneeled: 'knelt',
  smelled: 'smelt',
  spoiled: 'spoilt',
  jewelry: 'jewellery',
  jeweler: 'jeweller',
  jewelers: 'jewellers',
  jeweled: 'jewelled',
  maneuver: 'manoeuvre',
  maneuvers: 'manoeuvres',
  maneuvered: 'manoeuvred',
  maneuvering: 'manoeuvring',
  carburetor: 'carburettor',
  carburetors: 'carburettors',
  enroll: 'enrol',
  enrolls: 'enrols',
  enrollment: 'enrolment',
  enrollments: 'enrolments',
  fulfill: 'fulfil',
  fulfills: 'fulfils',
  fulfillment: 'fulfilment',
  distill: 'distil',
  distills: 'distils',
  instill: 'instil',
  instills: 'instils',
  appall: 'appal',
  appalls: 'appals',
  enthrall: 'enthral',
  enthralls: 'enthrals',
  installment: 'instalment',
  installments: 'instalments',
  skillful: 'skilful',
  skillfully: 'skilfully',
  willful: 'wilful',
  willfully: 'wilfully',
  woolen: 'woollen',
  woolens: 'woollens',
  kidnaped: 'kidnapped',
  kidnaping: 'kidnapping',
  kidnaper: 'kidnapper',
  kidnapers: 'kidnappers',
  worshiped: 'worshipped',
  worshiping: 'worshipping',
  worshiper: 'worshipper',
  worshipers: 'worshippers',
  programed: 'programmed',
  programing: 'programming',
  dialyze: 'dialyse',
  dialyzes: 'dialyses',
  dialyzed: 'dialysed',
  dialyzing: 'dialysing',
  catalyze: 'catalyse',
  catalyzes: 'catalyses',
  catalyzed: 'catalysed',
  catalyzing: 'catalysing',
  paralyze: 'paralyse',
  paralyzes: 'paralyses',
  paralyzed: 'paralysed',
  paralyzing: 'paralysing',
  glamor: 'glamour',
  mom: 'mum',
  moms: 'mums',
  donut: 'doughnut',
  donuts: 'doughnuts',
  catalog: 'catalogue',
  catalogs: 'catalogues',
  cataloged: 'catalogued',
  cataloging: 'cataloguing',
  dialog: 'dialogue',
  dialogs: 'dialogues',
  analog: 'analogue',
  analogs: 'analogues',
  monolog: 'monologue',
  monologs: 'monologues',
  prolog: 'prologue',
  prologs: 'prologues',
  epilog: 'epilogue',
  epilogs: 'epilogues',
  travelog: 'travelogue',
  travelogs: 'travelogues',
  liter: 'litre',
  liters: 'litres',
  milliliter: 'millilitre',
  milliliters: 'millilitres',
  meter: 'metre',
  meters: 'metres',
  kilometer: 'kilometre',
  kilometers: 'kilometres',
  centimeter: 'centimetre',
  centimeters: 'centimetres',
  millimeter: 'millimetre',
  millimeters: 'millimetres',
  fiber: 'fibre',
  fibers: 'fibres',
  fiberglass: 'fibreglass',
  center: 'centre',
  centers: 'centres',
  centered: 'centred',
  centering: 'centring',
  epicenter: 'epicentre',
  theater: 'theatre',
  theaters: 'theatres',
  amphitheater: 'amphitheatre',
  somber: 'sombre',
  caliber: 'calibre',
  calibers: 'calibres',
  saber: 'sabre',
  sabers: 'sabres',
  specter: 'spectre',
  specters: 'spectres',
  luster: 'lustre',
  meager: 'meagre',
  ocher: 'ochre',
  reconnoiter: 'reconnoitre',
  reconnoiters: 'reconnoitres',
  reconnoitered: 'reconnoitred',
  goiter: 'goitre',
  goiters: 'goitres',
  saltpeter: 'saltpetre',
  miter: 'mitre',
  miters: 'mitres',
  sepulcher: 'sepulchre',
  louver: 'louvre',
  louvers: 'louvres',
  anemia: 'anaemia',
  anemic: 'anaemic',
  anesthesia: 'anaesthesia',
  anesthetic: 'anaesthetic',
  anesthetics: 'anaesthetics',
  anesthetize: 'anaesthetise',
  anesthesiologist: 'anaesthetist',
  diarrhea: 'diarrhoea',
  esophagus: 'oesophagus',
  estrogen: 'oestrogen',
  fetus: 'foetus',
  fetuses: 'foetuses',
  leukemia: 'leukaemia',
  orthopedic: 'orthopaedic',
  orthopedics: 'orthopaedics',
  pediatric: 'paediatric',
  pediatrics: 'paediatrics',
  pediatrician: 'paediatrician',
  pediatricians: 'paediatricians',
  encyclopedia: 'encyclopaedia',
  encyclopedias: 'encyclopaedias',
  medieval: 'mediaeval',
  gynecology: 'gynaecology',
  gynecologist: 'gynaecologist',
  hemorrhage: 'haemorrhage',
  hemorrhages: 'haemorrhages',
  hemoglobin: 'haemoglobin',
  hematology: 'haematology',
  cesarean: 'caesarean',
  archeology: 'archaeology',
  archeological: 'archaeological',
  archeologist: 'archaeologist',
  paleontology: 'palaeontology',
  paleontologist: 'palaeontologist',
  esthetic: 'aesthetic',
  esthetics: 'aesthetics',
  ameba: 'amoeba',
  amebas: 'amoebas',
  homeopathy: 'homoeopathy',
  homeopathic: 'homoeopathic',
};

// Stems that are spelled with -our, -re, -ll-, or -ise in American English too,
// so dropping 'u'/'l' or swapping endings on them is a genuine typo in ALL dialects
// (e.g. "devor"->"devour", "compeled"->"compelled", "mediocer"->"mediocre", "advertize"->"advertise").
const US_ALWAYS_OUR_TYPO_RE =
  /^(?:dev|cont|det|vel|param|troubad|tamb|t|p|s|fl|sc|d|h|f|am)or(?:s|ed|ing|er|ers)?$/;
const US_ALWAYS_RE_TYPO_RE = /^(?:massac|medioc|ac|luc|og|timb|gen|cad|macab)er(?:s|d)?$/;
const US_STRESSED_DOUBLE_L_TYPO_RE =
  /^(?:compel|propel|expel|repel|rebel|excel|dispel|impel|control|patrol|extol|enroll|fulfill|instill|distill|install|appall|enthrall)(?:ed|ing|er|ers)$/;
const US_ALWAYS_ISE_TYPO_RE =
  /^(?:advert|adv|ar|chast|circumc|compr|comprom|dem|desp|dev|disgu|enterpr|exc|exerc|franch|improv|inc|merchand|prem|rev|superv|surm|surpr|telev)iz/;
const NON_DIRECTIONAL_WARD_NOUN_RE = /^(?:a|re|ste|co)?ward$/;

const VERIFIED_US_VARIANT_STEM_RE =
  /^(?:(?:dis|multi|water|re|un|mis|over|under)?(?:col|flav|hon|neighb|behav|hum|lab|rum|val|vig|vap|harb|parl|arb|splend|cand|od|endeav|fav|sav|ferv|clam|glam|ranc|succ|arm|tum|demean|rig|ard)or(?:s|ed|ing|er|ers|able|ably|ful|less|ite|ites|ism|ist|ists|ous|hood|hoods|al|y|ly)?|(?:epi|amphi|kilo|centi|milli)?(?:cent|theat|met|lit|fib|somb|calib|sab|spect|lust|meag|och|reconnoit|goit|saltpet|mit|sepulch|louv)er(?:s|ed|ing|glass)?|(?:defen|offen|licen|preten|practi)[cs](?:e|es|ed|ing|less|ful|ive|ible|ibility)|(?:travel|cancel|marvel|counsel|model|label|signal|fuel|dial|equal|rival|quarrel|shovel|tunnel|panel|level|channel|funnel|barrel|carol|pedal|total|spiral|marshal|jewel|pummel|tassel|towel|trowel|unravel|grovel|shrivel|snivel|swivel|drivel|duel|cruel|gruel|chisel|pencil|stencil|imperil|cavil|devil|peril|wool)(?:ed|ing|er|ers|or|ors|ous|ously|en|ens)|(?:worship|kidnap|program)(?:ed|ing|er|ers)|(?:after|to|for|back|up|down|in|out|on|home|east|west|north|south|sky|sea|earth|land|wind|lee|heaven|on)ward)$/;

function isVerifiedAmericanVariantWord(usLower: string): boolean {
  if (Object.hasOwn(AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS, usLower)) return true;
  if (
    US_ALWAYS_OUR_TYPO_RE.test(usLower) ||
    US_ALWAYS_RE_TYPO_RE.test(usLower) ||
    US_STRESSED_DOUBLE_L_TYPO_RE.test(usLower) ||
    US_ALWAYS_ISE_TYPO_RE.test(usLower) ||
    NON_DIRECTIONAL_WARD_NOUN_RE.test(usLower)
  ) {
    return false;
  }
  if (VERIFIED_US_VARIANT_STEM_RE.test(usLower)) return true;
  return getWordFrequencyRank(usLower) >= 0;
}

/**
 * Symmetric counterpart to `isBritishToAmericanVariant` for non-US dialects
 * (`British`, `Canadian`, `Australian`, `Indian` — #129 Phase I.2, `Q4`).
 *
 * Returns `true` strictly when `problemText` is a genuine American English spelling
 * and `replacementText` is its British/Commonwealth regional counterpart, ensuring
 * non-US profiles demote valid US spellings to educational Tutor hover suggestions
 * (`safeForBulkFix: false`, `safeForSpellingFix: false`) without misclassifying genuine
 * typos ("devor"->"devour", "compeled"->"compelled", "mediocer"->"mediocre", "moniter"->"monitor").
 */
export function isAmericanToCommonwealthVariant(
  problemText: string,
  replacementText: string,
): boolean {
  const p = problemText.trim().toLowerCase();
  const r = replacementText.trim().toLowerCase();
  if (!p || !r || p === r || /\s/.test(p) || /\s/.test(r)) return false;

  if (
    Object.hasOwn(AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS, p) &&
    AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS[p] === r
  ) {
    return true;
  }
  if (Object.hasOwn(BRITISH_TO_AMERICAN_EXACT_PAIRS, r) && BRITISH_TO_AMERICAN_EXACT_PAIRS[r] === p) {
    return true;
  }

  if (!isVerifiedAmericanVariantWord(p)) {
    return false;
  }

  if (isBritishToAmericanVariant(r, p)) {
    return true;
  }

  // Extended -our/-or suffixes ("neighborhoods"->"neighbourhoods", "behavioral"->"behavioural", "savory"->"savoury")
  if (
    p.length >= 5 &&
    r.replace(
      /our(s|ed|ing|er|ers|able|ably|ful|less|ite|ites|ism|ist|ists|ous|hood|hoods|al|y|ly)?$/,
      'or$1',
    ) === p
  ) {
    return true;
  }

  // Extended -re/-er suffixes ("centering"->"centring", "fiberglass"->"fibreglass")
  if (
    p.length >= 6 &&
    (r.replace(/r(ing)$/, 'er$1') === p || r.replace(/re(glass)$/, 'er$1') === p)
  ) {
    return true;
  }

  // Extended -ise/-ize suffixes ("organizational"->"organisational")
  if (
    p.length >= 6 &&
    r.replace(/([iy])s(e|es|ed|ing|er|ers|ation|ations|ational|ationally|able|ability)$/, '$1z$2') === p
  ) {
    return true;
  }

  // Extended doubled -ll- suffixes ("woolens"->"woollens", "marvelously"->"marvellously")
  if (p.length >= 6 && r.replace(/ll(ens|ously)$/, 'l$1') === p) {
    return true;
  }

  return false;
}

function applySourceTokenCasing(source: string, targetLower: string): string {
  if (!source || !targetLower) return targetLower;
  if (source.length >= 2 && source === source.toUpperCase() && /[A-Z]/.test(source)) {
    return targetLower.toUpperCase();
  }
  if (source[0] >= 'A' && source[0] <= 'Z' && source.slice(1) === source.slice(1).toLowerCase()) {
    return targetLower[0].toUpperCase() + targetLower.slice(1);
  }
  return targetLower;
}

function buildNonUsDialectLesson(
  ruleId: string,
  dialect: Exclude<EnglishDialect, 'American'>,
  problemText: string,
  targetText: string,
) {
  return {
    ruleId,
    title: `${dialect} vs. American English Spelling`,
    summary: `"${problemText}" is standard American English; ${dialect} English typically uses "${targetText}".`,
    whyItMatters:
      'Consistent regional spelling keeps your writing cohesive. Fix Safe leaves valid American English variants untouched so quoted or cross-border text is never silently rewritten.',
    tip: 'Prefer American English for this draft? Switch your English Dialect in Settings to make American spellings your default.',
    examples: [
      {
        wrong: 'American: color, center, defense, traveling',
        right: `${dialect}: colour, centre, defence, travelling`,
      },
    ],
  };
}

function isVowelSoundInitialism(token: string): boolean {
  if (EXPLICIT_VOWEL_SOUND_INITIALISMS.has(token)) return true;
  if (!/^[FHLMNRSX][A-Z]{1,4}$/.test(token)) return false;
  if (!/[AEIOUY]/.test(token)) return true;
  const c2 = token[1];
  return !/[AEIOUY]/.test(c2) && !LEGAL_TWO_LETTER_ONSETS.has(token.slice(0, 2));
}

function extractFullTokenAtSpan(text: string, span: TextSpan): string {
  let s = span.start;
  let e = span.end;
  while (s > 0 && !/\s/.test(text[s - 1])) s--;
  while (e < text.length && !/\s/.test(text[e])) e++;
  return text.slice(s, e).replace(/^["'(\[\u201c\u2018]+|["')\].,;:!?\u201d\u2019]+$/g, '');
}
const HONORIFIC_OR_GREETING_BEFORE_RE =
  /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Rev|Sen|Rep|Gov|Capt|Sgt|Lt|Gen|Col|Hon)\.\s+|\b(?:Hi|Hey|Hello|Dear)\s+)$/i;

function isSmsShorthandR(text: string, span: TextSpan, trimmedLower: string): boolean {
  if (trimmedLower !== 'r') return false;
  const before = text.slice(Math.max(0, span.start - 10), span.start);
  const after = text.slice(span.end, Math.min(text.length, span.end + 12));
  return (
    /\b(?:u|ur|ppl|we|they|yall|ok|okay|pls|plz|thx|rn|idk|btw|omg|lol)\s+$/i.test(before) ||
    /^\s+(?:u|ur|ok|okay|pls|plz|thx|rn|idk|btw|omg|lol|weird|cool|good|here|there|ready|late|busy|awesome)\b/i.test(after)
  );
}

const MAX_SAFE_WASM_TOKEN_CHARS = 512;
const MAX_SAFE_PARAGRAPH_CHARS = 12_000;

function sanitizeOversizedTokens(
  maskedText: string,
  maskedRanges: TextSpan[],
): { safeMaskedText: string; effectiveMaskedRanges: TextSpan[] } {
  const re = new RegExp(`[^\\s]{${MAX_SAFE_WASM_TOKEN_CHARS},}`, 'g');
  let match: RegExpExecArray | null;
  const extraRanges: TextSpan[] = [];
  while ((match = re.exec(maskedText)) !== null) {
    extraRanges.push({ start: match.index, end: match.index + match[0].length });
  }
  if (extraRanges.length === 0) {
    return { safeMaskedText: maskedText, effectiveMaskedRanges: maskedRanges };
  }
  let out = '';
  let cursor = 0;
  for (const r of extraRanges) {
    out += maskedText.slice(cursor, r.start);
    out += ' '.repeat(r.end - r.start);
    cursor = r.end;
  }
  out += maskedText.slice(cursor);
  return {
    safeMaskedText: out,
    effectiveMaskedRanges: [...maskedRanges, ...extraRanges],
  };
}

function isWasmTrapError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return /RuntimeError|unreachable|recursive use of an object|capacity overflow|memory access out of bounds|wasm/i.test(
    msg,
  );
}

const NON_ENGLISH_DIACRITIC_RE = /[àâäçéèêëîïôöùûüÿñ¿¡ß]/i;

function isLikelyTitleCaseWord(problemText: string): boolean {
  return /^\p{Lu}\p{Ll}{1,}(?:['’]s)?$/u.test(problemText);
}

function isLikelyMidSentenceProperNoun(text: string, span: TextSpan, problemText: string): boolean {
  if (!isLikelyTitleCaseWord(problemText)) return false;
  const before = text.slice(Math.max(0, span.start - 40), span.start);
  const trimmedBefore = before.trimEnd();
  if (!trimmedBefore) return false;
  // Sentence-initial or bullet/quote-initial words are NOT mid-sentence proper nouns,
  // EXCEPT after honorific abbreviations ("Mr. Ueda", "Dr. Eze")
  if (HONORIFIC_OR_GREETING_BEFORE_RE.test(before)) return true;
  const lastChar = trimmedBefore[trimmedBefore.length - 1];
  if (/[.!?\n:;(\["'\u201c\u2018\-\u2014]/.test(lastChar)) return false;
  return true;
}

export const TECH_ACRONYM_SAFELIST = new Set([
  'md', 'cli', 'clis', 'tui', 'tuis', 'gui', 'guis', 'ui', 'ux', 'api', 'apis', 'sdk', 'sdks',
  'wasm', 'onnx', 'llm', 'llms',
  'gpu', 'gpus', 'cpu', 'cpus', 'ts', 'js', 'tsx', 'jsx', 'json', 'jsonc', 'yaml', 'yml',
  'toml', 'html', 'css', 'repo', 'repos', 'cron', 'wsl', 'wsl2', 'tmux', 'oauth',
  'mcp', 'mv3', 'gec', 'http', 'https', 'url', 'urls', 'npm', 'npx', 'pnpm', 'git', 'ssh',
  'sudo', 'nginx', 'hotfix', 'hotfixes', 'wifi', 'pandas', 'zsh', 'bash',
  'stderr', 'stdin', 'stdout', 'argc', 'argv', 'scanf', 'printf', 'sizeof',
  'instanceof', 'typeof', 'nullptr', 'cashtag',
  'env', 'dev', 'prod', 'localhost', 'ollama', 'webgpu', 'ngrok', 'sso', 'lgtm',
  'byok', 'sow', 'sla', 'rewriter', 'rewriters', 'spellchecker', 'spellcheckers',
  'postmortem', 'postmortems', 'autodetection', 'unblinded', 'autosave',
  // Common HTML/DOM/web tokens (#105)
  'href', 'src', 'div', 'span', 'aria', 'tbody', 'thead', 'doctype', 'charset', 'xmlns',
  // v1.7.0 (#76) universal dev/tech/casual safelist
  'ok', 'etc', 'lol', 'cel', 'tileable', 'antigravity',
  'py', 'png', 'jpg', 'jpeg', 'webp', 'php', 'src', 'venv', 'pytest', 'ctrl', 'cmd',
  'b2b', 'b2c', 'crm', 'crms', 'sms', 'rclone', 'os', 'gh', 'wp', 'gb', 'mb', 'kb',
  'tb', 'px', 'qa', 'ack', 'mmo', 'mmos', 'qwen', 'deepseek', 'openai', 'anthropic',
  'github', 'tiktok', 'youtube',
  // Chemistry / cleaning / clinical domain terms (#136, #141)
  'surfactant', 'surfactants',
  'parenteral', 'parenterally', 'enteral', 'enterally',
  'nephrotic', 'nephritic', 'arteritis', 'uveitis', 'ophthalmia',
  'diuresis', 'proteinuria', 'erythematosus', 'circumoral', 'unsedated',
  'intrabursal', 'intrabursally', 'intratendinous', 'intraarticular', 'intraarticularly',
  'renin', 'angiotensin', 'hemisuccinate', 'methylprednisolone',
  'antihypertensive', 'antihypertensives', 'epidemiologic',
  // UI / mobile / browser layout bar compounds (#139)
  'infobar', 'infobars', 'topbar', 'topbars', 'bottombar', 'bottombars',
  'statusbar', 'statusbars', 'menubar', 'menubars', 'titlebar', 'titlebars',
  'tabbar', 'tabbars', 'searchbar', 'searchbars', 'subbar', 'subbars',
]);

const SAFELIST_AUGMENT_WORDS: readonly string[] = [...TECH_ACRONYM_SAFELIST].filter((w) =>
  /^[a-z]{5,24}$/.test(w),
);

export function toHarperDialect(dialect: EnglishDialect): Dialect {
  switch (dialect) {
    case 'British':
      return Dialect.British;
    case 'Australian':
      return Dialect.Australian;
    case 'Canadian':
      return Dialect.Canadian;
    case 'Indian':
      return Dialect.Indian;
    case 'American':
    default:
      return Dialect.American;
  }
}

function mapSuggestionKind(kind: SuggestionKind): SuggestionActionKind {
  switch (kind) {
    case SuggestionKind.Remove:
      return 'remove';
    case SuggestionKind.InsertAfter:
      return 'insert_after';
    case SuggestionKind.Replace:
    default:
      return 'replace';
  }
}

function mapSuggestion(s: Suggestion, problemText: string): IssueSuggestion {
  const kind = mapSuggestionKind(s.kind());
  const replacementText = s.get_replacement_text();
  let label = replacementText;
  if (kind === 'remove') {
    label = `Remove "${problemText}"`;
  } else if (kind === 'insert_after') {
    label = `${problemText}${replacementText}`;
  }
  return { kind, replacementText, label };
}

function spansOverlap(a: TextSpan, b: TextSpan): boolean {
  return a.start < b.end && a.end > b.start;
}

function issuePriority(issue: GrammarIssue): number {
  if (issue.ruleId === 'PersonalTypoMemory') return 110;
  if (issue.ruleId === 'StrayInWordPunctuation') return 105;
  if (issue.ruleId === 'SpaceShiftBoundary') return 104;
  if (issue.ruleId === 'AccidentalWordSplit') return 102;
  if (issue.ruleId === 'NeuralGEC' || issue.ruleId === 'ContextAI') return 100;
  if (issue.ruleId === 'MergedWordSplit') return 95;
  if (issue.ruleId.startsWith('Context')) return 90;
  if (issue.lintKind === 'Typo' || issue.ruleId === 'SplitWords' || issue.ruleId === 'TransposedSpace') {
    return 85;
  }
  if (issue.category === 'spelling') return 80;
  if (issue.ruleId === 'CodeSwitchingShield') return 65;
  if (issue.ruleId === 'SentenceCapitalization' || issue.lintKind === 'Capitalization') return 35;
  if (issue.category === 'grammar' || issue.category === 'punctuation') return 60;
  return 20;
}

/**
 * Shared single-pipeline span conflict resolver used across Harper, offline context rules,
 * Local Neural GEC, and external LLM context issues.
 */
export function resolveOverlappingIssues(rawIssues: GrammarIssue[]): GrammarIssue[] {
  const capSpans = new Set<string>();
  for (const issue of rawIssues) {
    // Only propagate true sentence-start capitalization onto spelling fixes — never generic
    // mid-sentence Capitalization lints (e.g. Harper flagging "th" as chemical symbol "Th").
    if (issue.ruleId === 'SentenceCapitalization') {
      capSpans.add(`${issue.span.start}:${issue.span.end}`);
    }
  }

  const normalized = rawIssues.map((issue) => {
    const key = `${issue.span.start}:${issue.span.end}`;
    if (issue.category === 'spelling' && capSpans.has(key) && issue.suggestions.length > 0) {
      const suggestions = issue.suggestions.map((s) => {
        if (s.kind !== 'replace' || !s.replacementText) return s;
        const cap = s.replacementText[0].toUpperCase() + s.replacementText.slice(1);
        return { ...s, replacementText: cap, label: cap };
      });
      return { ...issue, suggestions };
    }
    return issue;
  });

  const ranked = [...normalized].sort((a, b) => {
    const prioDiff = issuePriority(b) - issuePriority(a);
    if (prioDiff !== 0) return prioDiff;
    const lenDiff = b.span.end - b.span.start - (a.span.end - a.span.start);
    if (lenDiff !== 0) return lenDiff;
    return a.span.start - b.span.start;
  });

  const accepted: GrammarIssue[] = [];
  for (const candidate of ranked) {
    if (accepted.some((existing) => spansOverlap(existing.span, candidate.span))) {
      continue;
    }
    accepted.push(candidate);
  }

  accepted.sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);
  return accepted;
}

/**
 * Filters AI/Neural issues against syntax-masked ranges, personal dictionary, tech acronyms,
 * and disabled rules so every checking tier honors the exact same user protections.
 */
export function filterIssuesByContext(
  issues: GrammarIssue[],
  originalText: string,
  options: {
    syntaxMasking?: boolean;
    personalDictionary?: string[];
    enabledLexiconPacks?: LexiconPackId[];
    styleCartridges?: AimStyleCartridge[];
    disabledRules?: string[];
    dialect?: EnglishDialect;
    profileLayers?: readonly EnglishProfileLayer[];
    mergedProfile?: MergedEnglishProfile;
  } = {},
): GrammarIssue[] {
  const useMasking = options.syntaxMasking ?? true;
  const maskedRanges = useMasking ? maskTechnicalSyntax(originalText).maskedRanges : [];
  const disabled = new Set(options.disabledRules ?? []);
  const dictLower = new Set(
    [
      ...(options.personalDictionary ?? []),
      ...getEnabledLexiconWords(options.enabledLexiconPacks),
      ...getCartridgeDictionaryWords(options.styleCartridges),
    ]
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean),
  );
  const mergedProfile =
    options.mergedProfile ?? mergeEnglishProfileLayers(options.profileLayers);
  const activeDialect = options.dialect;

  const baseFiltered = issues
    .filter((issue) => {
      if (disabled.has(issue.ruleId)) return false;
      if (useMasking && overlapsMaskedRange(issue.span, maskedRanges)) return false;
      const trimmedLower = issue.problemText.trim().toLowerCase();
      if (
        issue.category === 'spelling' &&
        (dictLower.has(trimmedLower) ||
          TECH_ACRONYM_SAFELIST.has(trimmedLower) ||
          MOBILE_EVERYDAY_SAFELIST.has(trimmedLower) ||
          UNIVERSAL_VARIANT_SAFELIST.has(trimmedLower) ||
          (activeDialect &&
            activeDialect !== 'American' &&
            (NON_US_HARPER_DICTIONARY_GAPS.has(trimmedLower) ||
              (activeDialect === 'Canadian' && CANADIAN_STANDARD_OXFORD_WORDS.has(trimmedLower)))))
      ) {
        return false;
      }
      return true;
    })
    .map((issue): GrammarIssue => {
      if (!activeDialect || activeDialect === 'American') return issue;
      const top = issue.suggestions[0];
      if (!top || top.kind !== 'replace' || !top.replacementText) return issue;
      if (isAmericanToCommonwealthVariant(issue.problemText, top.replacementText)) {
        return {
          ...issue,
          category: 'style',
          severity: 'suggestion',
          safeForBulkFix: false,
          safeForSpellingFix: false,
          message: `American English spelling "${issue.problemText}" — ${activeDialect} English uses "${top.replacementText}".`,
          lesson: buildNonUsDialectLesson(
            issue.ruleId,
            activeDialect,
            issue.problemText,
            top.replacementText,
          ),
        };
      }
      return issue;
    });

  return applyEnglishProfileToIssues(baseFiltered, originalText, mergedProfile);
}

export interface ParagraphSlice {
  start: number;
  end: number;
  text: string;
  maskedText: string;
  maskedRanges: TextSpan[];
}

export interface AimLinterCacheStats {
  hits: number;
  misses: number;
  entries: number;
  maxEntries: number;
}

// Only treat blank lines with at most 1 horizontal space as pure paragraph separators;
// runs of 2+ spaces can trigger Harper's NoFrenchSpaces lint and must be preserved for
// exact cached vs. uncached parity (#92).
const PARAGRAPH_SEPARATOR_RE = /\r?\n[ \t]?\r?\n+/g;
const DEFAULT_MAX_PARAGRAPH_CACHE_ENTRIES = 512;

/**
 * Splits a document into blank-line-delimited paragraphs while keeping any multi-paragraph
 * masked region (such as a fenced code block containing blank lines) intact in a single slice.
 */
export function splitIntoSafeParagraphs(
  text: string,
  maskedText: string,
  maskedRanges: TextSpan[],
): ParagraphSlice[] {
  const buildSlice = (start: number, end: number): ParagraphSlice => {
    const sliceText = text.slice(start, end);
    const sliceMaskedText = maskedText.slice(start, end);
    const localMaskedRanges: TextSpan[] = [];
    for (const r of maskedRanges) {
      if (r.end <= start) continue;
      if (r.start >= end) break;
      localMaskedRanges.push({
        start: Math.max(r.start, start) - start,
        end: Math.min(r.end, end) - start,
      });
    }
    return {
      start,
      end,
      text: sliceText,
      maskedText: sliceMaskedText,
      maskedRanges: localMaskedRanges,
    };
  };

  const rawRanges: Array<{ start: number; end: number }> = [];
  PARAGRAPH_SEPARATOR_RE.lastIndex = 0;

  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = PARAGRAPH_SEPARATOR_RE.exec(text)) !== null) {
    const sepStart = match.index;
    const sepEnd = sepStart + match[0].length;
    if (overlapsMaskedRange({ start: sepStart, end: sepEnd }, maskedRanges)) {
      continue;
    }
    if (sepStart > cursor) {
      rawRanges.push({ start: cursor, end: sepStart });
    }
    cursor = sepEnd;
  }
  if (text.length > cursor) {
    rawRanges.push({ start: cursor, end: text.length });
  }

  // Merge whitespace-only slices containing 2+ horizontal spaces (which can trigger
  // Harper's NoFrenchSpaces lint only when adjacent to prose) into the nearest
  // non-empty paragraph slice so cached linting matches full-document linting 100% (#92).
  const mergedRanges: Array<{ start: number; end: number }> = [];
  let pendingLeadingStart: number | null = null;

  for (const range of rawRanges) {
    const seg = text.slice(range.start, range.end);
    if (!seg.trim()) {
      if (/[ \t]{2,}/.test(seg)) {
        if (mergedRanges.length > 0) {
          mergedRanges[mergedRanges.length - 1].end = range.end;
        } else if (pendingLeadingStart === null) {
          pendingLeadingStart = range.start;
        }
      }
      continue;
    }

    const start = pendingLeadingStart !== null ? pendingLeadingStart : range.start;
    pendingLeadingStart = null;
    mergedRanges.push({ start, end: range.end });
  }

  // Fallback sentence/newline chunking for giant blank-line-free paragraphs (#100)
  const finalRanges: Array<{ start: number; end: number }> = [];
  for (const r of mergedRanges) {
    if (r.end - r.start <= MAX_SAFE_PARAGRAPH_CHARS) {
      finalRanges.push(r);
      continue;
    }
    let chunkStart = r.start;
    while (r.end - chunkStart > MAX_SAFE_PARAGRAPH_CHARS) {
      const targetEnd = chunkStart + MAX_SAFE_PARAGRAPH_CHARS;
      const windowSlice = text.slice(chunkStart, targetEnd);
      let splitAt = -1;
      const boundaryRe = /(?:[.!?][ \t]+|\r?\n)/g;
      let bm: RegExpExecArray | null;
      while ((bm = boundaryRe.exec(windowSlice)) !== null) {
        const candidate = chunkStart + bm.index + bm[0].length;
        if (!overlapsMaskedRange({ start: candidate - 1, end: candidate }, maskedRanges)) {
          splitAt = candidate;
        }
      }
      if (splitAt <= chunkStart) {
        const lastWs = windowSlice.lastIndexOf(' ');
        splitAt = lastWs > 0 ? chunkStart + lastWs + 1 : targetEnd;
      }
      finalRanges.push({ start: chunkStart, end: splitAt });
      chunkStart = splitAt;
    }
    if (chunkStart < r.end) {
      finalRanges.push({ start: chunkStart, end: r.end });
    }
  }

  return finalRanges.map((r) => buildSlice(r.start, r.end));
}

function rebaseIssue(issue: GrammarIssue, offset: number): GrammarIssue {
  const start = issue.span.start + offset;
  const end = issue.span.end + offset;
  return {
    ...issue,
    id: `${issue.ruleId}:${start}:${end}`,
    span: { start, end },
    suggestions: issue.suggestions.map((s) => ({ ...s })),
    lesson: {
      ...issue.lesson,
      examples: issue.lesson.examples.map((ex) => ({ ...ex })),
    },
  };
}

function buildOptionsFingerprint(
  dialectVersion: number,
  dictionaryVersion: number,
  options: LintRequestOptions,
  useMasking: boolean,
  disabledRules: Set<string>,
  dictionaryLower: Set<string>,
  mergedProfile: MergedEnglishProfile = EMPTY_MERGED_ENGLISH_PROFILE,
): string {
  const lang = options.language ?? 'plaintext';
  const register = options.siteRegister ?? '';
  const codeSwitch = options.codeSwitchingShield ? '1' : '0';
  const slop = options.antiAiSlop ? '1' : '0';
  const lexPacks = [...(options.enabledLexiconPacks ?? [])].sort().join(',');
  const disabled = [...disabledRules].sort().join(',');
  const dict = [...dictionaryLower].sort().join(',');
  let cartridgesSig = '';
  if (options.styleCartridges && options.styleCartridges.length > 0) {
    cartridgesSig = JSON.stringify(
      options.styleCartridges
        .filter((c) => c.enabled)
        .map((c) => ({
          id: c.id,
          version: c.version,
          exactCasingTerms: c.exactCasingTerms,
          termReplacements: c.termReplacements,
        })),
    );
  }
  let personalSig = '';
  if (options.personalReplacements && Object.keys(options.personalReplacements).length > 0) {
    personalSig += JSON.stringify(
      Object.entries(options.personalReplacements).sort((a, b) => a[0].localeCompare(b[0])),
    );
  }
  if (options.suggestionBoosts && Object.keys(options.suggestionBoosts).length > 0) {
    personalSig +=
      '|' +
      JSON.stringify(
        Object.entries(options.suggestionBoosts).sort((a, b) => a[0].localeCompare(b[0])),
      );
  }
  return [
    dialectVersion,
    dictionaryVersion,
    lang,
    useMasking ? '1' : '0',
    register,
    codeSwitch,
    slop,
    lexPacks,
    disabled,
    dict,
    cartridgesSig,
    personalSig,
    mergedProfile.fingerprint,
  ].join('\x1f');
}

export interface AimLinterOptions {
  binary?: BinaryModule;
  wasmUrl?: string;
  dialect?: EnglishDialect;
  linter?: Linter;
  /** Maximum cached paragraph entries for incremental linting (default 512; 0 disables cache). */
  maxParagraphCacheEntries?: number;
}

export interface LintRequestOptions {
  syntaxMasking?: boolean;
  personalDictionary?: string[];
  personalReplacements?: Record<string, string>;
  suggestionBoosts?: Record<string, Record<string, number>>;
  enabledLexiconPacks?: LexiconPackId[];
  styleCartridges?: AimStyleCartridge[];
  siteRegister?: WritingRegister;
  codeSwitchingShield?: boolean;
  antiAiSlop?: boolean;
  disabledRules?: string[];
  language?: 'plaintext' | 'markdown';
  /** Active tolerance-only English profile layers (applied in TS post-pass; never mutates Harper WASM). */
  profileLayers?: readonly EnglishProfileLayer[];
  /** Pre-merged English profile (optional optimization when reusing across paragraphs/calls). */
  mergedProfile?: MergedEnglishProfile;
  /** Enable incremental per-paragraph caching (default true). Set false to force a single full-document pass. */
  useParagraphCache?: boolean;
}

export class AimLinter {
  private linter: Linter;
  private readonly binary?: BinaryModule;
  private readonly wasmUrl?: string;
  private readonly injectedLinter: boolean;
  private currentDialect: EnglishDialect;
  private initialized = false;
  private setupPromise: Promise<void> | null = null;
  private opChain: Promise<unknown> = Promise.resolve();
  private ruleDescriptions: Record<string, string> = {};
  private importedDictionary = new Set<string>();
  private wordCache = new Map<string, { valid: boolean; topSuggestion?: string }>();
  private readonly maxParagraphCacheEntries: number;
  private paragraphCache = new Map<string, GrammarIssue[]>();
  private dialectVersion = 0;
  private dictionaryVersion = 0;
  private cacheHits = 0;
  private cacheMisses = 0;

  constructor(options: AimLinterOptions = {}) {
    this.maxParagraphCacheEntries = Math.max(
      0,
      options.maxParagraphCacheEntries ?? DEFAULT_MAX_PARAGRAPH_CACHE_ENTRIES,
    );
    this.binary = options.binary;
    this.wasmUrl = options.wasmUrl;
    this.currentDialect = options.dialect ?? 'American';
    this.injectedLinter = Boolean(options.linter);
    if (options.linter) {
      this.linter = options.linter;
    } else if (options.binary) {
      this.linter = new LocalLinter({
        binary: options.binary,
        dialect: toHarperDialect(this.currentDialect),
      });
    } else if (options.wasmUrl) {
      const binary = createBinaryModuleFromUrl(options.wasmUrl, 'full');
      this.linter = new LocalLinter({
        binary,
        dialect: toHarperDialect(this.currentDialect),
      });
    } else {
      throw new Error('AimLinter requires either `binary`, `wasmUrl`, or an injected `linter`.');
    }
  }

  private async recoverFromWasmTrapLocked(): Promise<void> {
    if (this.injectedLinter) return;
    if (this.binary) {
      this.linter = new LocalLinter({
        binary: this.binary,
        dialect: toHarperDialect(this.currentDialect),
      });
    } else if (this.wasmUrl) {
      const binary = createBinaryModuleFromUrl(this.wasmUrl, 'full');
      this.linter = new LocalLinter({
        binary,
        dialect: toHarperDialect(this.currentDialect),
      });
    } else {
      return;
    }
    const previousWords = [...this.importedDictionary];
    this.initialized = false;
    this.setupPromise = null;
    this.importedDictionary.clear();
    this.wordCache.clear();
    this.paragraphCache.clear();
    await this.linter.setup();
    try {
      this.ruleDescriptions = await this.linter.getLintDescriptions();
    } catch {
      this.ruleDescriptions = {};
    }
    this.initialized = true;
    if (previousWords.length > 0) {
      await this.linter.importWords(previousWords);
      for (const w of previousWords) this.importedDictionary.add(w);
    }
  }

  getCacheStats(): AimLinterCacheStats {
    return {
      hits: this.cacheHits,
      misses: this.cacheMisses,
      entries: this.paragraphCache.size,
      maxEntries: this.maxParagraphCacheEntries,
    };
  }

  getDialect(): EnglishDialect {
    return this.currentDialect;
  }

  clearCache(): void {
    this.paragraphCache.clear();
    this.cacheHits = 0;
    this.cacheMisses = 0;
  }

  /**
   * Returns the complete set of known rule IDs combining live Harper WASM lint descriptions
   * and all AIM Grammar TypeScript rules (used for fail-closed profile layer validation).
   */
  getKnownRuleIds(): ReadonlySet<string> {
    return new Set<string>([
      ...CORE_KNOWN_PROFILE_RULE_IDS,
      ...Object.keys(this.ruleDescriptions),
    ]);
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.opChain.then(fn, fn);
    this.opChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async setup(): Promise<void> {
    if (this.initialized) return;
    if (!this.setupPromise) {
      this.setupPromise = (async () => {
        await this.linter.setup();
        try {
          this.ruleDescriptions = await this.linter.getLintDescriptions();
        } catch {
          this.ruleDescriptions = {};
        }
        this.initialized = true;
      })().catch((err) => {
        this.setupPromise = null;
        throw err;
      });
    }
    return this.setupPromise;
  }

  async setDialect(dialect: EnglishDialect): Promise<void> {
    await this.setup();
    return this.enqueue(async () => {
      this.currentDialect = dialect;
      await this.linter.setDialect(toHarperDialect(dialect));
      this.wordCache.clear();
      this.paragraphCache.clear();
      this.dialectVersion++;
    });
  }

  async syncDictionary(words: string[]): Promise<void> {
    await this.setup();
    return this.enqueue(async () => {
      await this.syncDictionaryLocked(words);
    });
  }

  private async syncDictionaryLocked(words: string[]): Promise<void> {
    const cleaned = Array.from(new Set(words.map((w) => w.trim()).filter(Boolean)));
    const needsReset =
      cleaned.length < this.importedDictionary.size ||
      [...this.importedDictionary].some((w) => !cleaned.includes(w));

    if (needsReset) {
      await this.linter.clearWords();
      this.importedDictionary.clear();
      this.wordCache.clear();
      this.paragraphCache.clear();
      this.dictionaryVersion++;
    }

    const toAdd = cleaned.filter((w) => !this.importedDictionary.has(w));
    if (toAdd.length > 0) {
      await this.linter.importWords(toAdd);
      for (const w of toAdd) this.importedDictionary.add(w);
      this.wordCache.clear();
      this.paragraphCache.clear();
      this.dictionaryVersion++;
    }
  }

  private async inspectWordLocked(
    word: string,
  ): Promise<{ valid: boolean; topSuggestion?: string }> {
    const key = word.toLowerCase();
    if (
      TECH_ACRONYM_SAFELIST.has(key) ||
      MOBILE_EVERYDAY_SAFELIST.has(key) ||
      UNIVERSAL_VARIANT_SAFELIST.has(key) ||
      (this.currentDialect !== 'American' &&
        (NON_US_HARPER_DICTIONARY_GAPS.has(key) ||
          (this.currentDialect === 'Canadian' && CANADIAN_STANDARD_OXFORD_WORDS.has(key))))
    ) {
      return { valid: true };
    }
    if (word.length >= MAX_SAFE_WASM_TOKEN_CHARS) {
      return { valid: true };
    }
    const cached = this.wordCache.get(key);
    if (cached) return cached;

    let organized: Record<string, Lint[]>;
    try {
      organized = await this.linter.organizedLints(`The ${word}.`, {
        language: 'plaintext',
        dedup: true,
      });
    } catch (err) {
      if (isWasmTrapError(err)) {
        await this.recoverFromWasmTrapLocked();
        return { valid: true };
      }
      throw err;
    }
    let hasSpellingError = false;
    let topSuggestion: string | undefined;

    try {
      for (const [ruleId, lints] of Object.entries(organized)) {
        for (const lint of lints) {
          const kind = lint.lint_kind();
          if (ruleId === 'SpellCheck' || kind === 'Spelling' || kind === 'Typo') {
            hasSpellingError = true;
            if (!topSuggestion) {
              const raw = lint.suggestions();
              try {
                const mapped = raw.map((s) => mapSuggestion(s, word));
                const reranked = rerankSpellingSuggestions(word, mapped);
                topSuggestion = reranked[0]?.replacementText;
              } finally {
                for (const s of raw) this.safeFree(s);
              }
            }
          }
        }
      }
    } finally {
      for (const lints of Object.values(organized)) {
        for (const lint of lints) this.safeFree(lint);
      }
    }

    const result = { valid: !hasSpellingError, topSuggestion };
    if (this.wordCache.size >= 500) {
      const firstKey = this.wordCache.keys().next().value;
      if (firstKey !== undefined) this.wordCache.delete(firstKey);
    }
    this.wordCache.set(key, result);
    return result;
  }

  private async lintSegmentLocked(
    text: string,
    maskedText: string,
    maskedRanges: TextSpan[],
    useMasking: boolean,
    disabledRules: Set<string>,
    dictionaryLower: Set<string>,
    options: LintRequestOptions,
  ): Promise<GrammarIssue[]> {
    const { safeMaskedText, effectiveMaskedRanges } = sanitizeOversizedTokens(
      maskedText,
      maskedRanges,
    );
    if (!safeMaskedText.trim()) {
      return [];
    }

    const protectedPhraseRanges = collectProtectedPhraseRanges(text);

    let organized: Record<string, Lint[]>;
    try {
      organized = await this.linter.organizedLints(safeMaskedText, {
        language: options.language ?? 'plaintext',
        dedup: false,
      });
    } catch (err) {
      if (isWasmTrapError(err)) {
        await this.recoverFromWasmTrapLocked();
        return [];
      }
      throw err;
    }

    const issues: GrammarIssue[] = [];
    const docSpellingSpans: TextSpan[] = [];
    const misspelledSpans: Array<{ span: TextSpan; text: string; topSpellSuggestion?: string }> = [];
    const pendingSpellingIssueIndices: number[] = [];

    try {
      for (const [ruleId, lints] of Object.entries(organized)) {
        const ruleDisabled = disabledRules.has(ruleId);

        for (const lint of lints) {
          const spanObj = lint.span();
          const span = { start: spanObj.start, end: spanObj.end };
          this.safeFree(spanObj);

          if (overlapsMaskedRange(span, effectiveMaskedRanges)) {
            continue;
          }

          const problemText = text.slice(span.start, span.end);
          const trimmedLower = problemText.trim().toLowerCase();
          const lintKind = lint.lint_kind();
          const category = mapLintKindToCategory(lintKind, ruleId);

          // Guard #113: Never mangle protected embedded foreign/Latin phrases ("force majeure", "carpe diem", "Wi-Fi")
          if (overlapsMaskedRange(span, protectedPhraseRanges)) {
            continue;
          }

          // Guard #116: Never mangle sentence-final pronoun "I." or Roman numerals ("I.", "II.", "III.", "IV.")
          // into "IF" or strip their terminal period, and protect scoped single-letter list markers / initials ("A. First", "J. Smith").
          if (
            category === 'spelling' &&
            (/^[IVXLCDM]+\.$/.test(problemText.trim()) ||
              (/^[A-Z]\.$/.test(problemText.trim()) &&
                (span.start === 0 ||
                  /(?:^|\n|[.!?:;(\[\u201c\u2018])\s*$/.test(
                    text.slice(Math.max(0, span.start - 4), span.start),
                  ) ||
                  /^\s+\p{Lu}/u.test(text.slice(span.end, Math.min(text.length, span.end + 4))))))
          ) {
            continue;
          }

          // Guard #113: Never mangle dropped-g informal apostrophes ("doin'" -> "doing'"),
          // lone possessive fragments ("A.I.M.'s" -> "'so"), single-letter plurals ("i's", "A's"),
          // title abbreviations before capitalized names ("Sen. Garcia"), European surname particles
          // ("van der Berg"), math/physics symbols before <sup>/<sub> ("mc<sup>2</sup>"),
          // or hyphenated lowercase slugs ("aim-joshua" -> "aim-Joshua")
          if (
            category === 'spelling' &&
            ((span.end < text.length &&
              (text[span.end] === "'" || text[span.end] === '’') &&
              /in$/i.test(trimmedLower) &&
              trimmedLower.length >= 4) ||
              (trimmedLower === 's' &&
                span.start > 0 &&
                (text[span.start - 1] === "'" || text[span.start - 1] === '’')) ||
              /^[A-Za-z]['’]s$/.test(problemText.trim()) ||
              (text[span.end] === '.' &&
                /^(?:Sen|Rep|Gov|Rev|Col|Capt|Sgt|Lt|Gen|Hon|Est|Ave|Blvd|Approx|Cf|Ibid)$/i.test(
                  problemText.trim(),
                )) ||
              (SURNAME_PARTICLES.has(trimmedLower) &&
                /^\s+\p{Lu}/u.test(text.slice(span.end, span.end + 8))) ||
              (problemText.trim().length <= 2 &&
                /^<(?:sup|sub)\b/i.test(text.slice(span.end, span.end + 10))))
          ) {
            continue;
          }

          // Guard #112/#113: Preserve single-letter plurals ("t's", "i's", "A's") and math/physics symbols
          // before <sup>/<sub> ("mc<sup>2</sup>") from OrthographicConsistency ("t's"->"T's", "mc"->"MC"),
          // and preserve "Est." ("Est. 1998") from OrthographicConsistency -> "EST."
          if (
            ruleId === 'OrthographicConsistency' &&
            ((problemText.trim() === 'Est' && text[span.end] === '.') ||
              /^[A-Za-z]['’]s$/.test(problemText.trim()) ||
              (problemText.trim().length <= 2 &&
                /^<(?:sup|sub)\b/i.test(text.slice(span.end, span.end + 10))))
          ) {
            continue;
          }

          if (
            category === 'spelling' &&
            (dictionaryLower.has(trimmedLower) ||
              TECH_ACRONYM_SAFELIST.has(trimmedLower) ||
              MOBILE_EVERYDAY_SAFELIST.has(trimmedLower) ||
              UNIVERSAL_VARIANT_SAFELIST.has(trimmedLower) ||
              isSmsShorthandR(text, span, trimmedLower) ||
              (this.currentDialect !== 'American' &&
                (NON_US_HARPER_DICTIONARY_GAPS.has(trimmedLower) ||
                  (this.currentDialect === 'Canadian' &&
                    CANADIAN_STANDARD_OXFORD_WORDS.has(trimmedLower)))))
          ) {
            continue;
          }

          // Guard #123: Protect standard scientific/Latin hyphenated left prefixes
          // ("intra-abdominal", "vaso-active", "immuno-compromised", "extra-cellular")
          if (
            category === 'spelling' &&
            text[span.end] === '-' &&
            /\p{L}/u.test(text[span.end + 1] ?? '') &&
            HYPHEN_PREFIX_SAFELIST.has(trimmedLower)
          ) {
            continue;
          }

          // Guard #112/#111/#117/#123: Skip false SentenceCapitalization after abbreviations
          // ("Inc. held", "Jr. went", "viz. the", "Mme. de"), multi-letter Roman numerals
          // ("Louis XIV. was...", "Volume II. contains..."), directly after a dot ("os.path.join"),
          // after leading ellipses ("...and then"), or on technical/brand tokens (iPhone, eBay, macOS, x86, user@host, src/main, npm)
          let isLiteraryOrClauseCapDemote = false;
          if (ruleId === 'SentenceCapitalization') {
            const beforeCap = text.slice(Math.max(0, span.start - 24), span.start);
            const fullToken = extractFullTokenAtSpan(text, span);
            if (
              ABBREV_BEFORE_CAP_RE.test(beforeCap) ||
              MULTI_ROMAN_BEFORE_CAP_RE.test(beforeCap) ||
              LEADING_ELLIPSIS_BEFORE_CAP_RE.test(beforeCap) ||
              (span.start > 0 && text[span.start - 1] === '.') ||
              /^[a-z].*[A-Z]/.test(fullToken) ||
              /[0-9.@/_]/.test(fullToken) ||
              TECH_ACRONYM_SAFELIST.has(trimmedLower)
            ) {
              continue;
            }
            if (SENTENCE_CAP_LITERARY_OR_CLAUSE_RE.test(beforeCap)) {
              isLiteraryOrClauseCapDemote = true;
            }
          }

          // Guard #114: Do not turn duplicate "a a" into "an a" (ContextDuplicateArticleA deletes the extra "a")
          if (
            ruleId === 'AnA' &&
            trimmedLower === 'a' &&
            /^\s+a\b/i.test(text.slice(span.end, span.end + 8))
          ) {
            continue;
          }

          // Guard #111/#118/#123: AnA outline marker ("A. Introduction" / "A) Intro"),
          // silent-h suppression (incl. British "an honour" & hyphenated "an hour-long"),
          // structural [FHLMNRSX] initialism guard (incl. hyphenated "an HTML-like"),
          // bidirectional SQL/FAQ, pronounceable HUD/HIPAA/HEPA, and contested unstressed-h demotion
          let isContestedHArticleDemote = false;
          if (ruleId === 'AnA') {
            if (
              problemText.trim() === 'A' &&
              (text[span.end] === '.' || text[span.end] === ')')
            ) {
              continue;
            }
            const nextTokenMatch = /^\s+([A-Za-z][A-Za-z'-]*)/.exec(
              text.slice(span.end, span.end + 32),
            );
            const nextWord = nextTokenMatch?.[1] ?? '';
            const leadSegment = nextWord.split('-')[0] ?? nextWord;
            if (AMBIGUOUS_ARTICLE_ACRONYMS.has(leadSegment)) {
              continue;
            }
            if (trimmedLower === 'a' && PRONOUNCEABLE_H_ACRONYMS.has(leadSegment)) {
              continue;
            }
            if (trimmedLower === 'an') {
              if (
                SILENT_H_ROOT_RE.test(leadSegment) ||
                isVowelSoundInitialism(leadSegment) ||
                /^(?:[AEIO][a-z]+[A-Z]|[aeio][A-Z])/.test(leadSegment)
              ) {
                continue;
              }
              if (CONTESTED_H_WORDS_RE.test(leadSegment)) {
                isContestedHArticleDemote = true;
              }
            }
          }

          // Guard #105: Harper's NominalWants rewrites missing-apostrophe "wont" -> "want"/"wants"
          // ("They wont listen." -> "They want listen."). Suppress so ContextWontContraction heals -> "won't".
          if (ruleId === 'NominalWants' && trimmedLower === 'wont') {
            continue;
          }

          // Guard #105/#112: Preserve intentional tab characters (\t), Markdown table pipe padding
          // ("| Name | Value |"), trailing Markdown hard-break double spaces ("  \n" or "  $"),
          // and spaces before relative paths (".\scripts\run.bat")
          if (
            ruleId === 'Spaces' &&
            (problemText.includes('\t') ||
              text[span.end] === '|' ||
              (span.start > 0 && text[span.start - 1] === '|') ||
              text.slice(span.end, span.end + 2) === '.\\' ||
              text.slice(span.end, span.end + 3) === '..\\' ||
              (problemText === '  ' && (span.end === text.length || text[span.end] === '\n')))
          ) {
            continue;
          }

          // Guard #81: Harper's PronounVerbAgreement mis-parses "you guys" as verb "to guy"
          // and rewrites "guys" -> "guy". Preserve everyday English "you guys" / "u guys".
          if (
            ruleId === 'PronounVerbAgreement' &&
            trimmedLower === 'guys' &&
            /\b(?:you|u)\s+$/i.test(text.slice(Math.max(0, span.start - 10), span.start))
          ) {
            continue;
          }

          // Guard #120: Harper's ModalBeAdjective misfires on idiomatic comparative modals
          // ("would sooner", "would rather", "had sooner", "had rather", "had better").
          if (
            ruleId === 'ModalBeAdjective' &&
            /^\s+(?:sooner|rather|better)\b/i.test(text.slice(span.end, span.end + 16))
          ) {
            continue;
          }

          // Guard #94 / GRAM-034: Harper's built-in InThe rule rewrites "int he" -> "in the"
          // inside unmasked C/Java/C# variable declarations ("int he = 0;", "int he;", "int he,").
          if (
            ruleId === 'InThe' &&
            trimmedLower === 'int he' &&
            /^[ \t]*[=;(,]/.test(text.slice(span.end, span.end + 16))
          ) {
            continue;
          }

          // Record ONLY single-word spelling spans from Harper's primary pass (0 extra WASM calls)
          // so multi-word Typo/CompoundNouns lints (e.g. "out ward") never mark valid words misspelled.
          if (
            (ruleId === 'SpellCheck' || lintKind === 'Spelling') &&
            !/\s/.test(problemText.trim())
          ) {
            docSpellingSpans.push(span);
          }

          if (ruleDisabled) continue;

          // Allow grammatical repeated words ("had had", "that that") that Harper's RepeatedWords flags
          if (
            ruleId === 'RepeatedWords' &&
            (trimmedLower === 'had had' || trimmedLower === 'that that')
          ) {
            continue;
          }

          // Do-No-Harm guard (GRAM-027): if a sentence-initial token was masked to spaces
          // (e.g. "CRM's pipeline...", "SSO tokens...", "v2 builds..."), Harper sees the 2nd word
          // as sentence-opening and emits a false SentenceCapitalization lint. Suppress it.
          if (
            ruleId === 'SentenceCapitalization' &&
            useMasking &&
            maskedRanges.some((r) => {
              if (r.end > span.start) return false;
              const between = text.slice(r.end, span.start);
              return !/[\n.!?]/.test(between) && between.trim() === '';
            })
          ) {
            continue;
          }

          // Respect user-opted dictionary/lexicon/cartridge casing (e.g. "wasm", "nerf", "dps")
          // and never auto-rewrite casual "Ok"/"ok" or mobile shorthands ("u"->"U", "u r"->"u R") via OrthographicConsistency.
          if (
            (ruleId === 'OrthographicConsistency' || ruleId === 'SentenceCapitalization') &&
            (dictionaryLower.has(trimmedLower) ||
              trimmedLower === 'ok' ||
              MOBILE_EVERYDAY_SAFELIST.has(trimmedLower) ||
              isSmsShorthandR(text, span, trimmedLower))
          ) {
            continue;
          }

          // Allow standard dev abbreviation "config" in technical register or with Dev/AI pack
          if (
            ruleId === 'ExpandConfiguration' &&
            (options.siteRegister === 'technical' ||
              options.enabledLexiconPacks?.includes('dev_ai'))
          ) {
            continue;
          }

          const rawSuggestions = lint.suggestions();
          let suggestions: IssueSuggestion[];
          try {
            suggestions = rawSuggestions.map((s) => mapSuggestion(s, problemText));
          } finally {
            for (const s of rawSuggestions) this.safeFree(s);
          }

          let message = lint.message();
          const isTrueSpelling = ruleId === 'SpellCheck' || lintKind === 'Spelling';
          const isSafeSpellingTypo =
            lintKind === 'Typo' && !isTrueSpelling && SAFE_BULK_FIX_RULES.has(ruleId);
          const isDemotedContextTypo =
            lintKind === 'Typo' && !isTrueSpelling && !SAFE_BULK_FIX_RULES.has(ruleId);
          const isSpelling = isTrueSpelling || isSafeSpellingTypo;

          // Phase I.2 (#129 Q4): Symmetric US -> non-US (British/Canadian/Australian/Indian)
          // Dialect Tutor demotion before Waves 1-3 US-LM reranking can displace Commonwealth
          // candidates (e.g. "odor"->"odour" vs. "door", "rumor"->"rumour" vs. "tumor").
          // Only fires on lints Harper actually emitted — never synthesizes new lints on
          // valid homographs ("check", "story", "draft", "tire", "program", "curb").
          let nonUsVariantTarget: string | null = null;
          if (
            this.currentDialect !== 'American' &&
            (ruleId === 'SpellCheck' ||
              ruleId === 'RegularIrregulars' ||
              (ruleId === 'SplitWords' &&
                Object.hasOwn(AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS, trimmedLower)))
          ) {
            const matchIdx = suggestions.findIndex(
              (s) =>
                s.kind === 'replace' &&
                Boolean(s.replacementText) &&
                isAmericanToCommonwealthVariant(problemText, s.replacementText),
            );
            if (matchIdx >= 0) {
              const matched = suggestions[matchIdx];
              if (matchIdx > 0) {
                suggestions = [
                  matched,
                  ...suggestions.slice(0, matchIdx),
                  ...suggestions.slice(matchIdx + 1),
                ];
              }
              nonUsVariantTarget = matched.replacementText;
            } else if (Object.hasOwn(AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS, trimmedLower)) {
              const cased = applySourceTokenCasing(
                problemText.trim(),
                AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS[trimmedLower],
              );
              const filteredRest =
                ruleId === 'SplitWords'
                  ? []
                  : suggestions.filter(
                      (s) => s.replacementText.trim().toLowerCase() !== cased.toLowerCase(),
                    );
              suggestions = [
                { kind: 'replace', replacementText: cased, label: cased },
                ...filteredRest,
              ];
              nonUsVariantTarget = cased;
            }
          }
          const isReverseDialectVariantDemote =
            this.currentDialect !== 'American' && nonUsVariantTarget !== null;
          if (isReverseDialectVariantDemote && nonUsVariantTarget) {
            message = `American English spelling "${problemText}" — ${this.currentDialect} English uses "${nonUsVariantTarget}".`;
          }

          const topReplacement = suggestions[0]?.replacementText ?? '';

          // Guard #120: Protect hyphenated compound participle halves ("ill-natured", "hard-hearted",
          // "cold-blooded", "wide-eyed", "well-meaning") when Harper checks the right half in isolation.
          const isHyphenCompoundParticipleHalf =
            ruleId === 'SpellCheck' &&
            span.start >= 2 &&
            text[span.start - 1] === '-' &&
            /\p{L}/u.test(text[span.start - 2]) &&
            /^[a-z]{4,}(?:ed|ing)$/.test(problemText.trim());
          if (isHyphenCompoundParticipleHalf) {
            continue;
          }

          // Guard #111: Do not capitalize lowercase segments inside hyphenated slugs ("aim-joshua" -> "aim-Joshua")
          // or lowercase slang/chat tokens when the ONLY suggested change is capitalizing a lowercase word
          if (
            ruleId === 'SpellCheck' &&
            problemText === trimmedLower &&
            topReplacement.toLowerCase() === trimmedLower &&
            ((span.start > 0 && text[span.start - 1] === '-') || text[span.end] === '-')
          ) {
            continue;
          }
          // Guard #113: Never allow SpellCheck to corrupt a British -ise/-ised/-ising verb into a plural noun (-ies)
          if (
            ruleId === 'SpellCheck' &&
            /is(?:e|ed|ing)$/i.test(trimmedLower) &&
            /ies$/i.test(topReplacement.trim())
          ) {
            continue;
          }
          // Guard #114: Suppress Harper's SplitWords on curated known typos ("greatfull"->"great full")
          // so ContextCuratedGreatfull / SpellCheck heals them to the real target ("grateful").
          if (ruleId === 'SplitWords' && Object.hasOwn(CURATED_THUMB_TYPO_TARGETS, trimmedLower)) {
            continue;
          }
          // Guard #105: Never delete the space directly before Markdown image/link syntax ("and ![img](...)")
          if (
            ruleId === 'Spaces' &&
            topReplacement === '' &&
            (text.slice(span.end, span.end + 2) === '![' || text[span.end] === '[')
          ) {
            continue;
          }
          // Do-No-Harm guard: never auto-mutate optional hyphenation preferences
          // (e.g. "re-running" -> "rerunning", "auto-detection" -> "autodetection")
          // or open/closed compound style swaps ("spellcheckers" <-> "spell checkers",
          // "web store" <-> "webstore") during 1-click bulk fix.
          const isOptionalHyphenOrCompoundChurn =
            (problemText.includes('-') &&
              problemText.replace(/-/g, '').toLowerCase() === topReplacement.toLowerCase()) ||
            (ruleId === 'CompoundNouns' &&
              problemText.replace(/\s+/g, '').toLowerCase() ===
                topReplacement.replace(/\s+/g, '').toLowerCase());
          // Hold casual style & typographic churn rules out of 1-click bulk fix (#76, #81)
          // For DiscourseMarkers, auto-apply only capitalized sentence-initial formal connectors
          // ("However,", "Therefore,", "Hence,", "Instead,") while holding casual "also" as advisory.
          const isCasualStyleHold =
            STYLISTIC_CHURN_HOLD_RULES.has(ruleId) ||
            isLiteraryOrClauseCapDemote ||
            isContestedHArticleDemote ||
            isReverseDialectVariantDemote ||
            isDemotedContextTypo ||
            (ruleId === 'DiscourseMarkers' &&
              !SAFE_SENTENCE_INITIAL_DISCOURSE_MARKERS.has(problemText.trim()));
          // SplitWords precision gate (#81): only allow 1-click bulk split for idiomatic 2-word
          // phrases or high-strength offline bigrams (prevents splitting technical tokens/names like "glycollate").
          const isLowConfidenceSplitWords =
            ruleId === 'SplitWords' &&
            (() => {
              const repLower = topReplacement.trim().toLowerCase();
              if (IDIOMATIC_TWO_WORD_SPLITS.has(repLower)) return false;
              const parts = repLower.split(/\s+/);
              if (parts.length !== 2) return true;
              return getOfflineBigramStrength(parts[0], parts[1]) < 4;
            })();
          const isSafeGrammar =
            !isOptionalHyphenOrCompoundChurn &&
            !isCasualStyleHold &&
            !isLowConfidenceSplitWords &&
            (SAFE_BULK_FIX_RULES.has(ruleId) || SAFE_BULK_FIX_KINDS.has(lintKind));

          const effectiveCategory: GrammarIssue['category'] = isCasualStyleHold
            ? 'style'
            : category;
          const severity: GrammarIssue['severity'] =
            effectiveCategory === 'spelling' && !isCasualStyleHold && !isLowConfidenceSplitWords
              ? 'error'
              : effectiveCategory === 'grammar' || effectiveCategory === 'punctuation'
                ? 'warning'
                : 'suggestion';

          const lesson = isLiteraryOrClauseCapDemote
            ? {
                ruleId,
                title: 'Capitalization After Punctuation',
                summary:
                  'Modern American English usually capitalizes after "?" or "!", whereas dialogue tags, parentheticals, colons/semicolons, dashes, and classic literature often stay lowercase.',
                whyItMatters:
                  'Capitalizing signals a brand-new sentence, while lowercase preserves continuity inside dialogue tags ("What?" she asked) or mid-sentence clauses.',
                tip: 'Keep lowercase for dialogue tags and mid-sentence clauses; capitalize if you are starting a fresh standalone sentence.',
                examples: [
                  { wrong: 'Are you coming? let us go.', right: 'Are you coming? Let us go.' },
                  { wrong: '"What?" She asked.', right: '"What?" she asked.' },
                ],
              }
            : isContestedHArticleDemote
              ? {
                  ruleId,
                  title: 'Articles Before Unstressed "h" Words',
                  summary:
                    'Modern American English typically uses "a" when the "h" is pronounced ("a historical event", "a hotel"), while traditional and British prose sometimes uses "an".',
                  whyItMatters:
                    'Both forms appear in published books, so aim-grammar flags this as an educational note rather than auto-rewriting your voice.',
                  tip: 'Use "a" if you pronounce the "h" aloud ("a hotel"); keep "an" before silent "h" words ("an hour", "an honour").',
                  examples: [
                    { wrong: 'It was an historical moment.', right: 'It was a historical moment.' },
                  ],
                }
                : isReverseDialectVariantDemote &&
                    this.currentDialect !== 'American' &&
                    nonUsVariantTarget
                  ? buildNonUsDialectLesson(
                      ruleId,
                      this.currentDialect,
                      problemText,
                      nonUsVariantTarget,
                    )
                  : buildGrammarLesson(ruleId, lintKind, message, this.ruleDescriptions[ruleId]);

          const issueIdx = issues.length;
          issues.push({
            id: `${ruleId}:${span.start}:${span.end}`,
            ruleId,
            lintKind,
            category: effectiveCategory,
            severity,
            span,
            problemText,
            message,
            suggestions: suggestions.slice(0, 5),
            safeForSpellingFix:
              isSpelling &&
              !isOptionalHyphenOrCompoundChurn &&
              !isCasualStyleHold &&
              !isLowConfidenceSplitWords &&
              suggestions.length > 0,
            safeForBulkFix:
              (isSpelling || isSafeGrammar) &&
              !isOptionalHyphenOrCompoundChurn &&
              !isCasualStyleHold &&
              !isLowConfidenceSplitWords &&
              suggestions.length > 0,
            lesson,
          });

          if (isTrueSpelling && !isCasualStyleHold && !isLowConfidenceSplitWords) {
            pendingSpellingIssueIndices.push(issueIdx);
          }
        }
      }
    } finally {
      for (const lints of Object.values(organized)) {
        for (const lint of lints) this.safeFree(lint);
      }
    }

    // O(1) in-document token validity predicate backed by Harper's primary organizedLints pass
    // + Guardrail 2: active English Profile `protectWords` (incl. hyphenated/apostrophe tokens like "to-day", "'tis")
    const activeProfile =
      options.mergedProfile ?? mergeEnglishProfileLayers(options.profileLayers);
    const isSpanValidInDoc = (start: number, end: number): boolean => {
      const lower = text.slice(start, end).trim().toLowerCase();
      if (!lower) return true;
      if (
        dictionaryLower.has(lower) ||
        TECH_ACRONYM_SAFELIST.has(lower) ||
        MOBILE_EVERYDAY_SAFELIST.has(lower) ||
        UNIVERSAL_VARIANT_SAFELIST.has(lower) ||
        isSpanProtectedByProfile(text, { start, end }, activeProfile) ||
        (this.currentDialect !== 'American' &&
          (NON_US_HARPER_DICTIONARY_GAPS.has(lower) ||
            (this.currentDialect === 'Canadian' && CANADIAN_STANDARD_OXFORD_WORDS.has(lower)) ||
            isVerifiedAmericanVariantWord(lower)))
      ) {
        return true;
      }
      for (const sp of docSpellingSpans) {
        if (sp.start < end && sp.end > start) return false;
      }
      return true;
    };

    // Wave 0: Heal structural punctuation, ±1 space-shift boundaries, and accidental space splits
    // using zero-WASM in-document validity checks so they act as clean anchors for the solver.
    const strayIssues = await detectStrayPunctuationWords(
      text,
      maskedText,
      async (word) => (await this.inspectWordLocked(word)).valid,
      disabledRules,
      async (word) => {
        const res = await this.inspectWordLocked(word);
        return res.topSuggestion
          ? [{ kind: 'replace', replacementText: res.topSuggestion, label: res.topSuggestion }]
          : [];
      },
    );
    const spaceShiftIssues = await detectSpaceShiftWords(
      text,
      maskedText,
      (word) => this.inspectWordLocked(word),
      disabledRules,
      isSpanValidInDoc,
    );
    const accidentalSplitIssues = await detectAccidentalSplitWords(
      text,
      maskedText,
      async (word) => (await this.inspectWordLocked(word)).valid,
      disabledRules,
      isSpanValidInDoc,
    );
    const wave0Anchors = [...strayIssues, ...spaceShiftIssues, ...accidentalSplitIssues];

    // Cascade "a" vs. "an" article check against Wave-0 healed replacements (#139):
    // e.g. "there is an l;age blank area" -> Wave 0 heals "l;age" -> "large", so "an" -> "a"
    // fires in the same pass instead of requiring a second re-lint after fixing "l;age".
    const wave0ArticleIssues: GrammarIssue[] = [];
    if (!disabledRules.has('AnA')) {
      for (const anchor of wave0Anchors) {
        if (!anchor.safeForBulkFix) continue;
        const healedFirst = anchor.suggestions[0]?.replacementText.trim().split(/\s+/)[0] ?? '';
        if (healedFirst.length < 3 || !/^[A-Za-z]+$/.test(healedFirst)) continue;
        if (healedFirst === healedFirst.toUpperCase()) continue;
        const prefixSlice = maskedText.slice(Math.max(0, anchor.span.start - 10), anchor.span.start);
        const artMatch = /(?:^|[^A-Za-z0-9_'-])(an|a)([ \t]+)$/i.exec(prefixSlice);
        if (!artMatch) continue;
        const rawArticle = artMatch[1];
        const wsAfter = artMatch[2];
        const artEnd = anchor.span.start - wsAfter.length;
        const artStart = artEnd - rawArticle.length;
        if (useMasking && overlapsMaskedRange({ start: artStart, end: artEnd }, maskedRanges)) {
          continue;
        }
        const artLower = rawArticle.toLowerCase();
        const healedLower = healedFirst.toLowerCase();
        const clearlyNeedsA =
          /^[bcdfgjklmnpqrstvwxz][a-z]{2,}$/.test(healedLower) ||
          /^(?:uni(?:versit|form|on|que|t)|use(?:r|rs|ful|less)|euro|one|once)/.test(healedLower);
        const clearlyNeedsAn =
          (/^[aeio][a-z]{2,}$/.test(healedLower) &&
            !/^(?:one|once|euro)/.test(healedLower)) ||
          /^(?:hour|hours|honest|honor|honour|heir)\b/.test(healedLower);
        if (artLower === 'an' && clearlyNeedsA) {
          const rep = rawArticle[0] === 'A' ? 'A' : 'a';
          wave0ArticleIssues.push({
            id: `AnA:${artStart}:${artEnd}`,
            ruleId: 'AnA',
            lintKind: 'Miscellaneous',
            category: 'grammar',
            severity: 'warning',
            span: { start: artStart, end: artEnd },
            problemText: text.slice(artStart, artEnd),
            message: `Use "${rep}" before "${healedFirst}".`,
            suggestions: [{ kind: 'replace', replacementText: rep, label: rep }],
            safeForSpellingFix: false,
            safeForBulkFix: true,
            lesson: buildGrammarLesson(
              'AnA',
              'Miscellaneous',
              `Use "${rep}" before consonant-sound words like "${healedFirst}".`,
            ),
          });
        } else if (artLower === 'a' && clearlyNeedsAn) {
          const rep = rawArticle === 'A' ? 'An' : 'an';
          wave0ArticleIssues.push({
            id: `AnA:${artStart}:${artEnd}`,
            ruleId: 'AnA',
            lintKind: 'Miscellaneous',
            category: 'grammar',
            severity: 'warning',
            span: { start: artStart, end: artEnd },
            problemText: text.slice(artStart, artEnd),
            message: `Use "${rep}" before "${healedFirst}".`,
            suggestions: [{ kind: 'replace', replacementText: rep, label: rep }],
            safeForSpellingFix: false,
            safeForBulkFix: true,
            lesson: buildGrammarLesson(
              'AnA',
              'Miscellaneous',
              `Use "${rep}" before vowel-sound words like "${healedFirst}".`,
            ),
          });
        }
      }
    }

    // Personal Typo Memory rules taught explicitly via Active-Learning popup or Personal Profile import
    if (options.personalReplacements && Object.keys(options.personalReplacements).length > 0) {
      const personalMap = options.personalReplacements;
      const wordRe = /\b[A-Za-z][A-Za-z0-9';,-]{0,48}\b/g;
      let m: RegExpExecArray | null;
      while ((m = wordRe.exec(maskedText)) !== null) {
        const rawTok = m[0];
        const key = rawTok.toLowerCase();
        // GRAM-026: strictly check own properties so "constructor"/"toString"/"valueOf" never resolve to Function
        if (!Object.hasOwn(personalMap, key)) continue;
        const target = personalMap[key];
        if (typeof target !== 'string' || !target || target.toLowerCase() === key) continue;
        const span = { start: m.index, end: m.index + rawTok.length };
        if (useMasking && overlapsMaskedRange(span, maskedRanges)) continue;
        const cased =
          rawTok[0] >= 'A' && rawTok[0] <= 'Z' && target[0] >= 'a' && target[0] <= 'z'
            ? target[0].toUpperCase() + target.slice(1)
            : target;
        issues.push({
          id: `PersonalTypoMemory:${span.start}:${span.end}`,
          ruleId: 'PersonalTypoMemory',
          lintKind: 'Typo',
          category: 'spelling',
          severity: 'error',
          span,
          problemText: text.slice(span.start, span.end),
          message: `Personal typo memory: "${rawTok}" → "${cased}".`,
          suggestions: [{ kind: 'replace', replacementText: cased, label: cased }],
          safeForSpellingFix: true,
          safeForBulkFix: true,
          lesson: buildGrammarLesson(
            'PersonalTypoMemory',
            'Typo',
            `Personal fix: "${rawTok}" → "${cased}".`,
            'Learned locally from your own custom fixes or imported Personal Typo Profile.',
          ),
        });
      }
    }

    // Waves 1–3: Wheel-of-Fortune iterative solver — augments missing 1-edit candidates
    // (e.g. "trned" -> "turned", "nd" -> "and"), locks slam-dunk anchors first, and re-scores
    // ambiguous words against solved neighbor context + personal adaptive suggestion boosts.
    if (pendingSpellingIssueIndices.length > 0) {
      const spellingItems = pendingSpellingIssueIndices.map((idx) => ({
        span: issues[idx].span,
        problemText: issues[idx].problemText,
        suggestions: issues[idx].suggestions,
      }));
      const extraAugmentWords =
        options.personalDictionary && options.personalDictionary.length > 0
          ? [...SAFELIST_AUGMENT_WORDS, ...options.personalDictionary]
          : SAFELIST_AUGMENT_WORDS;
      const solved = solveSpellingIssuesIteratively(
        text,
        spellingItems,
        wave0Anchors,
        3,
        options.suggestionBoosts,
        extraAugmentWords,
      );
      for (let k = 0; k < pendingSpellingIssueIndices.length; k++) {
        const idx = pendingSpellingIssueIndices[k];
        const iss = issues[idx];
        const sol = solved[k];
        iss.suggestions = sol.suggestions.slice(0, 5);
        const topRep = iss.suggestions[0]?.replacementText ?? '';
        const isOptionalHyphen =
          iss.problemText.includes('-') &&
          iss.problemText.replace(/-/g, '').toLowerCase() === topRep.toLowerCase();
        // Proper-Noun & Diacritic Do-No-Harm Shield (#81, #105, #111, #113):
        // Hold Title-Case names, cities, brands, honorific-preceded names ("Mr. Eze", "Hi Orla"),
        // and accented loanwords ("fiancée", "crème brûlée", "André") out of 1-click bulk fix
        // unless the lowercase word is an explicit curated English typo.
        const isMidProperNoun = isLikelyMidSentenceProperNoun(text, iss.span, iss.problemText);
        const isTitleCaseWord = isLikelyTitleCaseWord(iss.problemText);
        const beforeToken = text.slice(Math.max(0, iss.span.start - 20), iss.span.start);
        const afterHonorific = HONORIFIC_OR_GREETING_BEFORE_RE.test(beforeToken);
        const hasLatinDiacritic = LATIN_DIACRITIC_RE.test(iss.problemText);
        const pLowerAll = iss.problemText.toLowerCase();
        const isCuratedKnownTypo = Object.hasOwn(CURATED_THUMB_TYPO_TARGETS, pLowerAll);

        const isProperNounHold =
          iss.ruleId === 'SpellCheck' &&
          Boolean(topRep) &&
          !isCuratedKnownTypo &&
          (hasLatinDiacritic ||
            (isTitleCaseWord &&
              (() => {
                if (afterHonorific) return true;
                const pLower = pLowerAll;
                const rLower = topRep.toLowerCase();
                const dist = keyboardWeightedDistance(pLower, rLower);
                // Calendar days, months, and major languages ("Firday"->"Friday", "Tueday"->"Tuesday",
                // "Octber"->"October", "Enlish"->"English") are never arbitrary person/place names
                if (CALENDAR_AND_LANGUAGE_WORDS.has(rLower) && dist <= 1.2) {
                  return false;
                }
                // Pure transposition of a known English word or common place ("Teh"->"The",
                // "Shoudl"->"Should", "Flordia"->"Florida")
                const rank = getWordFrequencyRank(rLower);
                const tier = getWordFrequencyTier(rLower);
                const isKnownTarget =
                  (rank >= 0 && rank <= 12000) ||
                  tier > 0 ||
                  TECH_ACRONYM_SAFELIST.has(rLower);
                const isPureTransposition =
                  pLower.length === rLower.length &&
                  !rLower.includes(' ') &&
                  pLower.split('').sort().join('') === rLower.split('').sort().join('');
                if (isPureTransposition && isKnownTarget) {
                  return false;
                }
                // Dropped apostrophe in standard English contractions ("Im"->"I'm", "Dont"->"Don't",
                // "Cant"->"Can't", "Didnt"->"Didn't", "Youre"->"You're", "Theyre"->"They're")
                if (
                  rLower.includes("'") &&
                  rLower.replace(/'/g, '') === pLower &&
                  /^(?:i'm|i've|i'll|i'd|don't|doesn't|didn't|can't|won't|wouldn't|couldn't|shouldn't|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|you're|you've|you'll|you'd|they're|they've|they'll|they'd|we're|we've|we'll|we'd|he's|she's|it's|that's|there's|here's|what's|who's|let's)$/.test(
                    rLower,
                  )
                ) {
                  return false;
                }
                // True adjacent doubled-letter slip ("Helo"->"Hello", "Tommorow"->"Tomorrow",
                // "Accomodations"->"Accommodations") — never arbitrary deletions like "Jaxson"->"Jason" or "Dade"->"Dad"
                const isTrueDoubleLetterSlip = (() => {
                  if (Math.abs(pLower.length - rLower.length) !== 1) return false;
                  const longer = rLower.length > pLower.length ? rLower : pLower;
                  const shorter = rLower.length > pLower.length ? pLower : rLower;
                  for (let idx = 0; idx < longer.length - 1; idx++) {
                    if (
                      longer[idx] === longer[idx + 1] &&
                      longer.slice(0, idx) + longer.slice(idx + 1) === shorter
                    ) {
                      return true;
                    }
                  }
                  return false;
                })();
                if (isTrueDoubleLetterSlip && isKnownTarget) {
                  return false;
                }
                const isSingleDroppedLetter =
                  rLower.length === pLower.length + 1 &&
                  rLower !== `${pLower}s` &&
                  (() => {
                    let pi = 0;
                    let ri = 0;
                    let skipped = 0;
                    while (pi < pLower.length && ri < rLower.length) {
                      if (pLower[pi] === rLower[ri]) {
                        pi++;
                        ri++;
                      } else {
                        skipped++;
                        ri++;
                        if (skipped > 1) return false;
                      }
                    }
                    return pi === pLower.length;
                  })();
                // Hold mid-sentence capitalized proper nouns aggressively unless clearly a 7+ char
                // dropped-letter typo of a common English/tech word ("Coporate"->"Corporate",
                // "Chapionship"->"Championship", "Spellcheckr"->"Spellchecker"), while still
                // holding same-length name substitutions like "Maitland"->"Mainland".
                if (isMidProperNoun) {
                  const isHighFreqLongTypo =
                    pLower.length >= 7 &&
                    isKnownTarget &&
                    (isSingleDroppedLetter || (dist <= 0.95 && (tier === 1 || tier === 2)));
                  return !isHighFreqLongTypo;
                }
                // Sentence-initial capitalized unknown word: almost always a person/place/brand name
                // ("Amir", "Mei", "Pax", "Sumi", "Jaxon", "Deland", "Hardee", "Alianna") unless it is
                // a clear dropped-letter typo of a known English word ("Whre"->"Where", "Unfortunatly"->"Unfortunately",
                // "Accomodations"->"Accommodations") or a top-tier function word.
                if (
                  isSingleDroppedLetter &&
                  ((pLower.length >= 7 && isKnownTarget) ||
                    (pLower.length >= 4 && (tier === 1 || tier === 2)))
                ) {
                  return false;
                }
                const isTopTierCommonWord = tier === 1 && dist <= 0.85;
                if (!isTopTierCommonWord) {
                  return true;
                }
                return false;
              })()));
        const isUsToNonUsVariantDemote =
          iss.ruleId === 'SpellCheck' &&
          this.currentDialect !== 'American' &&
          Boolean(topRep) &&
          isAmericanToCommonwealthVariant(iss.problemText, topRep);
        const isDialectVariantDemote =
          (iss.ruleId === 'SpellCheck' &&
            this.currentDialect === 'American' &&
            Boolean(topRep) &&
            isBritishToAmericanVariant(iss.problemText, topRep)) ||
          isUsToNonUsVariantDemote;
        if (isUsToNonUsVariantDemote && this.currentDialect !== 'American') {
          iss.category = 'style';
          iss.severity = 'suggestion';
          iss.message = `American English spelling "${iss.problemText}" — ${this.currentDialect} English uses "${topRep}".`;
          iss.lesson = buildNonUsDialectLesson(
            iss.ruleId,
            this.currentDialect,
            iss.problemText,
            topRep,
          );
        } else if (isDialectVariantDemote) {
          iss.category = 'style';
          iss.severity = 'suggestion';
          iss.message = `British English spelling "${iss.problemText}" — American English uses "${topRep}".`;
          iss.lesson = {
            ruleId: iss.ruleId,
            title: 'American vs. British English Spelling',
            summary: `"${iss.problemText}" is standard British/Commonwealth English; American English uses "${topRep}".`,
            whyItMatters:
              'Consistent regional spelling keeps your writing cohesive. Fix Safe leaves valid dialect variants untouched so quoted or international text is never silently altered.',
            tip: 'Prefer British, Canadian, Australian, or Indian English? Change your English Dialect in Settings to make these spellings your default.',
            examples: [
              {
                wrong: 'British: defence, centre, honour, travelling',
                right: 'American: defense, center, honor, traveling',
              },
            ],
          };
        }
        // Rare-Target & Clinical/Scientific Morphology Do-No-Harm Gate (#123):
        // Demote SpellCheck edits out of Fix Safe (keeping hover suggestions) when the target
        // is an out-of-core-vocabulary word (>15k rank / absent from 30k LM) and not an unambiguous
        // mechanical slip (transposition, doubled-letter, or internal single dropped letter), OR
        // when a long clinical/chemical suffix token ("edetate") is rewritten with high edit distance.
        // Prevents dangerous domain corruptions (prednisolone->prednisone, isotonic->isotopic,
        // hypertonic->hypersonic, titrated->nitrated, axillae->maxillae, anaphylactoid->anaphylactic).
        const isRareOrClinicalTargetHold =
          iss.ruleId === 'SpellCheck' &&
          !isCuratedKnownTypo &&
          Boolean(topRep) &&
          !topRep.includes(' ') &&
          (() => {
            const rLower = topRep.toLowerCase();
            if (pLowerAll === rLower) return false;
            // Guard #140: Never auto-rewrite words into non-core 2-letter Scrabble/solfege tokens ("ti", "mi", "fi", "xi")
            if (rLower.length === 2 && !CORE_TWO_CHAR_ENGLISH_WORDS.has(rLower)) {
              return true;
            }
            const targetRank = getWordFrequencyRank(rLower);
            const targetTier = getWordFrequencyTier(rLower);
            const isOutOfCoreTarget = targetTier === 0 && (targetRank < 0 || targetRank > 15000);
            const hasClinicalSuffix =
              pLowerAll.length >= 6 && CLINICAL_SCIENTIFIC_SUFFIX_RE.test(pLowerAll);
            const hyphenLeftMatch =
              iss.span.start >= 3 && text[iss.span.start - 1] === '-'
                ? /([A-Za-z]{2,16})-$/.exec(
                    text.slice(Math.max(0, iss.span.start - 18), iss.span.start),
                  )
                : null;
            const hasProtectedHyphenPrefix =
              Boolean(hyphenLeftMatch) &&
              HYPHEN_PREFIX_SAFELIST.has(hyphenLeftMatch![1].toLowerCase());
            if (hasProtectedHyphenPrefix && (pLowerAll[0] !== rLower[0] || isOutOfCoreTarget)) {
              return true;
            }

            const isDoubleLetterSlip = (() => {
              if (Math.abs(pLowerAll.length - rLower.length) !== 1) return false;
              const longer = rLower.length > pLowerAll.length ? rLower : pLowerAll;
              const shorter = rLower.length > pLowerAll.length ? pLowerAll : rLower;
              for (let idx = 0; idx < longer.length - 1; idx++) {
                if (
                  longer[idx] === longer[idx + 1] &&
                  longer.slice(0, idx) + longer.slice(idx + 1) === shorter
                ) {
                  return true;
                }
              }
              return false;
            })();

            // Single strictly internal dropped letter (index > 0, so "axillae"->"maxillae" is held,
            // while "flickerd"->"flickered" still auto-fixes)
            const isInternalSingleDroppedLetter =
              rLower.length === pLowerAll.length + 1 &&
              pLowerAll[0] === rLower[0] &&
              (() => {
                let pi = 0;
                let ri = 0;
                let skipped = 0;
                while (pi < pLowerAll.length && ri < rLower.length) {
                  if (pLowerAll[pi] === rLower[ri]) {
                    pi++;
                    ri++;
                  } else {
                    skipped++;
                    ri++;
                    if (skipped > 1) return false;
                  }
                }
                return pi === pLowerAll.length;
              })();

            // Single strictly-interior adjacent-key QWERTY substitution (same length, matching first &
            // last letter, non-ALL-CAPS, never rewriting British -our words to non--or targets like
            // "parlour"->"parkour" or clinical -otic <-> -itic like "nephrotic"->"nephritic", 1 interior
            // char diff, keyboardWeightedDistance <= 0.65): fixes real typos like "wwpt"->"wept",
            // "ulcsr"->"ulcer", "prednisollne"->"prednisolone" while holding non-adjacent clinical swaps
            // ("isotonic"->"isotopic", "hypertonic"->"hypersonic", "titrated"->"nitrated",
            // "arteritis"->"arthritis"), first-letter swaps ("gipsy"->"tipsy"), final-letter swaps,
            // ALL-CAPS tokens, and British -our -> non--or collisions (#124, #134, #141).
            const isAllCapsToken =
              iss.problemText.length >= 2 &&
              iss.problemText === iss.problemText.toUpperCase() &&
              /[A-Z]/.test(iss.problemText);
            const isBritishOurToNonOr =
              pLowerAll.length >= 5 &&
              /our(?:s|ed|ing)?$/.test(pLowerAll) &&
              !/or(?:s|ed|ing)?$/.test(rLower);
            const isOticIticSwap =
              (pLowerAll.endsWith('otic') && rLower.endsWith('itic')) ||
              (pLowerAll.endsWith('itic') && rLower.endsWith('otic'));
            const isInternalAdjacentKeySub =
              !isAllCapsToken &&
              !isBritishOurToNonOr &&
              !isOticIticSwap &&
              pLowerAll.length >= 3 &&
              pLowerAll.length === rLower.length &&
              pLowerAll[0] === rLower[0] &&
              pLowerAll[pLowerAll.length - 1] === rLower[rLower.length - 1] &&
              (() => {
                let diffs = 0;
                for (let idx = 1; idx < pLowerAll.length - 1; idx++) {
                  if (pLowerAll[idx] !== rLower[idx]) {
                    diffs++;
                    if (diffs > 1) return false;
                  }
                }
                return diffs === 1 && keyboardWeightedDistance(pLowerAll, rLower) <= 0.65;
              })();

            const isEerAgentNounCollapse =
              /(?:eer|eers|eered|eering)$/.test(pLowerAll) &&
              /(?:[^e]er|[^e]ers|[^e]ered|[^e]ering)$/.test(rLower);
            const isInternalSingleAdjacentInsertedLetter =
              !isAllCapsToken &&
              !isEerAgentNounCollapse &&
              (targetTier > 0 || targetRank >= 0) &&
              pLowerAll.length >= 4 &&
              pLowerAll.length === rLower.length + 1 &&
              pLowerAll[0] === rLower[0] &&
              keyboardWeightedDistance(pLowerAll, rLower) <= 0.65 &&
              (() => {
                let pi = 0;
                let ri = 0;
                let removedIdx = -1;
                while (pi < pLowerAll.length && ri < rLower.length) {
                  if (pLowerAll[pi] === rLower[ri]) {
                    pi++;
                    ri++;
                  } else {
                    if (removedIdx !== -1) return false;
                    removedIdx = pi;
                    pi++;
                  }
                }
                if (removedIdx === -1) removedIdx = pLowerAll.length - 1;
                if (
                  removedIdx === pLowerAll.length - 1 &&
                  (pLowerAll[removedIdx] === 's' || pLowerAll[removedIdx] === 'd')
                ) {
                  return false;
                }
                return ri === rLower.length;
              })();

            const isPureTransposition =
              pLowerAll.length === rLower.length &&
              pLowerAll.split('').sort().join('') === rLower.split('').sort().join('');

            if (
              isPureTransposition ||
              (!isOutOfCoreTarget && isDoubleLetterSlip) ||
              isInternalSingleDroppedLetter ||
              isInternalSingleAdjacentInsertedLetter ||
              isInternalAdjacentKeySub
            ) {
              return false;
            }

            if (
              hasClinicalSuffix &&
              (keyboardWeightedDistance(pLowerAll, rLower) >= 0.95 ||
                pLowerAll.length !== rLower.length)
            ) {
              return true;
            }
            if (!isOutOfCoreTarget) return false;

            return true;
          })();
        if (isRareOrClinicalTargetHold && !isDialectVariantDemote) {
          iss.severity = 'suggestion';
        }
        let allowBulk =
          !isOptionalHyphen &&
          !isProperNounHold &&
          !isDialectVariantDemote &&
          !isRareOrClinicalTargetHold &&
          iss.suggestions.length > 0 &&
          sol.safeForBulk;
        // Guard #141: Productive prefix + verified 5+ char base word ("un"+"sedated", "un"+"zoomed",
        // "unchunked", "rehydrated", "prewarmed", "nonionic") must never be auto-rewritten into a
        // shorter/same-length unrelated word ("unsedated"->"unseated", "unzoomed"->"unhooked"), while
        // preserving genuine dropped-consonant fixes that lengthen the word ("recomend"->"recommend").
        if (allowBulk && iss.ruleId === 'SpellCheck' && topRep.length <= iss.problemText.length) {
          const prefMatch = PRODUCTIVE_PREFIX_STEM_RE.exec(pLowerAll);
          if (prefMatch && (await this.inspectWordLocked(prefMatch[1])).valid) {
            allowBulk = false;
          }
        }
        iss.safeForSpellingFix = allowBulk;
        iss.safeForBulkFix = allowBulk;
        if (!allowBulk && iss.severity === 'error') {
          iss.severity = 'suggestion';
        }

        if (iss.ruleId === 'SpellCheck' || iss.lintKind === 'Spelling') {
          misspelledSpans.push({
            span: iss.span,
            text: iss.problemText,
            topSpellSuggestion: topRep || undefined,
          });
        }
      }
    }

    issues.push(...wave0Anchors, ...wave0ArticleIssues);

    // Only inspect tokens Harper already flagged as misspelled (O(misspelled) instead of O(words))
    const mergedIssues = await detectMergedWords(
      misspelledSpans,
      (word) => this.inspectWordLocked(word),
      disabledRules,
    );
    for (const mi of mergedIssues) {
      if (dictionaryLower.has(mi.problemText.trim().toLowerCase())) continue;
      issues.push(mi);
    }

    const contextIssues = runContextGrammarRules(text, maskedText, disabledRules);
    for (const ci of contextIssues) {
      if (useMasking && overlapsMaskedRange(ci.span, maskedRanges)) continue;
      if (ci.category === 'spelling' && dictionaryLower.has(ci.problemText.trim().toLowerCase())) {
        continue;
      }
      issues.push(ci);
    }

    if (options.codeSwitchingShield && options.siteRegister) {
      const registerIssues = runCodeSwitchingShield(
        text,
        maskedText,
        options.siteRegister,
        disabledRules,
      );
      for (const ri of registerIssues) {
        if (useMasking && overlapsMaskedRange(ri.span, maskedRanges)) continue;
        issues.push(ri);
      }
    }

    if (options.antiAiSlop) {
      const slopIssues = runAiSlopRules(text, maskedText, disabledRules);
      for (const si of slopIssues) {
        if (useMasking && overlapsMaskedRange(si.span, maskedRanges)) continue;
        issues.push(si);
      }
    }

    if (options.styleCartridges && options.styleCartridges.length > 0) {
      const cartridgeIssues = runStyleCartridges(
        text,
        maskedText,
        options.styleCartridges,
        disabledRules,
      );
      for (const ci of cartridgeIssues) {
        if (useMasking && overlapsMaskedRange(ci.span, maskedRanges)) continue;
        issues.push(ci);
      }
    }

    // Resolve SplitWords vs. SpellCheck collisions on the exact same span using Gboard LM scoring
    // (stops "adress"->"a dress", "mesage"->"me sage", "bettr"->"bet tr" while keeping "alot"->"a lot")
    const spellBySpan = new Map<string, GrammarIssue>();
    for (const iss of issues) {
      if (iss.ruleId === 'SpellCheck' && iss.suggestions[0]?.replacementText) {
        spellBySpan.set(`${iss.span.start}:${iss.span.end}`, iss);
      }
    }
    const filteredIssues = issues.filter((iss) => {
      // Drop Harper context-dependent grammar lints (ModalBeAdjective, PronounVerbAgreement,
      // AnA, InflectedVerbAfterTo) immediately flanking a Wave 0 structural anchor (e.g. "may nee dto"
      // -> "may need to", "would l;ike" -> "would like", "witht he plan" -> "with the plan"),
      // because Harper parsed the raw unhealed fragment rather than the healed word.
      if (
        (iss.ruleId === 'ModalBeAdjective' ||
          iss.ruleId === 'PronounVerbAgreement' ||
          (iss.ruleId === 'AnA' && !wave0ArticleIssues.includes(iss)) ||
          iss.ruleId === 'InflectedVerbAfterTo') &&
        wave0Anchors.some(
          (a) =>
            (a.span.start >= iss.span.end && a.span.start - iss.span.end <= 2) ||
            (iss.span.start >= a.span.end && iss.span.start - a.span.end <= 2),
        )
      ) {
        return false;
      }
      if (iss.ruleId !== 'SplitWords') return true;
      const key = `${iss.span.start}:${iss.span.end}`;
      const spellMatch = spellBySpan.get(key);
      const splitRep = iss.suggestions[0]?.replacementText;
      const spellRep = spellMatch?.suggestions[0]?.replacementText;
      if (!spellMatch || !splitRep || !spellRep) return true;
      const ctx = extractContextWindow(text, iss.span.start, iss.span.end);
      return !shouldPreferSpellCheckOverSplit(iss.problemText, spellRep, splitRep, ctx);
    });

    // Final Do-No-Harm pass (#111, #113):
    // 1. Suppress any automatic issue overlapping a protected embedded foreign/Latin phrase
    // 2. Per-sentence foreign-language hold across ALL automatic rules (SpellCheck, SpaceShiftBoundary,
    //    AccidentalWordSplit, MergedWordSplit, The) so full foreign sentences are never mangled
    const sentenceSpans: Array<{ start: number; end: number; text: string }> = [];
    const sentRe = /[^.!?\n]+[.!?\n]*/g;
    let sm: RegExpExecArray | null;
    while ((sm = sentRe.exec(safeMaskedText)) !== null) {
      if (sm[0].trim()) {
        sentenceSpans.push({ start: sm.index, end: sm.index + sm[0].length, text: sm[0] });
      }
    }

    const foreignSentenceRanges: TextSpan[] = [];
    for (const s of sentenceSpans) {
      const sWords = s.text.match(/[\p{L}'-]+/gu) ?? [];
      const sSpellCount = docSpellingSpans.filter(
        (sp) => sp.start >= s.start && sp.end <= s.end,
      ).length;
      const isDetectedForeign = detectTextLanguage(s.text) !== 'en';
      const isHighDiacriticForeign =
        sWords.length >= 3 &&
        NON_ENGLISH_DIACRITIC_RE.test(s.text) &&
        sSpellCount / sWords.length >= 0.35;
      if (isDetectedForeign || isHighDiacriticForeign) {
        foreignSentenceRanges.push({ start: s.start, end: s.end });
      }
    }

    const finalIssues = filteredIssues.filter((iss) => {
      if (overlapsMaskedRange(iss.span, protectedPhraseRanges)) {
        return false;
      }
      if (
        foreignSentenceRanges.length > 0 &&
        overlapsMaskedRange(iss.span, foreignSentenceRanges)
      ) {
        iss.safeForSpellingFix = false;
        iss.safeForBulkFix = false;
        if (iss.severity === 'error') {
          iss.severity = 'suggestion';
        }
      }
      return true;
    });

    const resolved = resolveOverlappingIssues(finalIssues);
    // Guardrail 2: Evaluate English Profile tolerance layers AFTER Harper WASM, Wave-0 TS healers,
    // Waves 1-3 spelling solver, detectMergedWords, and runContextGrammarRules.
    return applyEnglishProfileToIssues(resolved, text, activeProfile);
  }

  async lint(text: string, options: LintRequestOptions = {}): Promise<GrammarIssue[]> {
    if (!text.trim()) return [];
    await this.setup();

    return this.enqueue(async () => {
      const useMasking = options.syntaxMasking ?? true;
      const useParagraphCache =
        (options.useParagraphCache ?? true) && this.maxParagraphCacheEntries > 0;
      const disabledRules = new Set(options.disabledRules ?? []);
      const mergedProfile =
        options.mergedProfile ?? mergeEnglishProfileLayers(options.profileLayers);
      const effectiveOptions: LintRequestOptions =
        mergedProfile.layerIds.length > 0 ? { ...options, mergedProfile } : options;
      const combinedDictionary = [
        ...(options.personalDictionary ?? []),
        ...getEnabledLexiconWords(options.enabledLexiconPacks),
        ...getCartridgeDictionaryWords(options.styleCartridges),
      ];
      const dictionaryLower = new Set(
        combinedDictionary.map((w) => w.trim().toLowerCase()).filter(Boolean),
      );

      if (options.personalDictionary || options.enabledLexiconPacks || options.styleCartridges) {
        await this.syncDictionaryLocked(combinedDictionary);
      }

      const { maskedText, maskedRanges } = useMasking
        ? maskTechnicalSyntax(text)
        : { maskedText: text, maskedRanges: [] };

      if (!useParagraphCache) {
        return this.lintSegmentLocked(
          text,
          maskedText,
          maskedRanges,
          useMasking,
          disabledRules,
          dictionaryLower,
          effectiveOptions,
        );
      }

      const slices = splitIntoSafeParagraphs(text, maskedText, maskedRanges);
      const optionsFingerprint = buildOptionsFingerprint(
        this.dialectVersion,
        this.dictionaryVersion,
        effectiveOptions,
        useMasking,
        disabledRules,
        dictionaryLower,
        mergedProfile,
      );

      const results: GrammarIssue[] = [];
      for (const slice of slices) {
        const cacheKey = `${optionsFingerprint}\0${slice.text}\0${slice.maskedText}`;
        const cached = this.paragraphCache.get(cacheKey);
        if (cached !== undefined) {
          this.cacheHits++;
          // Refresh LRU recency
          this.paragraphCache.delete(cacheKey);
          this.paragraphCache.set(cacheKey, cached);
          for (const relIssue of cached) {
            results.push(rebaseIssue(relIssue, slice.start));
          }
          continue;
        }

        this.cacheMisses++;
        const sliceIssues = await this.lintSegmentLocked(
          slice.text,
          slice.maskedText,
          slice.maskedRanges,
          useMasking,
          disabledRules,
          dictionaryLower,
          effectiveOptions,
        );

        if (this.paragraphCache.size >= this.maxParagraphCacheEntries) {
          const oldestKey = this.paragraphCache.keys().next().value;
          if (oldestKey !== undefined) {
            this.paragraphCache.delete(oldestKey);
          }
        }
        this.paragraphCache.set(cacheKey, sliceIssues);

        for (const relIssue of sliceIssues) {
          results.push(rebaseIssue(relIssue, slice.start));
        }
      }

      return results;
    });
  }

  async dispose(): Promise<void> {
    return this.enqueue(async () => {
      await this.linter.dispose();
    });
  }

  private safeFree(obj: { free?: () => void } | Lint): void {
    try {
      if (typeof obj.free === 'function') {
        obj.free();
      }
    } catch {
      // ignore already freed WASM objects
    }
  }
}

export const DEFAULT_MAX_POOLED_DIALECTS = 3;

export interface AimLinterDialectPoolOptions {
  binary?: BinaryModule;
  wasmUrl?: string;
  wasmUrlResolver?: () => string;
  /** Maximum dialect instances retained simultaneously in LRU order (default 3, clamped 1..5). */
  maxDialects?: number;
  maxParagraphCacheEntries?: number;
  /** Optional factory override for deterministic unit testing of lifecycle and LRU eviction. */
  linterFactory?: (dialect: EnglishDialect) => AimLinter;
}

export interface AimLinterDialectPoolStats {
  activeDialects: EnglishDialect[];
  maxDialects: number;
  hits: number;
  misses: number;
  evictions: number;
}

/**
 * Bounded LRU pool of `AimLinter` instances keyed by `EnglishDialect` (`#132` Phase I.4b).
 *
 * Switching tabs or documents between `en-US` and `en-GB` (or `en-CA`/`en-AU`/`en-IN`)
 * reuses each dialect's warm `AimLinter` in O(1) without calling `setDialect()` or clearing
 * `wordCache` / `paragraphCache`, while sharing a single compiled Harper `BinaryModule` and
 * bounding live WASM instances via deterministic `.dispose()` LRU eviction.
 */
export class AimLinterDialectPool {
  private readonly maxDialects: number;
  private readonly entries = new Map<EnglishDialect, AimLinter>();
  private readonly inflight = new Map<EnglishDialect, Promise<AimLinter>>();
  private sharedBinary?: BinaryModule;
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  constructor(private readonly options: AimLinterDialectPoolOptions = {}) {
    const requested = options.maxDialects ?? DEFAULT_MAX_POOLED_DIALECTS;
    const finite = Number.isFinite(requested) ? Math.floor(requested) : DEFAULT_MAX_POOLED_DIALECTS;
    this.maxDialects = Math.min(5, Math.max(1, finite));
  }

  private resolveBinary(): BinaryModule | undefined {
    if (this.sharedBinary) return this.sharedBinary;
    if (this.options.binary) {
      this.sharedBinary = this.options.binary;
      return this.sharedBinary;
    }
    const url = this.options.wasmUrl ?? this.options.wasmUrlResolver?.();
    if (url) {
      this.sharedBinary = createBinaryModuleFromUrl(url, 'full');
      return this.sharedBinary;
    }
    return undefined;
  }

  async getLinter(dialect: EnglishDialect = 'American'): Promise<AimLinter> {
    const cached = this.entries.get(dialect);
    if (cached) {
      // Refresh LRU ordering (Map iteration order is oldest -> newest)
      this.entries.delete(dialect);
      this.entries.set(dialect, cached);
      this.hits++;
      return cached;
    }

    const pending = this.inflight.get(dialect);
    if (pending) {
      return pending;
    }

    this.misses++;
    const initPromise = (async () => {
      const instance = this.options.linterFactory
        ? this.options.linterFactory(dialect)
        : new AimLinter({
            binary: this.resolveBinary(),
            dialect,
            maxParagraphCacheEntries: this.options.maxParagraphCacheEntries,
          });
      await instance.setup();

      if (!this.entries.has(dialect)) {
        while (this.entries.size >= this.maxDialects) {
          const oldestKey = this.entries.keys().next().value as EnglishDialect | undefined;
          if (oldestKey === undefined) break;
          const victim = this.entries.get(oldestKey);
          this.entries.delete(oldestKey);
          this.evictions++;
          if (victim) {
            try {
              await victim.dispose();
            } catch {
              // ignore disposal errors on evicted instance
            }
          }
        }
      }

      this.entries.set(dialect, instance);
      return instance;
    })();

    this.inflight.set(dialect, initPromise);
    try {
      return await initPromise;
    } finally {
      this.inflight.delete(dialect);
    }
  }

  peekLoadedLinter(preferredDialect?: EnglishDialect): AimLinter | undefined {
    if (preferredDialect && this.entries.has(preferredDialect)) {
      return this.entries.get(preferredDialect);
    }
    let last: AimLinter | undefined;
    for (const inst of this.entries.values()) {
      last = inst;
    }
    return last;
  }

  async evictDialect(dialect: EnglishDialect): Promise<void> {
    this.inflight.delete(dialect);
    const existing = this.entries.get(dialect);
    if (!existing) return;
    this.entries.delete(dialect);
    try {
      await existing.dispose();
    } catch {
      // ignore
    }
  }

  getStats(): AimLinterDialectPoolStats {
    return {
      activeDialects: Array.from(this.entries.keys()),
      maxDialects: this.maxDialects,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
    };
  }

  async dispose(): Promise<void> {
    const instances = Array.from(this.entries.values());
    this.entries.clear();
    this.inflight.clear();
    await Promise.allSettled(instances.map((inst) => inst.dispose()));
  }
}
