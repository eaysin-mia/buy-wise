import type { ListingFlag, PriceStatus } from '@buywise/dtos';
import type {
  PriceDailyDto,
  PriceObservationDto,
  PriceWindowStatsDto,
} from '@buywise/dtos/prices';

export interface AnomalyCheckInput {
  priceMinor?: number;
  baselineMinor?: number;
  latestObservation?: PriceObservationDto | null;
}

export interface AnomalyCheckResult {
  isOutlier: boolean;
  outlierReason?: string;
  shouldUpdateListingCurrent: boolean;
  addFlag?: {
    code: ListingFlag;
    severity: 'INFO' | 'WARNING';
    detail: string;
  };
  clearFlagCodes: ListingFlag[];
}

export function evaluatePriceAnomaly(
  input: AnomalyCheckInput,
): AnomalyCheckResult {
  const { priceMinor, baselineMinor, latestObservation } = input;

  if (priceMinor === undefined) {
    return {
      isOutlier: false,
      shouldUpdateListingCurrent: true,
      clearFlagCodes: [],
    };
  }

  // Parse anomaly: <= 0, < 20% of baseline, or > 500% of baseline
  const isParseAnomaly =
    priceMinor <= 0 ||
    (baselineMinor !== undefined &&
      baselineMinor > 0 &&
      (priceMinor < baselineMinor * 0.2 || priceMinor > baselineMinor * 5));

  if (isParseAnomaly) {
    // 2-check confirmation: if previous observation was also PRICE_PARSE_ANOMALY within +-2% and > 0, accept it
    const prevPrice = latestObservation?.priceMinor;
    if (
      priceMinor > 0 &&
      latestObservation?.isOutlier &&
      latestObservation.outlierReason === 'PRICE_PARSE_ANOMALY' &&
      prevPrice !== undefined &&
      prevPrice > 0 &&
      Math.abs(priceMinor - prevPrice) / prevPrice <= 0.02
    ) {
      return {
        isOutlier: false,
        shouldUpdateListingCurrent: true,
        clearFlagCodes: ['PRICE_PARSE_ANOMALY'],
      };
    }

    return {
      isOutlier: true,
      outlierReason: 'PRICE_PARSE_ANOMALY',
      shouldUpdateListingCurrent: false,
      addFlag: {
        code: 'PRICE_PARSE_ANOMALY',
        severity: 'WARNING',
        detail: `Observed price ${priceMinor} deviates from baseline ${baselineMinor ?? 'N/A'}`,
      },
      clearFlagCodes: [],
    };
  }

  if (baselineMinor !== undefined && baselineMinor > 0) {
    if (priceMinor < baselineMinor * 0.65) {
      return {
        isOutlier: false,
        shouldUpdateListingCurrent: true,
        addFlag: {
          code: 'UNUSUALLY_LOW_PRICE',
          severity: 'WARNING',
          detail: `Price ${priceMinor} is <65% of baseline ${baselineMinor}`,
        },
        clearFlagCodes: ['PRICE_PARSE_ANOMALY', 'UNUSUALLY_HIGH_PRICE'],
      };
    }
    if (priceMinor > baselineMinor * 1.5) {
      return {
        isOutlier: false,
        shouldUpdateListingCurrent: true,
        addFlag: {
          code: 'UNUSUALLY_HIGH_PRICE',
          severity: 'WARNING',
          detail: `Price ${priceMinor} is >150% of baseline ${baselineMinor}`,
        },
        clearFlagCodes: ['PRICE_PARSE_ANOMALY', 'UNUSUALLY_LOW_PRICE'],
      };
    }
  }

  return {
    isOutlier: false,
    shouldUpdateListingCurrent: true,
    clearFlagCodes: [
      'PRICE_PARSE_ANOMALY',
      'UNUSUALLY_LOW_PRICE',
      'UNUSUALLY_HIGH_PRICE',
    ],
  };
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? 0;
  }
  const low = sorted[mid - 1] ?? 0;
  const high = sorted[mid] ?? 0;
  return Math.round((low + high) / 2);
}

export function computeWindowStats(
  points: PriceDailyDto[],
): PriceWindowStatsDto | undefined {
  if (points.length === 0) return undefined;
  const mins = points.map((p) => p.minPriceMinor);
  const maxes = points.map((p) => p.maxPriceMinor);
  const medians = points.map((p) => p.medianPriceMinor);
  const avgs = points.map((p) => p.avgPriceMinor);

  return {
    minMinor: Math.min(...mins),
    maxMinor: Math.max(...maxes),
    avgMinor: Math.round(avgs.reduce((acc, v) => acc + v, 0) / avgs.length),
    medianMinor: computeMedian(medians),
    daysWithData: points.length,
  };
}

export function classifyPriceStatus(input: {
  historyDays: number;
  offerCount: number;
  currentLowestMinor?: number;
  allTimeLowestMinor?: number;
  d90?: PriceWindowStatsDto;
  d30?: PriceWindowStatsDto;
}): PriceStatus {
  if (
    input.historyDays < 14 ||
    input.offerCount < 2 ||
    input.currentLowestMinor === undefined
  ) {
    return 'INSUFFICIENT_DATA';
  }

  const win = input.d90 && input.d90.daysWithData >= 14 ? input.d90 : input.d30;
  if (!win) {
    return 'INSUFFICIENT_DATA';
  }

  const current = input.currentLowestMinor;
  if (
    input.allTimeLowestMinor !== undefined &&
    current <= Math.round(input.allTimeLowestMinor * 1.01)
  ) {
    return 'AT_HISTORICAL_LOW';
  }

  if (
    current <= Math.round(win.minMinor * 1.05) ||
    current < Math.round(win.medianMinor * 0.9)
  ) {
    return 'NEAR_LOW';
  }

  if (current <= Math.round(win.medianMinor * 1.1)) {
    return 'TYPICAL';
  }

  return 'ABOVE_TYPICAL';
}
