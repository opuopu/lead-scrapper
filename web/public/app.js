// ── Tool configuration ────────────────────────────────────────────────────────

const TOOLS = {
  maps: {
    endpoint: (params) => `/api/scrape/maps?${params}`,
    buildParams() {
      return new URLSearchParams({
        keyword:        document.getElementById('maps-keyword').value.trim(),
        emailExtraction: document.getElementById('maps-email-toggle').checked,
      });
    },
    validate() {
      const v = document.getElementById('maps-keyword').value.trim();
      if (!v) { document.getElementById('maps-keyword').focus(); return false; }
      return true;
    },
    startBtn: 'maps-start', stopBtn: 'maps-stop',
    keyword:  () => document.getElementById('maps-keyword').value.trim(),
    thead: `<tr>
      <th class="c-num">#</th>
      <th>Business Name</th>
      <th>Category</th>
      <th>Rating</th>
      <th>Address</th>
      <th>Phone</th>
      <th>Website</th>
      <th>Email</th>
      <th>Status</th>
    </tr>`,
    buildRow(lead, n) {
      const badge = lead.email
        ? `<span class="bs bs-email">● Email Found</span>`
        : lead.website
          ? `<span class="bs bs-web">● Has Website</span>`
          : `<span class="bs bs-none">● No Website</span>`;
      const rating = lead.rating
        ? `<span class="star">★</span>${esc(lead.rating)}${lead.reviews ? ` <span class="c-dim">(${esc(lead.reviews)})</span>` : ''}`
        : dash();
      return `
        <td class="c-num">${n}</td>
        <td class="c-name c-trunc" style="max-width:200px" title="${esc(lead.name)}">${esc(lead.name)}</td>
        <td class="c-trunc">${esc(lead.category) || dash()}</td>
        <td class="c-rating" style="white-space:nowrap">${rating}</td>
        <td class="c-trunc" title="${esc(lead.address)}">${esc(lead.address) || dash()}</td>
        <td class="c-trunc">${esc(lead.phone) || dash()}</td>
        <td class="c-link">${webLink(lead.website)}</td>
        <td class="c-trunc" style="max-width:180px" title="${esc(lead.email)}">${esc(lead.email) || dash()}</td>
        <td>${badge}</td>`;
    },
    csvHeaders: ['Name','Category','Address','Phone','Website','Email','Rating','Reviews','Scraped At'],
    csvRow: l => [l.name,l.category,l.address,l.phone,l.website,l.email,l.rating,l.reviews,l.scrapedAt],
  },

  'google-search': {
    endpoint: (params) => `/api/scrape/google-search?${params}`,
    buildParams() {
      return new URLSearchParams({
        query: document.getElementById('gs-query').value.trim(),
        limit: document.getElementById('gs-limit').value,
      });
    },
    validate() {
      const v = document.getElementById('gs-query').value.trim();
      if (!v) { document.getElementById('gs-query').focus(); return false; }
      return true;
    },
    startBtn: 'gs-start', stopBtn: 'gs-stop',
    keyword:  () => document.getElementById('gs-query').value.trim(),
    thead: `<tr>
      <th class="c-num">#</th>
      <th>Position</th>
      <th>Title</th>
      <th>Domain</th>
      <th>URL</th>
      <th>Description</th>
    </tr>`,
    buildRow(lead, n) {
      return `
        <td class="c-num">${n}</td>
        <td><span class="bs bs-pos">${lead.position || n}</span></td>
        <td class="c-name c-trunc" style="max-width:220px" title="${esc(lead.title)}">${esc(lead.title)}</td>
        <td class="c-trunc" style="max-width:140px">${esc(lead.domain) || dash()}</td>
        <td class="c-link">${webLink(lead.url)}</td>
        <td class="c-trunc" style="max-width:300px" title="${esc(lead.description)}">${esc(lead.description) || dash()}</td>`;
    },
    csvHeaders: ['Position','Title','Domain','URL','Description','Scraped At'],
    csvRow: l => [l.position,l.title,l.domain,l.url,l.description,l.scrapedAt],
  },

  'yellow-pages': {
    endpoint: (params) => `/api/scrape/yellow-pages?${params}`,
    buildParams() {
      return new URLSearchParams({
        term:     document.getElementById('yp-term').value.trim(),
        location: document.getElementById('yp-location').value.trim(),
      });
    },
    validate() {
      const v = document.getElementById('yp-term').value.trim();
      if (!v) { document.getElementById('yp-term').focus(); return false; }
      return true;
    },
    startBtn: 'yp-start', stopBtn: 'yp-stop',
    keyword:  () => document.getElementById('yp-term').value.trim(),
    thead: `<tr>
      <th class="c-num">#</th>
      <th>Business Name</th>
      <th>Category</th>
      <th>Address</th>
      <th>Phone</th>
      <th>Website</th>
      <th>Status</th>
    </tr>`,
    buildRow(lead, n) {
      const badge = lead.website
        ? `<span class="bs bs-web">● Has Website</span>`
        : `<span class="bs bs-none">● No Website</span>`;
      return `
        <td class="c-num">${n}</td>
        <td class="c-name c-trunc" style="max-width:200px" title="${esc(lead.name)}">${esc(lead.name)}</td>
        <td class="c-trunc">${esc(lead.category) || dash()}</td>
        <td class="c-trunc" style="max-width:200px" title="${esc(lead.address)}">${esc(lead.address) || dash()}</td>
        <td class="c-trunc">${esc(lead.phone) || dash()}</td>
        <td class="c-link">${webLink(lead.website)}</td>
        <td>${badge}</td>`;
    },
    csvHeaders: ['Name','Category','Address','Phone','Website','Scraped At'],
    csvRow: l => [l.name,l.category,l.address,l.phone,l.website,l.scrapedAt],
  },

  'email-extractor': {
    endpoint: (params) => `/api/scrape/email-extractor?${params}`,
    buildParams() {
      const raw = document.getElementById('ee-domains').value.trim();
      return new URLSearchParams({ domains: raw });
    },
    validate() {
      const v = document.getElementById('ee-domains').value.trim();
      if (!v) { document.getElementById('ee-domains').focus(); return false; }
      return true;
    },
    startBtn: 'ee-start', stopBtn: 'ee-stop',
    keyword:  () => 'email_extraction',
    thead: `<tr>
      <th class="c-num">#</th>
      <th>Domain</th>
      <th>Emails Found</th>
      <th>Count</th>
      <th>Status</th>
    </tr>`,
    buildRow(lead, n) {
      const badge = lead.count > 0
        ? `<span class="bs bs-email">● ${lead.count} Email${lead.count > 1 ? 's' : ''}</span>`
        : `<span class="bs bs-none">● None Found</span>`;
      return `
        <td class="c-num">${n}</td>
        <td class="c-name">${esc(lead.domain)}</td>
        <td class="c-trunc" style="max-width:340px;color:var(--blue)" title="${esc(lead.emails)}">${esc(lead.emails) || dash()}</td>
        <td style="color:var(--muted)">${lead.count}</td>
        <td>${badge}</td>`;
    },
    csvHeaders: ['Domain','Emails','Count','Scraped At'],
    csvRow: l => [l.domain,l.emails,l.count,l.scrapedAt],
  },
};

