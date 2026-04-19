const express   = require('express');
const puppeteer  = require('puppeteer');
const XLSX       = require('xlsx');
const https      = require('https');
const http       = require('http');
const path       = require('path');

const app  = express();
const PORT = 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Shared utilities ──────────────────────────────────────────────────────────

const EMAIL_RE        = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const EMAIL_BLACKLIST = [
  '.png', '.jpg', '.gif', '.svg', '.css', '.js', '.woff', '.ttf',
  'sentry.io', 'example.com', 'noreply', 'wixpress', 'squarespace',
  'wordpress.com', 'cloudflare', 'schema.org', 'w3.org',
  'google.com', 'facebook.com', 'twitter.com', 'instagram.com', 'apple.com'
];

const delay = (min = 800, max = 1600) =>
  new Promise(r => setTimeout(r, Math.random() * (max - min) + min));

function fetchHtml(targetUrl, timeout = 8000) {
  return new Promise((resolve, reject) => {
    try {
      const parsed = new URL(targetUrl);
      const lib    = parsed.protocol === 'https:' ? https : http;
      const req    = lib.get(targetUrl, {
        timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'
        }
      }, res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          try {
            const next = new URL(res.headers.location, targetUrl).href;
            resolve(fetchHtml(next, timeout));
          } catch { resolve(''); }
          return;
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { data += chunk; if (data.length > 400_000) req.destroy(); });
        res.on('end',  () => resolve(data));
      });
      req.on('error',   reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    } catch (e) { reject(e); }
  });
}

function parseEmails(html) {
  const emails = new Set();
  for (const e of (html.match(EMAIL_RE) || [])) {
    const low = e.toLowerCase();
    if (!EMAIL_BLACKLIST.some(bad => low.includes(bad))) emails.add(low);
  }
  return [...emails].slice(0, 5);
}

async function emailsFromDomain(rawDomain) {
  let base = rawDomain.trim().replace(/\/$/, '');
  if (!base.startsWith('http')) base = 'https://' + base;
  const emails = new Set();
  for (const url of [base, `${base}/contact`, `${base}/about`, `${base}/contact-us`]) {
    try { parseEmails(await fetchHtml(url)).forEach(e => emails.add(e)); } catch {}
    if (emails.size > 0) break;
  }
  return [...emails].slice(0, 5).join(', ');
}

// ── SSE / browser helpers ─────────────────────────────────────────────────────

function setupSSE(res) {
  res.setHeader('Content-Type',                'text/event-stream');
  res.setHeader('Cache-Control',               'no-cache');
  res.setHeader('Connection',                  'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();
  return (event, data) => {
    if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
}

async function launchBrowser() {
  return puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--disable-blink-features=AutomationControlled', '--window-size=1280,800',
    ]
  });
}

async function newPage(browser) {
  const page = await browser.newPage();
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36');
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    window.chrome = { runtime: {} };
  });
  return page;
}

async function dismissConsent(page) {
  try {
    await page.waitForSelector(
      'button[aria-label*="Accept"], form[action*="consent"] button, #L2AGLb, #W0wltc',
      { timeout: 3500 }
    );
    await page.click('button[aria-label*="Accept"], form[action*="consent"] button, #L2AGLb, #W0wltc');
    await delay(400, 700);
  } catch {}
}

// ── 1. Google Maps Scraper ────────────────────────────────────────────────────

async function scrollMapsFeed(page, sendStatus) {
  let prev = 0;
  for (let i = 0; i < 25; i++) {
    await page.evaluate(() => {
      const f = document.querySelector('div[role="feed"]');
      if (f) f.scrollTop = f.scrollHeight;
    });
    await delay(750, 1050);
    const count = await page.$$eval('div.Nv2PK', els => els.length);
    const ended = await page.evaluate(() =>
      [...document.querySelectorAll('span, p')]
        .some(el => el.textContent?.includes("You've reached the end"))
    );
    sendStatus(`Loading listings… ${count} found`);
    if (ended || count === prev) break;
    prev = count;
  }
  return page.$$eval('div.Nv2PK', cards =>
    cards.map(c => {
      const a = c.querySelector('a[href*="maps/place"]') || c.querySelector('a[href]');
      return a?.href || null;
    }).filter(Boolean)
  );
}

