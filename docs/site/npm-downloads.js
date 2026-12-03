async function refreshNpmDownloads(card) {
  const count = card.querySelector('.npm-downloads-count');
  const date = card.querySelector('time');

  try {
    const response = await fetch(card.href, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return;

    const { package: name, downloads, end } = await response.json();
    if (name !== 'seo-crawl-audit' || !Number.isSafeInteger(downloads) || downloads < 0 ||
        typeof end !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < date.dateTime) return;

    const through = new Date(`${end}T00:00:00Z`);
    if (Number.isNaN(through.getTime()) || through.toISOString().slice(0, 10) !== end) return;

    count.textContent = new Intl.NumberFormat('en-US').format(downloads);
    date.textContent = new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeZone: 'UTC',
    }).format(through);
    date.dateTime = end;
    card.classList.add('npm-downloads-updated');
  } catch {
    // Keep the dated snapshot if npm or the network is unavailable.
  }
}

const npmDownloads = document.getElementById('npm-downloads');
if (npmDownloads) void refreshNpmDownloads(npmDownloads);