// ── State ─────────────────────────────────────────────────────────────────────

let activeTool    = 'maps';
let allLeads      = [];
let totalExpected = 0;
let eventSource   = null;

// ── DOM refs ──────────────────────────────────────────────────────────────────

const badgeCount      = document.getElementById('badge-count');
const statusDot       = document.getElementById('status-dot');
const statusText      = document.getElementById('status-text');
const progressWrap    = document.getElementById('progress-wrap');
const progressBar     = document.getElementById('progress-bar');
const leadsFoundLabel = document.getElementById('leads-found-label');
const exportCsvBtn    = document.getElementById('export-csv-btn');
const exportExcelBtn  = document.getElementById('export-excel-btn');
const clearBtn        = document.getElementById('clear-btn');
const emptyState      = document.getElementById('empty-state');
const leadsTable      = document.getElementById('leads-table');
const leadsThead      = document.getElementById('leads-thead');
const leadsTbody      = document.getElementById('leads-tbody');

// ── Tool switching ────────────────────────────────────────────────────────────

document.querySelectorAll('.tool-card').forEach(card => {
  card.addEventListener('click', () => {
    if (eventSource) return; // don't switch mid-scrape
    const tool = card.dataset.tool;
    activeTool = tool;

    document.querySelectorAll('.tool-card').forEach(c => c.classList.toggle('active', c === card));
    document.querySelectorAll('.search-form').forEach(f => f.classList.toggle('active', f.id === `form-${tool}`));

    resetResults();
  });
});

// ── Start / Stop wiring ───────────────────────────────────────────────────────

Object.keys(TOOLS).forEach(toolKey => {
  const cfg = TOOLS[toolKey];

  document.getElementById(cfg.startBtn).addEventListener('click', () => startScrape(toolKey));
  document.getElementById(cfg.stopBtn ).addEventListener('click', () => stopScrape());
});

// Also fire on Enter key in single-line inputs
document.querySelectorAll('.search-input').forEach(input => {
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const cfg = TOOLS[activeTool];
      if (cfg && document.getElementById(cfg.startBtn) && !document.getElementById(cfg.startBtn).disabled) {
        startScrape(activeTool);
      }
    }
  });
});

// ── Core scraping ─────────────────────────────────────────────────────────────

