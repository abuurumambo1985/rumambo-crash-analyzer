// js/db.js - IndexedDB layer for RUMAMBO Crash Analyzer
const DB_NAME = 'RumamboCrashDB';
const DB_VERSION = 1;
const STORE_NAME = 'crashes';

let db = null;

export async function initDB() {
  if (db) return db;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true
        });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('multiplier', 'multiplier', { unique: false });
        store.createIndex('roundId', 'roundId', { unique: false });
      }
    };
  });
}

export function validateCrash(entry) {
  const multiplier = parseFloat(entry.multiplier);
  let timestamp = entry.timestamp ? new Date(entry.timestamp).getTime() : Date.now();

  if (isNaN(multiplier) || multiplier < 1.01) {
    return { valid: false, error: 'Multiplier must be a number ≥ 1.01' };
  }
  if (multiplier > 100000) {
    return { valid: false, error: 'Multiplier too high (max 100000x)' };
  }
  if (isNaN(timestamp) || timestamp <= 0) {
    timestamp = Date.now();
  }

  return {
    valid: true,
    cleaned: {
      multiplier: Math.round(multiplier * 100) / 100,
      timestamp,
      roundId: entry.roundId ? String(entry.roundId).trim().slice(0, 50) : null,
      notes: entry.notes ? String(entry.notes).trim().slice(0, 200) : null,
      createdAt: Date.now()
    }
  };
}

export async function addCrash(rawEntry) {
  await initDB();
  const validation = validateCrash(rawEntry);
  if (!validation.valid) throw new Error(validation.error);

  const entry = validation.cleaned;
  const existing = await getAllCrashes();

  const isDuplicate = existing.some(c => {
    if (entry.roundId && c.roundId && entry.roundId === c.roundId) return true;
    const timeDiff = Math.abs(c.timestamp - entry.timestamp);
    return timeDiff < 3000 && Math.abs(c.multiplier - entry.multiplier) < 0.001;
  });

  if (isDuplicate) {
    throw new Error('Duplicate entry detected (same round ID or very similar time + multiplier)');
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.add(entry);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllCrashes() {
  await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => {
      const results = request.result || [];
      results.sort((a, b) => b.timestamp - a.timestamp); // newest first
      resolve(results);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function getLastN(n) {
  const all = await getAllCrashes();
  return all.slice(0, Math.max(0, n));
}

export async function deleteCrash(id) {
  await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(Number(id));
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function clearAllData() {
  await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.clear();
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function exportToCSV() {
  const crashes = await getAllCrashes();
  if (crashes.length === 0) return 'id,multiplier,timestamp,iso_date,roundId,notes\n';

  const header = 'id,multiplier,timestamp,iso_date,roundId,notes\n';
  const rows = crashes.map(c => {
    const iso = new Date(c.timestamp).toISOString();
    const notes = (c.notes || '').replace(/"/g, '""');
    const roundId = (c.roundId || '').replace(/"/g, '""');
    return `${c.id},${c.multiplier},${c.timestamp},"${iso}","${roundId}","${notes}"`;
  }).join('\n');

  return header + rows;
}

export async function importFromCSV(csvText) {
  const lines = csvText.trim().split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) throw new Error('CSV must have header + at least one data row');

  const header = lines[0].toLowerCase().split(',').map(h => h.trim().replace(/"/g, ''));
  const multIdx = header.findIndex(h => h.includes('multiplier') || h === 'mult' || h === 'crash' || h === 'x');
  const timeIdx = header.findIndex(h => h.includes('timestamp') || h.includes('time') || h.includes('date') || h.includes('iso'));
  const roundIdx = header.findIndex(h => h.includes('round'));
  const notesIdx = header.findIndex(h => h.includes('note'));

  if (multIdx === -1) throw new Error('CSV must contain a multiplier column');

  let added = 0;
  let skipped = 0;
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.length === 0) continue;

    const raw = {
      multiplier: cols[multIdx],
      timestamp: timeIdx !== -1 ? cols[timeIdx] : Date.now(),
      roundId: roundIdx !== -1 ? cols[roundIdx] : null,
      notes: notesIdx !== -1 ? cols[notesIdx] : null
    };

    try {
      await addCrash(raw);
      added++;
    } catch (err) {
      skipped++;
      if (errors.length < 8) errors.push(`Row ${i + 1}: ${err.message}`);
    }
  }

  return { added, skipped, errors };
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}
