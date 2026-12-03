const npmPackage = 'seo-crawl-audit';
const npmFirstPublication = '2026-08-02';
const npmDownloadsEndpoint = 'https://api.npmjs.org/downloads/point';
const dayMs = 24 * 60 * 60 * 1000;
const daysPerRequest = 365;

function npmStatsUrl(period) {
  return `${npmDownloadsEndpoint}/${period}/${npmPackage}`;
}

async function fetchNpmStats(period, signal) {
  const response = await fetch(npmStatsUrl(period), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (!response.ok) throw new Error('npm download statistics are unavailable');

  const stats = await response.json();
  if (stats.package !== npmPackage || !Number.isSafeInteger(stats.downloads) || stats.downloads < 0) {
    throw new Error('Invalid npm download statistics');
  }
  return stats;
}

function downloadPeriods(firstDay, lastDay) {
  const periods = [];
  for (let start = firstDay; start <= lastDay; start += daysPerRequest * dayMs) {
    const end = Math.min(start + (daysPerRequest - 1) * dayMs, lastDay);
    periods.push({
      start: new Date(start).toISOString().slice(0, 10),
      end: new Date(end).toISOString().slice(0, 10),
    });
  }
  return periods;
}

function showNpmDownloadCount(count, announcedCount, downloads) {
  const formatter = new Intl.NumberFormat('en-US');
  const total = formatter.format(downloads);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  announcedCount.textContent = total;

  if (reducedMotion.matches || downloads === 0) {
    count.textContent = total;
    return;
  }

  const durationMs = 850;
  let startedAt;
  count.textContent = formatter.format(0);

  function drawFrame(now) {
    startedAt ??= now;
    const progress = (now - startedAt) / durationMs;
    if (progress >= 1 || reducedMotion.matches) {
      count.textContent = total;
      return;
    }

    const eased = 1 - (1 - progress) ** 3;
    count.textContent = formatter.format(Math.floor(downloads * eased));
    window.requestAnimationFrame(drawFrame);
  }

  window.requestAnimationFrame(drawFrame);
}

async function refreshNpmDownloads(card) {
  const count = card.querySelector('.npm-downloads-count');
  const announcedCount = card.querySelector('.npm-downloads-announced');
  const date = card.querySelector('time');

  try {
    const signal = AbortSignal.timeout(5000);
    const { end } = await fetchNpmStats('last-day', signal);
    if (typeof end !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
        end < npmFirstPublication || end < date.dateTime) return;
    const through = new Date(`${end}T00:00:00Z`);
    if (Number.isNaN(through.getTime()) || through > new Date() ||
        through.toISOString().slice(0, 10) !== end) return;

    const periods = downloadPeriods(Date.parse(npmFirstPublication), through.getTime());
    const totals = await Promise.all(periods.map(async ({ start, end }) => {
      const stats = await fetchNpmStats(`${start}:${end}`, signal);
      if (stats.start !== start || stats.end !== end) throw new Error('Incomplete npm download history');
      return stats.downloads;
    }));
    const downloads = totals.reduce((total, subtotal) => total + subtotal, 0);
    if (!Number.isSafeInteger(downloads)) return;

    showNpmDownloadCount(count, announcedCount, downloads);
    date.textContent = new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeZone: 'UTC',
    }).format(through);
    date.dateTime = end;
    card.href = periods.length === 1
      ? npmStatsUrl(`${npmFirstPublication}:${end}`)
      : `https://www.npmjs.com/package/${npmPackage}`;
    card.classList.add('npm-downloads-updated');
  } catch {
    // Keep the dated snapshot if npm or the network is unavailable.
  }
}

const npmDownloads = document.getElementById('npm-downloads');
if (npmDownloads) void refreshNpmDownloads(npmDownloads);