async function extractMapLead(page) {
  return page.evaluate(() => {
    const txt  = s => { try { return document.querySelector(s)?.textContent?.trim() || ''; } catch { return ''; } };
    const href = s => { try { return document.querySelector(s)?.href               || ''; } catch { return ''; } };
    const reviewEl   = document.querySelector('div.F7nice span[aria-label*="review"]');
    const reviewText = reviewEl?.getAttribute('aria-label') || reviewEl?.textContent || '';
    const reviewNum  = (reviewText.match(/[\d,]+/) || [''])[0].replace(/,/g, '');
    return {
      name:     txt('h1.DUwDvf') || txt('h1.fontHeadlineLarge'),
      category: txt('button.DkEaL') || txt('span.mgr77e'),
      address:  txt('button[data-item-id="address"] .Io6YTe'),
      phone:    txt('button[data-item-id^="phone"] .Io6YTe'),
      website:  href('a[data-item-id="authority"]'),
      rating:   txt('div.F7nice span[aria-hidden="true"]'),
      reviews:  reviewNum,
    };
  });
}

app.get('/api/scrape/maps', async (req, res) => {
  const keyword     = (req.query.keyword || '').trim();
  const emailExtract = req.query.emailExtraction === 'true';
  if (!keyword) return res.status(400).json({ error: 'keyword required' });

  const send = setupSSE(res);
  const sendStatus = t => send('status', { text: t });
  let browser = null, stopped = false;
  req.on('close', () => { stopped = true; browser?.close().catch(() => {}); });

  try {
    sendStatus('Launching browser…');
    browser = await launchBrowser();
    const page = await newPage(browser);

    sendStatus('Opening Google Maps…');
    await page.goto(`https://www.google.com/maps/search/${encodeURIComponent(keyword)}`,
      { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissConsent(page);

    try {
      await page.waitForSelector('div[role="feed"]', { timeout: 15000 });
    } catch {
      send('error', { message: 'No results found. Try a different keyword.' });
      return;
    }

    sendStatus('Loading all listings…');
    const urls  = await scrollMapsFeed(page, sendStatus);
    const total = urls.length;
    if (!total) { send('error', { message: 'No listings found.' }); return; }

    send('total', { total });
    sendStatus(`Found ${total} listings — extracting…`);

    let scraped = 0;
    for (let i = 0; i < urls.length; i++) {
      if (stopped) break;
      try {
        await page.goto(urls[i], { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.waitForSelector('h1.DUwDvf, h1.fontHeadlineLarge', { timeout: 8000 }).catch(() => {});
        await delay(600, 1100);

        const lead = await extractMapLead(page);
        if (!lead.name) continue;

        if (emailExtract && lead.website) {
          sendStatus(`[${i+1}/${total}] Extracting email from ${lead.name}…`);
          lead.email = await emailsFromDomain(lead.website);
        } else {
          lead.email = '';
        }
        lead.scrapedAt = new Date().toISOString();
        scraped++;
        send('lead', lead);
        sendStatus(`[${scraped}/${total}] Scraped: ${lead.name}`);
        await delay(400, 800);
      } catch (err) { console.warn(`[maps card ${i}]`, err.message); }
    }
    send('done', { total: scraped });
  } catch (err) {
    send('error', { message: err.message });
  } finally {
    if (!stopped && browser) await browser.close().catch(() => {});
    if (!res.writableEnded) res.end();
  }
});

// ── 2. Google Search Scraper ──────────────────────────────────────────────────

app.get('/api/scrape/google-search', async (req, res) => {
  const query = (req.query.query || '').trim();
  const limit = Math.min(parseInt(req.query.limit) || 100, 100);
  if (!query) return res.status(400).json({ error: 'query required' });

  const send = setupSSE(res);
  const sendStatus = t => send('status', { text: t });
  let browser = null, stopped = false;
  req.on('close', () => { stopped = true; browser?.close().catch(() => {}); });

  try {
    sendStatus('Launching browser…');
    browser = await launchBrowser();
    const page = await newPage(browser);

    sendStatus('Searching Google…');
    await page.goto(
      `https://www.google.com/search?q=${encodeURIComponent(query)}&num=${limit}&hl=en`,
      { waitUntil: 'domcontentloaded', timeout: 30000 }
    );
    await dismissConsent(page);
    await page.waitForSelector('#search, #rso', { timeout: 10000 }).catch(() => {});
    await delay(600, 900);

    const results = await page.evaluate(() => {
      const items = [];
      const seen  = new Set();

      // All result anchors containing an h3 (organic results)
      const links = Array.from(
        document.querySelectorAll('#search a[href]:has(h3), #rso a[href]:has(h3)')
      );

      for (const a of links) {
        try {
          const h3  = a.querySelector('h3');
          const url = a.href;
          if (!h3 || !url || seen.has(url)) continue;
          if (url.includes('google.com') || url.startsWith('#') || url.startsWith('javascript')) continue;

          let domain = '';
          try { domain = new URL(url).hostname.replace(/^www\./, ''); } catch {}

          // Description: walk up until we find a container, grab first long span
          let description = '';
          const container = a.closest('[data-hveid], .g, [jscontroller]');
          if (container) {
            const descEl = container.querySelector('.VwiC3b, [data-sncf="1"] span, [style*="line-clamp"]');
            description  = descEl?.textContent?.trim() || '';
            if (!description) {
              for (const span of container.querySelectorAll('span')) {
                const t = span.textContent.trim();
                if (t.length > 80 && !t.includes('›')) { description = t; break; }
              }
            }
          }

          seen.add(url);
          items.push({
            title:       h3.textContent.trim(),
            url,
            domain,
            description: description.substring(0, 300),
          });
        } catch {}
      }
      return items;
    });

    send('total', { total: results.length });
    let i = 0;
    for (const item of results) {
      if (stopped) break;
      i++;
      item.position  = i;
      item.scrapedAt = new Date().toISOString();
      send('lead', item);
      sendStatus(`[${i}/${results.length}] ${item.title}`);
    }
    send('done', { total: i });

  } catch (err) {
    send('error', { message: err.message });
  } finally {
    if (!stopped && browser) await browser.close().catch(() => {});
    if (!res.writableEnded) res.end();
  }
});

// ── 3. Yellow Pages Scraper ───────────────────────────────────────────────────

app.get('/api/scrape/yellow-pages', async (req, res) => {
  const term     = (req.query.term     || '').trim();
  const location = (req.query.location || '').trim();
  if (!term) return res.status(400).json({ error: 'search term required' });

  const send = setupSSE(res);
  const sendStatus = t => send('status', { text: t });
  let browser = null, stopped = false;
  req.on('close', () => { stopped = true; browser?.close().catch(() => {}); });

  try {
    sendStatus('Launching browser…');
    browser = await launchBrowser();
    const page = await newPage(browser);

    const startUrl = `https://www.yellowpages.com/search?search_terms=${encodeURIComponent(term)}&geo_location_terms=${encodeURIComponent(location)}`;
    sendStatus('Opening Yellow Pages…');
    await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await delay(1000, 1500);

    let allLeads = [];
    let pageNum  = 1;
    const MAX_PAGES = 5;

    while (pageNum <= MAX_PAGES && !stopped) {
      sendStatus(`Scraping page ${pageNum}…`);

      const leads = await page.evaluate(() => {
        const results = Array.from(
          document.querySelectorAll('.search-results.organic .result, .srp-listing, [class*="result"]')
        );
        return results.map(el => {
          const txt  = s => el.querySelector(s)?.textContent?.trim() || '';
          const href = s => el.querySelector(s)?.href || '';
          const street   = txt('.street-address');
          const locality = txt('.locality');
          return {
            name:     txt('.business-name, .n, h2 a'),
            phone:    txt('.phones.phone.primary, .phone.primary, .phone'),
            address:  [street, locality].filter(Boolean).join(', '),
            website:  href('a.track-visit-website, a[href*="website"]'),
            category: txt('.categories a:first-child, .cat'),
          };
        }).filter(l => l.name);
      });

      for (const lead of leads) {
        if (stopped) break;
        lead.scrapedAt = new Date().toISOString();
        allLeads.push(lead);
        send('lead', lead);
        sendStatus(`Page ${pageNum}: scraped ${allLeads.length} listings so far`);
      }

      // Paginate
      const nextHref = await page.$eval('a.next, .pagination .next a', a => a.href).catch(() => null);
      if (!nextHref || leads.length === 0) break;
      await page.goto(nextHref, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await delay(800, 1200);
      pageNum++;
    }

    send('total', { total: allLeads.length });
    send('done',  { total: allLeads.length });

  } catch (err) {
    send('error', { message: err.message });
  } finally {
    if (!stopped && browser) await browser.close().catch(() => {});
    if (!res.writableEnded) res.end();
  }
});

// ── 4. Domain Email Extractor ─────────────────────────────────────────────────

app.get('/api/scrape/email-extractor', async (req, res) => {
  const raw = (req.query.domains || '').trim();
  if (!raw) return res.status(400).json({ error: 'domains required' });

  const send = setupSSE(res);
  let stopped = false;
  req.on('close', () => { stopped = true; });

  const domains = [...new Set(
    raw.split(/[\n,]+/).map(d => d.trim()).filter(d => d.length > 3 && d.includes('.'))
  )];

  if (!domains.length) {
    send('error', { message: 'No valid domains provided.' });
    res.end();
    return;
  }

  send('total', { total: domains.length });
  let done = 0;

  for (const domain of domains) {
    if (stopped) break;
    send('status', { text: `[${done + 1}/${domains.length}] Checking ${domain}…` });
    try {
      const emails = await emailsFromDomain(domain);
      send('lead', {
        domain,
        emails,
        count:     emails ? emails.split(',').filter(e => e.trim()).length : 0,
        scrapedAt: new Date().toISOString(),
      });
    } catch {
      send('lead', { domain, emails: '', count: 0, scrapedAt: new Date().toISOString() });
    }
    done++;
    await delay(300, 600);
  }

  send('done', { total: done });
  res.end();
});

// ── Excel export ──────────────────────────────────────────────────────────────

const TOOL_HEADERS = {
  maps:          ['Name', 'Category', 'Address', 'Phone', 'Website', 'Email', 'Rating', 'Reviews', 'Scraped At'],
  'google-search': ['Position', 'Title', 'Domain', 'URL', 'Description', 'Scraped At'],
  'yellow-pages':  ['Name', 'Category', 'Address', 'Phone', 'Website', 'Scraped At'],
  'email-extractor': ['Domain', 'Emails', 'Count', 'Scraped At'],
};

const TOOL_FIELDS = {
  maps:            l => [l.name, l.category, l.address, l.phone, l.website, l.email, l.rating, l.reviews, l.scrapedAt],
  'google-search': l => [l.position, l.title, l.domain, l.url, l.description, l.scrapedAt],
  'yellow-pages':  l => [l.name, l.category, l.address, l.phone, l.website, l.scrapedAt],
  'email-extractor': l => [l.domain, l.emails, l.count, l.scrapedAt],
};

app.post('/api/export/excel', (req, res) => {
  try {
    const { leads = [], keyword = 'leads', tool = 'maps' } = req.body;
    const headers  = TOOL_HEADERS[tool] || TOOL_HEADERS.maps;
    const getFields = TOOL_FIELDS[tool]  || TOOL_FIELDS.maps;
    const rows     = leads.map(l => getFields(l).map(v => v ?? ''));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!cols'] = headers.map(() => ({ wch: 25 }));
    XLSX.utils.book_append_sheet(wb, ws, 'Leads');

    const buf      = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const safeName = keyword.replace(/[^a-z0-9]/gi, '_').substring(0, 30);
    const date     = new Date().toISOString().split('T')[0];

    res.setHeader('Content-Disposition', `attachment; filename="leads_${safeName}_${date}.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🎯  Leads Scraper  →  http://localhost:${PORT}\n`);
});
