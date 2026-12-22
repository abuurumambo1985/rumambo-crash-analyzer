// js/app.js - Main application logic
import { initDB, addCrash, getAllCrashes, deleteCrash, clearAllData, exportToCSV, importFromCSV } from './db.js';
import { runFullAnalysis } from './stats.js';
import { updateCharts, destroyCharts, updateForecastCharts } from './charts.js';
import { generateForecastDashboard } from './forecast.js';

let currentCrashes = [];
let currentAnalysis = null;

// ---------- UI Helpers ----------
function $(id) { return document.getElementById(id); }

function showToast(message, type = 'success') {
  const toast = $('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => toast.classList.remove('show'), 3200);
}

function formatNum(n, decimals = 2) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return Number(n).toFixed(decimals);
}

// ---------- Section Navigation ----------
function showSection(sectionId) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-btn, .bottom-nav button').forEach(b => b.classList.remove('active'));

  const section = $(sectionId);
  if (section) section.classList.add('active');

  document.querySelectorAll(`[data-section="${sectionId}"]`).forEach(b => b.classList.add('active'));

  // Refresh charts when entering analytics/forecast
  if (sectionId === 'analytics' || sectionId === 'forecast') {
    refreshDashboard();
  }
}

// ---------- Render Functions ----------
function updateSummaryCards(analysis) {
  if (!analysis) return;
  const b = analysis.overall.basic;
  const r = analysis.overall.ranges;

  $('stat-count').textContent = b.count;
  $('stat-avg').textContent = formatNum(b.average) + 'x';
  $('stat-median').textContent = formatNum(b.median) + 'x';
  $('stat-min').textContent = formatNum(b.min) + 'x';
  $('stat-max').textContent = formatNum(b.max) + 'x';
  $('stat-std').textContent = formatNum(b.stdDev);

  $('pct-below150').textContent = formatNum(r.below1_50, 1) + '%';
  $('pct-below2').textContent = formatNum(r.below2, 1) + '%';
  $('pct-2to10').textContent = formatNum(r.between2and10, 1) + '%';
  $('pct-above10').textContent = formatNum(r.above10, 1) + '%';
}

function updateWindowsTable(windows) {
  const container = $('windows-table-body');
  if (!container || !windows) return;

  const rows = [50, 100, 500, 1000].map(n => {
    const w = windows[`last${n}`];
    if (!w || w.actualCount === 0) {
      return `<tr><td>Last ${n}</td><td colspan="5" class="text-muted">No data</td></tr>`;
    }
    return `<tr>
      <td>Last ${n} <small>(${w.actualCount})</small></td>
      <td>${formatNum(w.basic.average)}</td>
      <td>${formatNum(w.ranges.below2, 1)}%</td>
      <td>${formatNum(w.ranges.between2and10, 1)}%</td>
      <td>${formatNum(w.ranges.above10, 1)}%</td>
      <td>${formatNum(w.basic.stdDev)}</td>
    </tr>`;
  }).join('');

  container.innerHTML = rows;
}

function updateStreaks(streaks) {
  const el = $('streaks-panel');
  if (!el || !streaks) return;

  let html = '';
  if (streaks.currentStreak) {
    html += `<div class="streak-item"><span>Current streak</span><strong>${streaks.currentStreak.length} × ${streaks.currentStreak.type}</strong></div>`;
  }
  html += `
    <div class="streak-item"><span>Longest low streak (&lt;2x)</span><strong>${streaks.longestLowStreak}</strong></div>
    <div class="streak-item"><span>Longest high streak (≥2x)</span><strong>${streaks.longestHighStreak}</strong></div>
    <div class="streak-item"><span>Avg low streak</span><strong>${formatNum(streaks.averageLowStreak, 1)}</strong></div>
    <div class="streak-item"><span>Avg high streak</span><strong>${formatNum(streaks.averageHighStreak, 1)}</strong></div>
  `;
  el.innerHTML = html;
}

