/**
 * Aggregates Transformers.js download progress events
 * ({ status: 'initiate'|'download'|'progress'|'done'|'ready', file, loaded, total })
 * into one overall figure for the progress bar.
 */
export function createProgressTracker() {
  const files = new Map(); // file -> { loaded, total, done }
  return {
    update(ev) {
      if (!ev || !ev.file) return this.snapshot();
      const f = files.get(ev.file) || { loaded: 0, total: 0, done: false };
      if (ev.status === 'progress') {
        if (Number.isFinite(ev.total) && ev.total > 0) f.total = ev.total;
        if (Number.isFinite(ev.loaded)) f.loaded = Math.max(f.loaded, ev.loaded);
      } else if (ev.status === 'done') {
        f.done = true;
        if (f.total) f.loaded = f.total;
      }
      files.set(ev.file, f);
      return this.snapshot();
    },
    snapshot() {
      let loaded = 0;
      let total = 0;
      let done = 0;
      for (const f of files.values()) {
        loaded += f.loaded;
        total += f.total;
        if (f.done) done++;
      }
      const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      return { loaded, total, percent, files: files.size, filesDone: done };
    },
  };
}

/** "12.3 MB" */
export function formatBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = b / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

/**
 * Honest time-left estimate for a transcription: the average time per finished
 * 30-second section times the sections still to go. Null until one is done.
 */
export function estimateSecondsLeft(startedAt, done, total, now = Date.now()) {
  if (!startedAt || !(done > 0) || !(total > done)) return null;
  const perSection = (now - startedAt) / 1000 / done;
  return Math.max(0, perSection * (total - done));
}

/** "About 3 min left", "Less than a minute left" or "". */
export function formatTimeLeft(sec) {
  if (sec == null || !Number.isFinite(sec)) return '';
  if (sec < 60) return 'Less than a minute left';
  const min = Math.round(sec / 60);
  if (min < 60) return `About ${min} min left`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `About ${h} h ${m ? `${m} min ` : ''}left`;
}
