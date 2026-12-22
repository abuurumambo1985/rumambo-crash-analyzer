// js/charts.js - Chart.js visualizations
let distributionChart = null;
let recentLineChart = null;
let rangePieChart = null;
let volatilityChart = null;

export function destroyCharts() {
  [distributionChart, recentLineChart, rangePieChart, volatilityChart].forEach(ch => {
    if (ch) {
      try { ch.destroy(); } catch (e) {}
    }
  });
  distributionChart = recentLineChart = rangePieChart = volatilityChart = null;
}

export function updateCharts(crashes, analysis) {
  if (!analysis) return;
  updateDistributionChart(analysis.overall.distribution);
  updateRecentLineChart(crashes.slice(0, 80));
  updateRangePieChart(analysis.overall.ranges);
}

export function updateForecastCharts(forecastData) {
  if (forecastData && forecastData.volatility) {
    updateVolatilityChart(forecastData.volatility);
  }
}

function updateDistributionChart(distribution) {
  const canvas = document.getElementById('distributionChart');
  if (!canvas || !distribution || !distribution.length) return;

  const labels = distribution.map(d => d.label);
  const data = distribution.map(d => d.count);

  if (distributionChart) {
    distributionChart.data.labels = labels;
    distributionChart.data.datasets[0].data = data;
    distributionChart.update('none');
    return;
  }

  distributionChart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Frequency',
        data,
        backgroundColor: 'rgba(16, 185, 129, 0.75)',
        borderColor: '#10b981',
        borderWidth: 1,
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        title: {
          display: true,
          text: 'Multiplier Frequency Distribution (Historical)',
          color: '#e2e8f0',
          font: { size: 13 }
        },
        tooltip: {
          callbacks: {
            afterLabel: (ctx) => {
              const pct = distribution[ctx.dataIndex]?.percentage || 0;
              return `${pct}% of recorded rounds`;
            }
          }
        }
      },
      scales: {
        x: {
          ticks: { color: '#94a3b8', maxRotation: 45, font: { size: 10 } },
          grid: { color: 'rgba(148, 163, 184, 0.08)' }
        },
        y: {
          beginAtZero: true,
          ticks: { color: '#94a3b8' },
          grid: { color: 'rgba(148, 163, 184, 0.08)' },
          title: { display: true, text: 'Count', color: '#94a3b8' }
        }
      }
    }
  });
}

function updateRecentLineChart(recentCrashes) {
  const canvas = document.getElementById('recentLineChart');
  if (!canvas) return;

  if (!recentCrashes || recentCrashes.length === 0) {
    if (recentLineChart) { recentLineChart.destroy(); recentLineChart = null; }
    return;
  }

  const chronological = [...recentCrashes].reverse();
  const labels = chronological.map((_, i) => i + 1);
  const data = chronological.map(c => c.multiplier);

  const ma = [];
  for (let i = 0; i < data.length; i++) {
    const start = Math.max(0, i - 9);
    const slice = data.slice(start, i + 1);
    ma.push(slice.reduce((a, b) => a + b, 0) / slice.length);
  }

  if (recentLineChart) {
    recentLineChart.data.labels = labels;
    recentLineChart.data.datasets[0].data = data;
    recentLineChart.data.datasets[1].data = ma;
    recentLineChart.update('none');
    return;
  }

  recentLineChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Multiplier',
          data,
          borderColor: '#34d399',
          backgroundColor: 'rgba(52, 211, 153, 0.08)',
          tension: 0.25,
          pointRadius: 2,
          pointHoverRadius: 5,
          fill: true
        },
        {
          label: '10-round MA',
          data: ma,
          borderColor: '#fbbf24',
          borderDash: [5, 5],
          pointRadius: 0,
          tension: 0.3,
          borderWidth: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: {
          display: true,
          text: 'Recent Multipliers + Moving Average (Historical Only)',
          color: '#e2e8f0',
          font: { size: 13 }
        },
        legend: { labels: { color: '#94a3b8', boxWidth: 12 } }
      },
      scales: {
        x: {
          title: { display: true, text: 'Round (oldest → newest)', color: '#94a3b8', font: { size: 11 } },
          ticks: { color: '#94a3b8', maxTicksLimit: 10 },
          grid: { color: 'rgba(148, 163, 184, 0.08)' }
        },
        y: {
          title: { display: true, text: 'Multiplier', color: '#94a3b8' },
          ticks: { color: '#94a3b8' },
          grid: { color: 'rgba(148, 163, 184, 0.08)' }
        }
      }
    }
  });
}

function updateRangePieChart(ranges) {
  const canvas = document.getElementById('rangePieChart');
  if (!canvas || !ranges || !ranges.counts) return;

  const data = [
    ranges.counts.below1_50,
    Math.max(0, ranges.counts.below2 - ranges.counts.below1_50),
    ranges.counts.between2and10,
    ranges.counts.above10
  ];
  const labels = ['< 1.50x', '1.50–2.00x', '2.00–10x', '> 10x'];

  if (rangePieChart) {
    rangePieChart.data.datasets[0].data = data;
    rangePieChart.update('none');
    return;
  }

  rangePieChart = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: [
          'rgba(239, 68, 68, 0.85)',
          'rgba(249, 115, 22, 0.85)',
          'rgba(16, 185, 129, 0.85)',
          'rgba(59, 130, 246, 0.85)'
        ],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: {
          display: true,
          text: 'Range Distribution (All Historical Data)',
          color: '#e2e8f0',
          font: { size: 13 }
        },
        legend: { position: 'bottom', labels: { color: '#94a3b8', boxWidth: 12, font: { size: 11 } } }
      }
    }
  });
}

function updateVolatilityChart(volData) {
  const canvas = document.getElementById('volatilityChart');
  if (!canvas || !volData || !volData.rolling || volData.rolling.length === 0) return;

  const labels = volData.rolling.map(r => r.index);
  const stdData = volData.rolling.map(r => r.stdDev);

  if (volatilityChart) {
    volatilityChart.data.labels = labels;
    volatilityChart.data.datasets[0].data = stdData;
    volatilityChart.update('none');
    return;
  }

  volatilityChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: `Rolling Std Dev (${volData.windowSize}-round)`,
        data: stdData,
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        tension: 0.3,
        pointRadius: 0,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: {
          display: true,
          text: 'Historical Rolling Volatility (Std. Deviation)',
          color: '#e2e8f0',
          font: { size: 13 }
        },
        legend: { labels: { color: '#94a3b8' } }
      },
      scales: {
        x: { ticks: { color: '#94a3b8', maxTicksLimit: 8 }, grid: { color: 'rgba(148,163,184,0.08)' } },
        y: {
          title: { display: true, text: 'Std Dev', color: '#94a3b8' },
          ticks: { color: '#94a3b8' },
          grid: { color: 'rgba(148,163,184,0.08)' }
        }
      }
    }
  });
}
