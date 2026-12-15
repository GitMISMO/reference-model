/* Reference Model Explorer checks: npm test. They run against the page in PREVIEW mode (the small made-up model in
   preview-model.json), so nothing real is read, saved or sent. GitHub runs them on every upload
   (.github/workflows/checks.yml) and publishes the site only when they all pass. node tests/run.js <name> runs one. */
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
const only = process.argv[2];
const results = [];
async function check(name, fn) { if (only && !name.toLowerCase().includes(only.toLowerCase())) return; try { await fn(); results.push([name, true]); console.log('PASS', name); } catch (e) { results.push([name, false, e.message]); console.log('FAIL', name, '\n   ', e.message); } }
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function assert(c, msg) { if (!c) throw new Error(msg); }
const SCRIPTS = ['rm.js', 'rail.js'];

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
  const s = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => s.listen(0, () => r(s)));
}

(async () => {
  await check('Every script parses', () => { for (const f of SCRIPTS) new Function(read(f)); });
  await check('No tokens, keys or passwords', () => {
    const bad = /(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|password\s*[:=]\s*['"][^'"]{4,})/;
    for (const f of fs.readdirSync(ROOT).filter(f => /\.(js|html|css|json|md|py)$/.test(f))) assert(!bad.test(read(f)), f + ' looks like it has a secret in it');
  });
  await check('No model data in this public repository', () => {
    const pm = JSON.parse(read('preview-model.json'));
    assert(pm.built === 'preview', 'preview-model.json must be the made-up preview (built: "preview")');
    assert(pm.def.every(d => /^Preview text/.test(d)), 'preview-model.json has a real definition in it');
    assert(!fs.existsSync(path.join(ROOT, 'model.json')), 'model.json belongs in the private data repository');
    const rmjs = read('rm.js');   /* Dec 15, 2026: the model is read in parts, each checked against the index's built stamp */
    assert(/readFile\('model\/model-index\.json'\)/.test(rmjs) && /'model\/model-'\+\(i\+1\)\+'\.json'/.test(rmjs) && /p\.built!==ix\.built/.test(rmjs), 'rm.js must read the model from model-index.json and its parts, checking each part\'s built stamp');
  });
  await check('Storage keys namespaced, no localStorage.clear()', () => {
    const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, '');
    const js = strip(read('rm.js'));
    assert(!/localStorage\.clear\(/.test(js + strip(read('rail.js'))), 'localStorage.clear() would wipe other tools');
    const raw = (js.match(/localStorage\.setItem\(([^,]+),/g) || []).filter(m => !/LSK\(/.test(m));
    assert(!raw.length, 'storage keys must go through LSK(): ' + raw.join(' '));
  });
  await check('Built page matches its source', () => {
    const src = read('index.src.html'), out = read('index.html');
    const v = (out.match(/rm\.js\?v=([0-9a-f]{8})/) || [])[1]; assert(v, 'index.html has no version: run python3 build.py');
    const b = (out.match(/window\.MP_BUILD = '([^']*)'/) || [])[1];
    assert(src.replace(/__V__/g, v).replace('__BUILD__', b) === out, 'index.html is out of date: run python3 build.py');
  });
  await check('No pill-shaped buttons or tags', () => {
    for (const f of ['rm.css', 'shell.css']) { const m = read(f).match(/border-radius:\s*(\d+)px/g) || []; m.forEach(x => assert(+x.match(/\d+/)[0] <= 12, f + ': ' + x + ' (12px at most; circles use 50%)')); }
  });

  const { chromium } = require('playwright');
  const srv = await serve(); const base = 'http://localhost:' + srv.address().port + '/index.html';
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const VIEWS = ['picture', 'explore', 'find', 'reads', 'releases', 'draft', 'inside', 'built-on', 'proposals', 'health', 'help'];
  async function open(theme, w) {
    const pg = await browser.newPage({ viewport: { width: w || 1400, height: 950 } }); const errs = [];
    pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await pg.addInitScript(t => { try { localStorage.setItem('mismo.portal.theme', t); } catch (e) {} }, theme);
    await pg.goto(base); await pg.waitForFunction(() => window.__rm && !document.getElementById('load'), null, { timeout: 30000 });
    return { pg, errs };
  }
  for (const theme of ['light', 'dark']) await check('Every page opens (' + theme + ')', async () => {
    const { pg, errs } = await open(theme);
    for (const v of VIEWS) { await pg.click(`[data-hq="${v}"]`); await pg.waitForTimeout(500); assert(await pg.isVisible('#v-' + v), v + ' did not show'); }
    assert(!errs.length, errs.join(' | ')); await pg.close();
  });
  await check('Fits a phone (no sideways scroll)', async () => {
    const { pg, errs } = await open('light', 390);
    for (const v of VIEWS) { await pg.evaluate(v => window.go(v), v); await pg.waitForTimeout(400); const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(o <= 1, v + ' is ' + o + 'px wider than the phone'); }
    assert(!errs.length, errs.join(' | ')); await pg.close();
  });
  await check('Explorer: step in, step out, change release', async () => {
    const { pg } = await open('light');
    await pg.click('[data-hq="explore"]'); await pg.waitForTimeout(800);
    await pg.waitForTimeout(900); await pg.$eval('#orb .nd[aria-label^="DEAL_SETS,"]', e => e.dispatchEvent(new MouseEvent('click', { bubbles: true }))); await pg.waitForTimeout(400);
    assert((await pg.textContent('#crumbs')).includes('DEAL_SETS'), 'clicking DEAL_SETS did not step inside it');
    await pg.$eval('#orb .core', e => e.dispatchEvent(new MouseEvent('click', { bubbles: true }))); await pg.waitForTimeout(300);
    assert(!(await pg.textContent('#crumbs')).includes('DEAL_SETS'), 'clicking the center did not step back');
    await pg.click('[data-vb="0"]'); await pg.waitForTimeout(400);
    assert((await pg.textContent('#ek')).includes('3.0'), 'the 3.0 release did not show');
    await pg.close();
  });
  await check('Search finds a data point', async () => {
    const { pg } = await open('light');
    await pg.fill('#rail-q', 'NoteAmount'); await pg.waitForTimeout(400);
    assert((await pg.textContent('#rail-hits')).includes('NoteAmount'), 'the menu search did not find NoteAmount');
    await pg.close();
  });
  await check('Proposals: draft, check, save, withdraw, bring back', async () => {
    const { pg, errs } = await open('light');
    await pg.click('[data-hq="proposals"]'); await pg.waitForTimeout(400);
    await pg.fill('#pName', 'NoteAmount'); await pg.waitForTimeout(200);
    assert((await pg.textContent('#pChecks')).includes('already in the model'), 'an existing name was not caught');
    await pg.fill('#pName', 'PreviewTestFeeAmount'); await pg.fill('#pCont', 'TERMS_OF_LOAN');
    await pg.fill('#pDef', 'The dollar amount of a made-up fee used only by the automatic checks.'); await pg.fill('#pWhy', 'Testing the page.');
    await pg.waitForTimeout(200); assert(await pg.isEnabled('#pSave'), 'Save stayed off for a proposal that passes');
    await pg.click('#pSave'); await pg.waitForTimeout(500);
    assert((await pg.textContent('#pList')).includes('PreviewTestFeeAmount'), 'the saved proposal is not listed');
    await pg.click('#pList [data-pid]'); await pg.waitForTimeout(400);
    assert(await pg.isVisible('#rpane.open'), 'the proposal did not open in the right-hand panel');
    await pg.click('#rDel'); await pg.click('.rdlg [data-y]'); await pg.waitForTimeout(400);
    await pg.click('[data-pf="gone"]'); await pg.waitForTimeout(200);
    await pg.click('#pList [data-pid]'); await pg.waitForTimeout(300); await pg.click('#rBack'); await pg.waitForTimeout(300);
    assert(!(await pg.textContent('#pFil')).includes('Withdrawn'), 'bringing it back did not work');
    assert(!errs.length, errs.join(' | ')); await pg.close();
  });
  await check('System Health shows storage and the model', async () => {
    const { pg } = await open('light'); await pg.click('[data-hq="health"]'); await pg.waitForTimeout(300);
    const t = await pg.textContent('#hlist'); assert(/Proposals Storage/.test(t) && /Model Size/.test(t) && /The Model/.test(t), 'a System Health line is missing');
    await pg.close();
  });
  await check('Links inside pages open their page (Big Picture links included)', async () => {
    const { pg } = await open('light');
    for (const [t, want] of [['Open the Explorer', 'v-explore'], ['Search Data Points', 'v-find'], ['Learn the Grammar', 'v-reads']]) {
      await pg.evaluate(() => window.go('picture')); await pg.waitForTimeout(300);
      await pg.getByText(t).scrollIntoViewIfNeeded(); await pg.getByText(t).click(); await pg.waitForTimeout(300);
      const v = await pg.evaluate(() => document.querySelector('.view:not([hidden])').id); assert(v === want, '"' + t + '" opened ' + v);
    }
    const bad = await pg.evaluate(() => [...document.querySelectorAll('#app a[href]')].filter(a => { const h = a.getAttribute('href'); return h.startsWith('#') ? !(document.getElementById(h.slice(1)) || ['picture','explore','find','reads','releases','draft','inside','built-on','proposals','health','help'].includes(h.slice(1))) : (/^https?:/.test(h) && a.target !== '_blank') }).map(a => a.getAttribute('href')));
    assert(!bad.length, 'links that go nowhere or leave the app: ' + bad.join(', '));
    await pg.close();
  });
  await check('The map center: at the top it points to the branches; inside, it steps back; no pale band on dark pages', async () => {
    const { pg } = await open('light'); await pg.evaluate(() => window.go('explore')); await pg.waitForTimeout(900);
    await pg.$eval('#orb .nd.core', e => e.dispatchEvent(new MouseEvent('click', { bubbles: true }))); await pg.waitForTimeout(200);
    assert(await pg.evaluate(() => document.querySelector('#orb').classList.contains('nudge')), 'clicking the center at the top shows nothing');
    assert(await pg.evaluate(() => document.querySelector('#app').classList.contains('ondark')), 'the footnote under Explore is not dark');
    await pg.close();
  });
  await check('What it adds: pick a place, open a data point in Find', async () => {
    const { pg } = await open('light'); await pg.evaluate(() => window.go('draft')); await pg.waitForTimeout(400);
    const n = await pg.$$eval('#dgrow [data-an]', x => x.length); assert(n > 0, 'no places listed');
    await pg.click('#dgrow [data-an] >> nth=' + (n - 1)); await pg.waitForTimeout(300);
    const want = await pg.$eval('#ddet [data-fd]', e => e.textContent); await pg.click('#ddet [data-fd]'); await pg.waitForTimeout(300);
    const got = await pg.textContent('#fdet h2'); assert(got === want, 'clicked ' + want + ' but Find shows ' + got);
    await pg.close();
  });
  await check('Hovering a branch on the map keeps the map dark (no white flash)', async () => {
    const { pg } = await open('light'); await pg.evaluate(() => window.go('explore')); await pg.waitForTimeout(900);
    const r = await pg.evaluate(() => { const svg = document.querySelector('#orb'); const before = getComputedStyle(svg).backgroundColor; const n = svg.querySelector('.nd:not(.core):not([data-p])');
      n.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); const after = getComputedStyle(svg).backgroundColor, hl = svg.classList.contains('hl'), pad = getComputedStyle(svg).paddingLeft; return { before, after, hl, pad } });
    assert(r.hl, 'hovering a branch did not highlight it');
    assert(r.after === r.before && r.pad === '0px', 'the map changes look on hover: background ' + r.before + ' -> ' + r.after + ', padding ' + r.pad);
    await pg.close();
  });
  await check('Only MISMO and MBA staff can open it', async () => {
    const { pg } = await open('light');
    const r = await pg.evaluate(() => ['a@mismo.org', 'B@MBA.ORG', 'x@gmail.com', 'x@mismo.org.evil.com', 'mismo.org@x.com', ''].map(e => window.__rmIsStaff(e)));
    assert(JSON.stringify(r) === '[true,true,false,false,false,false]', 'staff check wrong: ' + r);
    await pg.close();
  });
  await browser.close(); srv.close();
  const failed = results.filter(r => !r[1]);
  console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})();