function renderHistoryTable(crashes) {
  const tbody = $('history-body');
  if (!tbody) return;

  if (!crashes.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">No records yet. Add multipliers manually.</td></tr>`;
    return;
  }

  tbody.innerHTML = crashes.slice(0, 200).map(c => `
    <tr>
      <td>${c.id}</td>
      <td><strong class="mult">${formatNum(c.multiplier)}x</strong></td>
      <td>${new Date(c.timestamp).toLocaleString()}</td>
      <td>${c.roundId || '—'}</td>
      <td>
        <button class="btn-icon danger" data-delete="${c.id}" title="Delete">✕</button>
      </td>
    </tr>
  `).join('');

  // Attach delete handlers
  tbody.querySelectorAll('[data-delete]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Delete this record?')) {
        await deleteCrash(btn.dataset.delete);
        showToast('Record deleted');
        await refreshDashboard();
      }
    });
  });
}

function renderForecast(forecast) {
  if (!forecast) return;

  // Sample size
  const sampleEl = $('sample-size-display');
  if (sampleEl) {
    sampleEl.innerHTML = `
      <div class="sample-quality" style="color:${forecast.sample.color}">
        <span class="quality-label">${forecast.sample.quality}</span>
        <span class="sample-n">${forecast.sample.n} records</span>
      </div>
      <p class="sample-rec">${forecast.sample.recommendation}</p>
    `;
  }

  // Big numbers
  const meanEl = $('forecast-mean');
  if (meanEl) meanEl.textContent = forecast.frequency.stats.average ? formatNum(forecast.frequency.stats.average) + 'x' : '—';

  const volEl = $('forecast-vol');
  if (volEl) volEl.textContent = forecast.volatility.overall ? formatNum(forecast.volatility.overall.stdDev) : '—';

  const ciEl = $('forecast-ci');
  if (ciEl) {
    if (forecast.confidenceInterval.available) {
      ciEl.innerHTML = `${formatNum(forecast.confidenceInterval.lower)}x – ${formatNum(forecast.confidenceInterval.upper)}x <small>(n=${forecast.confidenceInterval.n})</small>`;
    } else {
      ciEl.textContent = 'Insufficient sample';
    }
  }

  // Frequency table
  const freqEl = $('frequency-table');
  if (freqEl) {
    const r = forecast.frequency.ranges;
    freqEl.innerHTML = `
      <table class="stats-table">
        <thead><tr><th>Range</th><th>Count</th><th>Historical Frequency</th></tr></thead>
        <tbody>
          <tr><td>&lt; 1.50x</td><td>${r.counts.below1_50}</td><td>${formatNum(r.below1_50,1)}%</td></tr>
          <tr><td>&lt; 2.00x</td><td>${r.counts.below2}</td><td>${formatNum(r.below2,1)}%</td></tr>
          <tr><td>2.00x – 10x</td><td>${r.counts.between2and10}</td><td>${formatNum(r.between2and10,1)}%</td></tr>
          <tr><td>&gt; 10x</td><td>${r.counts.above10}</td><td>${formatNum(r.above10,1)}%</td></tr>
        </tbody>
      </table>
      <p class="micro-disclaimer">${forecast.frequency.disclaimer}</p>
    `;
  }

  // Backtest
  const btEl = $('backtest-results');
  if (btEl) {
    const bt = forecast.backtest;
    if (!bt.available) {
      btEl.innerHTML = `<p class="warning">${bt.reason}</p>`;
    } else {
      btEl.innerHTML = `
        <div class="backtest-grid">
          <div class="metric"><span class="label">MAE – Mean</span><span class="value">${bt.maeMean}</span></div>
          <div class="metric"><span class="label">MAE – Median</span><span class="value">${bt.maeMedian}</span></div>
          <div class="metric"><span class="label">MAE – Naive</span><span class="value">${bt.maeNaive}</span></div>
          <div class="metric highlight"><span class="label">Best Baseline</span><span class="value">${bt.bestBaseline} (${bt.bestMAE})</span></div>
        </div>
        <ul class="interpretation-list">
          ${bt.interpretation.map(t => `<li>${t}</li>`).join('')}
        </ul>
        <p class="micro-disclaimer">Test points: ${bt.testPoints}. These errors measure past performance of simple baselines only.</p>
      `;
    }
  }
}

