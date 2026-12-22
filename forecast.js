// js/forecast.js - Historical statistical overview + backtesting (NOT predictions)
import { calculateBasicStats, getFrequencyDistribution, calculateRangePercentages } from './stats.js';

function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

export function getSampleSizeIndicators(crashes) {
  const n = crashes ? crashes.length : 0;
  let quality = 'Very Low', color = '#ef4444';
  let recommendation = 'Collect at least 100–200 rounds before drawing distributional conclusions.';

  if (n >= 1000) {
    quality = 'High'; color = '#10b981';
    recommendation = 'Large sample. Distribution estimates are relatively stable, but still describe the past only.';
  } else if (n >= 500) {
    quality = 'Good'; color = '#34d399';
    recommendation = 'Reasonable sample size for coarse distribution analysis.';
  } else if (n >= 200) {
    quality = 'Moderate'; color = '#fbbf24';
    recommendation = 'Usable for rough frequency views. Prefer larger samples.';
  } else if (n >= 50) {
    quality = 'Low'; color = '#f97316';
    recommendation = 'Limited reliability. Treat all statistics as preliminary.';
  }

  return { n, quality, color, recommendation };
}

export function computeMeanConfidenceInterval(crashes, confidence = 0.95) {
  const n = crashes ? crashes.length : 0;
  if (n < 30) {
    return {
      available: false,
      reason: `Sample size (${n}) is below the recommended minimum of 30 for a reliable confidence interval.`,
      n
    };
  }

  const stats = calculateBasicStats(crashes);
  const mean = stats.average;
  const se = stats.stdDev / Math.sqrt(n);
  const z = confidence === 0.99 ? 2.576 : 1.96;
  const margin = z * se;

  return {
    available: true,
    mean: round2(mean),
    lower: round2(mean - margin),
    upper: round2(mean + margin),
    margin: round2(margin),
    confidence: confidence * 100,
    n,
    interpretation: `We are ${confidence * 100}% confident that the true long-run mean of the recorded distribution lies between ${round2(mean - margin)}x and ${round2(mean + margin)}x. This says nothing about the next individual round.`
  };
}

export function computeVolatility(crashes, windowSize = 50) {
  if (!crashes || crashes.length < 2) {
    return { overall: null, rolling: [], windowSize };
  }

  const basic = calculateBasicStats(crashes);
  const overall = {
    stdDev: basic.stdDev,
    mean: basic.average,
    cv: basic.average > 0 ? round2((basic.stdDev / basic.average) * 100) : 0
  };

  const chronological = [...crashes].reverse();
  const rolling = [];
  for (let i = windowSize - 1; i < chronological.length; i++) {
    const window = chronological.slice(i - windowSize + 1, i + 1);
    const stats = calculateBasicStats(window);
    rolling.push({
      index: i + 1,
      stdDev: stats.stdDev,
      mean: stats.average
    });
  }

  return { overall, rolling, windowSize };
}

export function runBacktest(crashes, minTrainSize = 50) {
  if (!crashes || crashes.length < minTrainSize + 10) {
    return {
      available: false,
      reason: `Need at least ${minTrainSize + 10} records to run a meaningful backtest.`
    };
  }

  const data = [...crashes].reverse().map(c => c.multiplier);
  const errorsMean = [], errorsMedian = [], errorsNaive = [];

  for (let t = minTrainSize; t < data.length; t++) {
    const train = data.slice(0, t);
    const actual = data[t];

    const meanPred = train.reduce((a, b) => a + b, 0) / train.length;
    errorsMean.push(Math.abs(actual - meanPred));

    const sorted = [...train].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const medianPred = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    errorsMedian.push(Math.abs(actual - medianPred));

    errorsNaive.push(Math.abs(actual - data[t - 1]));
  }

  const mae = arr => round2(arr.reduce((a, b) => a + b, 0) / arr.length);

  const result = {
    available: true,
    testPoints: errorsMean.length,
    maeMean: mae(errorsMean),
    maeMedian: mae(errorsMedian),
    maeNaive: mae(errorsNaive),
    interpretation: [
      'Even the best constant predictor (historical mean or median) has a large Mean Absolute Error.',
      'This confirms that individual round multipliers are highly variable and not reliably predictable from past averages.',
      'Independent random rounds cannot be reliably predicted from previous multipliers.'
    ]
  };

  result.bestBaseline = result.maeMean <= result.maeMedian ? 'Historical Mean' : 'Historical Median';
  result.bestMAE = Math.min(result.maeMean, result.maeMedian);
  return result;
}

export function generateForecastDashboard(crashes) {
  const sample = getSampleSizeIndicators(crashes);
  const ranges = calculateRangePercentages(crashes);
  const distribution = getFrequencyDistribution(crashes);
  const stats = calculateBasicStats(crashes);
  const volatility = computeVolatility(crashes, 50);
  const ci = computeMeanConfidenceInterval(crashes, 0.95);
  const backtest = runBacktest(crashes, 50);

  return {
    sample,
    frequency: { ranges, distribution, stats, disclaimer: 'These percentages describe how often each range occurred in the recorded history. They are not probabilities for the next independent round.' },
    volatility,
    confidenceInterval: ci,
    backtest,
    generatedAt: new Date().toISOString(),
    globalDisclaimer: 'All information below is derived exclusively from your manually entered historical data. Independent random rounds cannot be reliably predicted from previous multipliers. Past patterns do not constitute forecasts of future outcomes.'
  };
}
