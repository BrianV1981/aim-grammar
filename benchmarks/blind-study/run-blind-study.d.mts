export interface BlindCaptureItem {
  id: string;
  category: string;
  original: string;
  outputs: Record<string, string>;
}

export interface BlindSheetRow {
  id: string;
  category: string;
  original: string;
  candidates: Record<string, string>;
  ratings: {
    grammarAccuracyWinner: string | null;
    preservedVoiceWinner: string | null;
    sendAsIsLabels: string[];
  };
}

export interface WilsonCI {
  rate: number;
  low: number;
  high: number;
}

export interface BlindScorecard {
  evaluatedDrafts: number;
  vendors: Array<{
    vendor: string;
    draftsEvaluated: number;
    grammarAccuracy: WilsonCI & { wins: number };
    preservedVoice: WilsonCI & { wins: number };
    sendAsIs: WilsonCI & { count: number };
  }>;
}

export declare const STUDY_AXES: readonly string[];
export declare function wilsonInterval95(successes: number, total: number): WilsonCI;
export declare function createBlindPack(
  captures: BlindCaptureItem[],
  seed?: number,
): {
  seed: number;
  blindSheet: BlindSheetRow[];
  blindingKey: Record<string, Record<string, string>>;
};
export declare function scoreBlindRatings(
  ratingsSheet: BlindSheetRow[],
  blindingKey: Record<string, Record<string, string>>,
): BlindScorecard;
export declare function renderScorecardMarkdown(scorecard: BlindScorecard): string;
