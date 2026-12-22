// js/stats.js - Statistical engine (historical only)

function round2(num) {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function calculateBasicStats(crashes) {
  if (!Array.isArray(crashes) || crashes.length === 0) {
    return { count: 0, average: 0, median: 0, min: 0, max: 0, stdDev: 0 };
  }

  const multipliers = crashes.map(c => c.multiplier);
  const sorted = [...multipliers].sort((a, b) => a - b);
  const count = multipliers.length;
  const sum = multipliers.reduce((a, b) => a + b, 0);
  const average = sum / count;

  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  const min = sorted[0];
  const max = sorted[count - 1];

  let stdDev = 0;
  if (count >= 2) {
    const variance = multipliers.reduce((acc, val) => acc + Math.pow(val - average, 2), 0) / count;
    stdDev = Math.sqrt(variance);
  }

  return {
    count,
    average: round2(average),
    median: round2(median),
    min: round2(min),
    max: round2(max),
    stdDev: round2(stdDev)
  };
}

export function calculateRangePercentages(crashes) {
  if (!Array.isArray(crashes) || crashes.length === 0) {
    return {
      below1_50: 0, below2: 0, between2and10: 0, above10: 0,
      counts: { below1_50: 0, below2: 0, between2and10: 0, above10: 0 }
    };
  }

  const total = crashes.length;
  let below1_50 = 0, below2 = 0, between2and10 = 0, above10 = 0;

  crashes.forEach(c => {
    const m = c.multiplier;
    if (m < 1.50) below1_50++;
    if (m < 2.00) below2++;
    if (m >= 2.00 && m <= 10.00) between2and10++;
    if (m > 10.00) above10++;
  });

  return {
    below1_50: round2((below1_50 / total) * 100),
    below2: round2((below2 / total) * 100),
    between2and10: round2((between2and10 / total) * 100),
    above10: round2((above10 / total) * 100),
    counts: { below1_50, below2, between2and10, above10 }
  };
}

export function analyzeWindows(allCrashes) {
  const windows = [50, 100, 500, 1000];
  const result = {};
  windows.forEach(n => {
    const slice = allCrashes.slice(0, n);
    result[`last${n}`] = {
      basic: calculateBasicStats(slice),
      ranges: calculateRangePercentages(slice),
      actualCount: slice.length
    };
  });
  return result;
}

export function getFrequencyDistribution(crashes) {
  if (!Array.isArray(crashes) || crashes.length === 0) return [];

  const buckets = [
    { label: '1.00–1.20', min: 1.00, max: 1.20 },
    { label: '1.20–1.50', min: 1.20, max: 1.50 },
    { label: '1.50–2.00', min: 1.50, max: 2.00 },
    { label: '2.00–3.00', min: 2.00, max: 3.00 },
    { label: '3.00–5.00', min: 3.00, max: 5.00 },
    { label: '5.00–10.0', min: 5.00, max: 10.0 },
    { label: '10.0–20.0', min: 10.0, max: 20.0 },
    { label: '20.0–50.0', min: 20.0, max: 50.0 },
    { label: '50.0+', min: 50.0, max: Infinity }
  ];

  const total = crashes.length;
  return buckets.map(b => {
    const count = crashes.filter(c => c.multiplier >= b.min && c.multiplier < b.max).length;
    return {
      label: b.label,
      count,
      percentage: round2((count / total) * 100)
    };
  });
}

export function analyzeStreaks(crashes) {
  if (!Array.isArray(crashes) || crashes.length === 0) {
    return {
      currentStreak: null,
      longestLowStreak: 0,
      longestHighStreak: 0,
      averageLowStreak: 0,
      averageHighStreak: 0
    };
  }

  const chronological = [...crashes].reverse();
  let currentLow = 0, currentHigh = 0;
  let longestLow = 0, longestHigh = 0;
  const lowStreaks = [], highStreaks = [];

  chronological.forEach(c => {
    if (c.multiplier < 2.00) {
      currentLow++;
      if (currentHigh > 0) {
        highStreaks.push(currentHigh);
        longestHigh = Math.max(longestHigh, currentHigh);
        currentHigh = 0;
      }
    } else {
      currentHigh++;
      if (currentLow > 0) {
        lowStreaks.push(currentLow);
        longestLow = Math.max(longestLow, currentLow);
        currentLow = 0;
      }
    }
  });
  if (currentLow > 0) {
    lowStreaks.push(currentLow);
    longestLow = Math.max(longestLow, currentLow);
  }
  if (currentHigh > 0) {
    highStreaks.push(currentHigh);
    longestHigh = Math.max(longestHigh, currentHigh);
  }

  const newest = crashes[0];
  let currentStreak = null;
  if (newest) {
    const isLow = newest.multiplier < 2.00;
    let length = 0;
    for (const c of crashes) {
      if ((c.multiplier < 2.00) === isLow) length++;
      else break;
    }
    currentStreak = { type: isLow ? 'low (< 2x)' : 'high (≥ 2x)', length };
  }

  return {
    currentStreak,
    longestLowStreak: longestLow,
    longestHighStreak: longestHigh,
    averageLowStreak: lowStreaks.length ? round2(lowStreaks.reduce((a, b) => a + b, 0) / lowStreaks.length) : 0,
    averageHighStreak: highStreaks.length ? round2(highStreaks.reduce((a, b) => a + b, 0) / highStreaks.length) : 0
  };
}

export function runFullAnalysis(allCrashes) {
  return {
    overall: {
      basic: calculateBasicStats(allCrashes),
      ranges: calculateRangePercentages(allCrashes),
      distribution: getFrequencyDistribution(allCrashes),
      streaks: analyzeStreaks(allCrashes)
    },
    windows: analyzeWindows(allCrashes),
    totalRecords: allCrashes.length,
    lastUpdated: allCrashes.length ? new Date(allCrashes[0].timestamp).toLocaleString() : null
  };
}