function startScrape(toolKey) {
  const cfg = TOOLS[toolKey];
  if (!cfg.validate()) { setStatus('Please fill in the required field.', 'error'); return; }

  resetResults();
  setActiveTool(toolKey, true);
  setStatus('Connecting…', 'running');

  if (eventSource) { eventSource.close(); eventSource = null; }

  const params    = cfg.buildParams();
  eventSource     = new EventSource(cfg.endpoint(params));

  eventSource.addEventListener('status', e => setStatus(JSON.parse(e.data).text, 'running'));

  eventSource.addEventListener('total', e => {
    totalExpected = JSON.parse(e.data).total;
  });

  eventSource.addEventListener('lead', e => {
    const lead = JSON.parse(e.data);
    allLeads.push(lead);
    appendRow(lead, allLeads.length);
    updateCounter();
    if (totalExpected) setProgress(allLeads.length, totalExpected);
  });

  eventSource.addEventListener('done', e => {
    const { total } = JSON.parse(e.data);
    closeStream();
    setActiveTool(toolKey, false);
    setStatus(`Done! ${total} lead${total !== 1 ? 's' : ''} scraped successfully.`, 'done');
  });

  eventSource.addEventListener('error', e => {
    let msg = 'An error occurred.';
    try { msg = JSON.parse(e.data).message; } catch {}
    closeStream();
    setActiveTool(toolKey, false);
    setStatus('Error: ' + msg, 'error');
  });

  eventSource.onerror = () => {
    if (eventSource?.readyState === EventSource.CLOSED) {
      setActiveTool(toolKey, false);
    }
  };
}

function stopScrape() {
  closeStream();
  setActiveTool(activeTool, false);
  setStatus(`Stopped. ${allLeads.length} lead${allLeads.length !== 1 ? 's' : ''} collected.`, 'done');
}

function closeStream() {
  if (eventSource) { eventSource.close(); eventSource = null; }
}

// ── UI helpers ────────────────────────────────────────────────────────────────

function setActiveTool(toolKey, scraping) {
  const cfg = TOOLS[toolKey];
  document.getElementById(cfg.startBtn).disabled = scraping;
  document.getElementById(cfg.startBtn).classList.toggle('hidden', scraping);
  document.getElementById(cfg.stopBtn ).classList.toggle('hidden', !scraping);
  progressWrap.classList.toggle('hidden', !scraping);
  if (!scraping) progressBar.style.width = '0%';
}

function setStatus(text, state = '') {
  statusText.textContent = text;
  statusDot.className    = 'status-dot ' + state;
}

function setProgress(done, total) {
  progressBar.style.width = Math.min(100, Math.round((done / total) * 100)) + '%';
}

function updateCounter() {
  const n = allLeads.length;
  leadsFoundLabel.textContent = `${n} lead${n !== 1 ? 's' : ''} found`;
  badgeCount.textContent      = `${n} lead${n !== 1 ? 's' : ''}`;
  exportCsvBtn.disabled   = n === 0;
  exportExcelBtn.disabled = n === 0;
  clearBtn.disabled       = n === 0;
}

function resetResults() {
  allLeads      = [];
  totalExpected = 0;
  leadsTbody.innerHTML = '';
  leadsThead.innerHTML = TOOLS[activeTool].thead;
  emptyState.classList.remove('hidden');
  leadsTable.classList.add('hidden');
  updateCounter();
  progressBar.style.width = '0%';
}

function appendRow(lead, n) {
  emptyState.classList.add('hidden');
  leadsTable.classList.remove('hidden');
  const tr = document.createElement('tr');
  tr.innerHTML = TOOLS[activeTool].buildRow(lead, n);
  leadsTbody.appendChild(tr);
}

// ── Exports ───────────────────────────────────────────────────────────────────

exportCsvBtn.addEventListener('click', () => {
  if (!allLeads.length) return;
  const cfg     = TOOLS[activeTool];
  const headers = cfg.csvHeaders;
  const rows    = allLeads.map(l => cfg.csvRow(l).map(v => `"${(v ?? '').toString().replace(/"/g, '""')}"`));
  const csv     = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  download(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }), buildFilename('csv'));
});

exportExcelBtn.addEventListener('click', async () => {
  if (!allLeads.length) return;
  exportExcelBtn.disabled  = true;
  exportExcelBtn.textContent = 'Generating…';
  try {
    const res  = await fetch('/api/export/excel', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ leads: allLeads, keyword: TOOLS[activeTool].keyword(), tool: activeTool }),
    });
    if (!res.ok) throw new Error('Server error');
    download(await res.blob(), buildFilename('xlsx'));
  } catch (err) {
    alert('Export failed: ' + err.message);
  } finally {
    exportExcelBtn.disabled = false;
    exportExcelBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>Export Excel`;
  }
});

clearBtn.addEventListener('click', () => {
  if (!confirm(`Clear all ${allLeads.length} leads?`)) return;
  resetResults();
  setStatus('Cleared.', '');
});

// ── Utils ─────────────────────────────────────────────────────────────────────

function esc(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function dash() { return '<span style="color:var(--dim)">—</span>'; }

function webLink(url) {
  if (!url) return dash();
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '');
    return `<a href="${esc(url)}" target="_blank" rel="noopener" title="${esc(url)}">${esc(hostname)}</a>`;
  } catch {
    return `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a>`;
  }
}

function buildFilename(ext) {
  const kw   = TOOLS[activeTool].keyword().replace(/[^a-z0-9]/gi, '_').substring(0, 30) || activeTool;
  const date = new Date().toISOString().split('T')[0];
  return `leads_${kw}_${date}.${ext}`;
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a   = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ── Init ──────────────────────────────────────────────────────────────────────

// Set initial table headers for the default tool
leadsThead.innerHTML = TOOLS[activeTool].thead;