// ---------- Main Refresh ----------
async function refreshDashboard() {
  try {
    currentCrashes = await getAllCrashes();
    currentAnalysis = runFullAnalysis(currentCrashes);

    updateSummaryCards(currentAnalysis);
    updateWindowsTable(currentAnalysis.windows);
    updateStreaks(currentAnalysis.overall.streaks);
    renderHistoryTable(currentCrashes);

    // Charts
    destroyCharts();
    updateCharts(currentCrashes, currentAnalysis);

    // Forecast
    const forecast = generateForecastDashboard(currentCrashes);
    renderForecast(forecast);
    updateForecastCharts(forecast);

    // Last updated
    const lu = $('last-updated');
    if (lu) lu.textContent = currentAnalysis.lastUpdated ? `Last entry: ${currentAnalysis.lastUpdated}` : 'No data yet';
  } catch (err) {
    console.error(err);
    showToast('Error loading data: ' + err.message, 'error');
  }
}

// ---------- Event Handlers ----------
async function handleAddCrash(e) {
  e.preventDefault();
  const multInput = $('multiplier-input');
  const roundInput = $('roundid-input');
  const notesInput = $('notes-input');

  const multiplier = multInput.value.trim();
  if (!multiplier) {
    showToast('Please enter a multiplier', 'error');
    return;
  }

  try {
    await addCrash({
      multiplier,
      roundId: roundInput.value.trim() || null,
      notes: notesInput.value.trim() || null,
      timestamp: Date.now()
    });
    multInput.value = '';
    roundInput.value = '';
    notesInput.value = '';
    multInput.focus();
    showToast('Crash recorded successfully');
    await refreshDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleExport() {
  try {
    const csv = await exportToCSV();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rumambo-crashes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV exported');
  } catch (err) {
    showToast('Export failed: ' + err.message, 'error');
  }
}

async function handleImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const result = await importFromCSV(text);
    showToast(`Imported ${result.added} records (${result.skipped} skipped)`);
    if (result.errors.length) console.warn(result.errors);
    await refreshDashboard();
  } catch (err) {
    showToast('Import failed: ' + err.message, 'error');
  }
  e.target.value = '';
}

async function handleClearAll() {
  if (!confirm('Delete ALL recorded crashes? This cannot be undone.')) return;
  try {
    await clearAllData();
    destroyCharts();
    showToast('All data cleared');
    await refreshDashboard();
  } catch (err) {
    showToast('Clear failed: ' + err.message, 'error');
  }
}

// ---------- Init ----------
async function init() {
  // Navigation
  document.querySelectorAll('[data-section]').forEach(btn => {
    btn.addEventListener('click', () => showSection(btn.dataset.section));
  });

  // Forms & buttons
  const form = $('add-form');
  if (form) form.addEventListener('submit', handleAddCrash);

  const exportBtn = $('export-btn');
  if (exportBtn) exportBtn.addEventListener('click', handleExport);

  const importInput = $('import-input');
  if (importInput) importInput.addEventListener('change', handleImport);

  const clearBtn = $('clear-btn');
  if (clearBtn) clearBtn.addEventListener('click', handleClearAll);

  // Service worker
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('./service-worker.js');
      console.log('SW registered');
    } catch (err) {
      console.warn('SW registration failed', err);
    }
  }

  // Online/offline indicator
  window.addEventListener('online', () => showToast('Back online'));
  window.addEventListener('offline', () => showToast('You are offline – data still available', 'error'));

  // Boot
  try {
    await initDB();
    await refreshDashboard();
    showSection('dashboard');
  } catch (err) {
    console.error('Init failed', err);
    showToast('Failed to initialize database', 'error');
  }
}

document.addEventListener('DOMContentLoaded', init);
