let isRunning = false;

function injectControlPanel() {
  if (document.getElementById('auto-applier-bar')) return;

  const bar = document.createElement('div');
  bar.id = 'auto-applier-bar';
  bar.style.cssText = 'position:fixed;top:70px;right:20px;z-index:999999;background:#161b22;border:1px solid #30363d;padding:12px 16px;border-radius:8px;color:white;box-shadow:0 4px 16px rgba(0,0,0,0.6);display:flex;align-items:center;gap:12px;font-family:sans-serif;font-size:13px;';
  
  bar.innerHTML = `
    <span id="auto-status" style="color:#7ee787;font-weight:bold;">Ready</span>
    <button id="start-auto-btn" style="background:#238636;color:white;border:none;padding:6px 14px;border-radius:4px;cursor:pointer;font-weight:bold;">Start Auto-Apply</button>
  `;

  document.body.appendChild(bar);

  document.getElementById('start-auto-btn').addEventListener('click', () => {
    if (isMichaelPage()) { mpToggle(); return; }
    if (typeof isIndeed === 'function' && isIndeed()) { indToggle(); return; }
    if (typeof isNaukri === 'function' && isNaukri()) { nkToggle(); return; }
    isRunning = !isRunning;
    const btn = document.getElementById('start-auto-btn');
    const status = document.getElementById('auto-status');

    if (isRunning) {
      btn.innerText = "Stop Auto-Apply";
      btn.style.background = "#da3633";
      status.innerText = "Scanning page...";
      routeAutomation();
    } else {
      btn.innerText = "Start Auto-Apply";
      btn.style.background = "#238636";
      status.innerText = "Stopped";
    }
  });
}

function setNativeInputValue(input, value) {
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set || Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
  input.focus && input.focus();
  if (valueSetter) valueSetter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('blur', { bubbles: false }));
  input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}

async function routeAutomation() {
  const host = window.location.hostname;

  if (host.includes('naukri.com')) {
    await runNaukriAutomation();
  } else if (host.includes('shine.com')) {
    await runShineAutomation();
  } else if (host.includes('linkedin.com')) {
    await runLinkedInAutomation();
  }
}

// ---------------- UNIVERSAL NAUKRI AUTOMATION ----------------
async function runNaukriAutomation() {
  // Method 1: Target links pointing to job listing details
  let links = Array.from(document.querySelectorAll('a[href*="job-listings"], a.title, a.job-title'));

  // Method 2: Dynamic fallback - scan all links on page if specific selectors return nothing
  if (links.length === 0) {
    links = Array.from(document.querySelectorAll('a')).filter(a => {
      const href = a.getAttribute('href') || '';
      return href.includes('/job-listings-') || href.includes('-jobs-in-');
    });
  }

  // Deduplicate links based on URL to prevent clicking the same job multiple times
  const uniqueJobLinks = [];
  const seenUrls = new Set();

  for (let link of links) {
    const url = link.href;
    if (url && !seenUrls.has(url) && link.innerText.trim().length > 3) {
      seenUrls.add(url);
      uniqueJobLinks.push(link);
    }
  }

  if (uniqueJobLinks.length === 0) {
    document.getElementById('auto-status').innerText = "No job links detected on this page.";
    isRunning = false;
    document.getElementById('start-auto-btn').innerText = "Start Auto-Apply";
    document.getElementById('start-auto-btn').style.background = "#238636";
    return;
  }

  document.getElementById('auto-status').innerText = `Found ${uniqueJobLinks.length} jobs. Applying...`;

  for (let i = 0; i < uniqueJobLinks.length; i++) {
    if (!isRunning) break;

    const link = uniqueJobLinks[i];
    const parentContainer = link.closest('article') || link.closest('div[class*="tuple"]') || link.closest('div[class*="job"]') || link.parentElement;

    if (parentContainer) {
      parentContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      link.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    await new Promise(r => setTimeout(r, 1200));

    // Check if there is an explicit Apply button right on the card container
    const inlineApplyBtn = parentContainer ? parentContainer.querySelector('button, .apply-button, [class*="apply"]') : null;
    
    if (inlineApplyBtn && inlineApplyBtn.innerText.toLowerCase().includes('apply')) {
      document.getElementById('auto-status').innerText = `[${i+1}/${uniqueJobLinks.length}] Direct Apply...`;
      inlineApplyBtn.click();
      await new Promise(r => setTimeout(r, 2500));
    } else {
      // Click title to open side panel / drawer or new tab view
      document.getElementById('auto-status').innerText = `[${i+1}/${uniqueJobLinks.length}] Opening job...`;
      link.click();
      await new Promise(r => setTimeout(r, 3000));

      // Attempt to locate apply button inside opened detail panel
      const detailApplyBtn = Array.from(document.querySelectorAll('button, a')).find(el => {
        const txt = el.innerText.trim().toLowerCase();
        return (txt === 'apply' || txt === 'apply on company site' || txt.includes('easy apply')) && el.offsetParent !== null;
      });

      if (detailApplyBtn) {
        document.getElementById('auto-status').innerText = `[${i+1}/${uniqueJobLinks.length}] Submitting application...`;
        detailApplyBtn.click();
        await new Promise(r => setTimeout(r, 2500));
      }
    }
  }

  document.getElementById('auto-status').innerText = "All jobs processed on page!";
  isRunning = false;
  document.getElementById('start-auto-btn').innerText = "Start Auto-Apply";
  document.getElementById('start-auto-btn').style.background = "#238636";
}

// ---------------- SHINE AUTOMATION ----------------
async function runShineAutomation() {
  const applyBtns = Array.from(document.querySelectorAll('button, a')).filter(el => el.innerText.trim().toLowerCase().includes('apply now'));

  if (applyBtns.length === 0) {
    document.getElementById('auto-status').innerText = "No Shine jobs found.";
    return;
  }

  for (let btn of applyBtns) {
    if (!isRunning) break;
    btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('auto-status').innerText = "Applying on Shine...";
    btn.click();
    await new Promise(r => setTimeout(r, 2500));
  }
  document.getElementById('auto-status').innerText = "Shine Page Finished!";
}

// ---------------- LINKEDIN AUTOMATION ----------------
async function runLinkedInAutomation() {
  const profile = await new Promise(resolve => chrome.storage.local.get(null, resolve));
  const jobCards = Array.from(document.querySelectorAll('.job-card-container, .jobs-search-results__list-item'));

  for (let card of jobCards) {
    if (!isRunning) break;
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.click();
    await new Promise(r => setTimeout(r, 2000));

    const easyApplyBtn = document.querySelector('.jobs-apply-button--top-card button, .jobs-apply-button');
    if (easyApplyBtn && easyApplyBtn.innerText.includes("Easy Apply")) {
      document.getElementById('auto-status').innerText = "Applying on LinkedIn...";
      easyApplyBtn.click();
      await new Promise(r => setTimeout(r, 2500));
      await handleLinkedInModal(profile);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  document.getElementById('auto-status').innerText = "LinkedIn Page Finished!";
}

async function handleLinkedInModal(profile) {
  const modal = document.querySelector('.jobs-easy-apply-modal');
  if (!modal) return;

  const inputs = modal.querySelectorAll('input[type="text"], textarea');
  for (let input of inputs) {
    if (!input.value) {
      const label = input.closest('div')?.querySelector('label')?.innerText || "";
      const response = await chrome.runtime.sendMessage({ action: "answer_question", question: label, profile });
      if (response && response.answer) {
        setNativeInputValue(input, response.answer);
        if (label.toLowerCase().includes("city") || label.toLowerCase().includes("location")) {
          await new Promise(r => setTimeout(r, 800));
          const suggestion = document.querySelector('.search-basic-typeahead__search-result-list-item, [role="option"]');
          if (suggestion) suggestion.click();
        }
      }
    }
  }

  await new Promise(r => setTimeout(r, 1000));
  const submitBtn = modal.querySelector('button[aria-label*="Submit"]');
  const nextBtn = modal.querySelector('button[aria-label*="Continue"], button[aria-label*="Next"]');

  if (submitBtn) {
    submitBtn.click();
    await new Promise(r => setTimeout(r, 1500));
    const closeBtn = modal.querySelector('button[aria-label*="Dismiss"]');
    if (closeBtn) closeBtn.click();
  } else if (nextBtn) {
    nextBtn.click();
    await new Promise(r => setTimeout(r, 1500));
    return handleLinkedInModal(profile);
  }
}


// ================= MICHAEL PAGE (michaelpage.co.in) =================
// Flow:  /jobs listing  ->  each /job-detail/ page  ->  click Apply  ->  fill form  ->  submit  ->  next job
// Progress is kept in chrome.storage.local so it survives page navigations.
const MP_MAX_JOBS = 15; // jobs per run (keeps activity human-sized)

function isMichaelPage() { return window.location.hostname.includes('michaelpage.co.in'); }
const mpSleep = (ms) => new Promise(r => setTimeout(r, ms));
// STOP FLAG: Stop sets autoStopAt, Start sets autoStartAt. A loop that still holds an older copy of the state can overwrite
// "running:false" with "running:true" (that was why Stop kept applying) - but it can never overwrite this flag.
const autoIsStopped = (r) => (r.autoStopAt || 0) > (r.autoStartAt || 0);
const autoStopped = () => new Promise(res => chrome.storage.local.get(['autoStopAt', 'autoStartAt'], r => res(autoIsStopped(r))));
const autoMarkStop = () => new Promise(res => chrome.storage.local.get(['autoStartAt'], r => chrome.storage.local.set({ autoStopAt: Math.max(Date.now(), (r.autoStartAt || 0) + 1) }, res)));
const autoMarkStart = () => new Promise(res => chrome.storage.local.get(['autoStopAt'], r => chrome.storage.local.set({ autoStartAt: Math.max(Date.now(), (r.autoStopAt || 0) + 1) }, res)));
async function mpGoto(url) {                         // navigate only if Stop has not been pressed
  if (await autoStopped()) { mpButton(false); mpStatus('Stopped'); return; }
  window.location.href = url;
}
const mpGet = () => new Promise(res => chrome.storage.local.get(['mpState', 'autoStopAt', 'autoStartAt'], r => { const s = r.mpState || null; res(s && autoIsStopped(r) ? { ...s, running: false } : s); }));
const mpSet = (s) => new Promise(res => chrome.storage.local.set({ mpState: s }, res));

function mpStatus(text) {
  const el = document.getElementById('auto-status');
  if (el) el.innerText = text;
}
function mpButton(running) {
  const btn = document.getElementById('start-auto-btn');
  if (!btn) return;
  btn.innerText = running ? 'Stop Auto-Apply' : 'Start Auto-Apply';
  btn.style.background = running ? '#da3633' : '#238636';
}
function mpVisible(el) { return !!(el && (el.offsetParent !== null || el.getClientRects().length)); }
function mpText(el) { return ((el.innerText || el.value || el.textContent || '') + '').trim().toLowerCase(); }

// ---------- JOB TITLE FILTER (only apply to jobs whose title matches what you searched for) ----------
const MP_SCAN_PAGES = 5;   // extra result pages scanned (in the background) to find enough matching jobs
async function mpGetFilter() {
  const p = await new Promise(r => chrome.storage.local.get(['jobTitle', 'titleFilter', 'excludeWords'], r));
  const split = v => (v || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
  let include = split(p.titleFilter);
  if (!include.length && p.jobTitle) include = [p.jobTitle];
  const exclude = p.excludeWords === undefined ? ['presales', 'pre-sales', 'sales'] : split(p.excludeWords);
  return { include, exclude };
}
const mpTokenRe = tok => tok === 'it' ? /\b(it|information technology)\b/ : new RegExp('\\b' + mpEsc(tok) + '\\b');
function mpPhraseIn(phrase, hay) { return mpNorm(phrase).split(' ').filter(Boolean).every(t => mpTokenRe(t).test(hay)); }
function mpJobSlug(url) { try { return decodeURIComponent((url.split('/job-detail/')[1] || '').split('/')[0]).replace(/[-_]+/g, ' '); } catch (e) { return ''; } }
function mpJobMatches(job, f) {
  const title = ' ' + mpNorm(job.title) + ' ', slug = ' ' + mpNorm(mpJobSlug(job.url)) + ' ', both = title + slug;
  if (f.exclude.some(x => { const n = mpNorm(x); return n && new RegExp('\\b' + mpEsc(n).replace(/ /g, '\\s+') + '\\b').test(both); })) return false;
  if (!f.include.length) return true;
  return f.include.some(ph => mpPhraseIn(ph, title) || mpPhraseIn(ph, slug));   // title text OR the job URL slug (which is built from the title)
}
function mpCollectJobs(root, base) {
  const byUrl = new Map();
  root.querySelectorAll('a[href*="/job-detail/"]').forEach(a => {
    let url; try { url = new URL(a.getAttribute('href'), base).href.split('#')[0]; } catch (e) { return; }
    const t = ((a.innerText || a.textContent || '') + '').trim().replace(/\s+/g, ' ');
    const good = t && !/^(view job|save job|apply|read more|more|details)\b/i.test(t) ? t : '';
    const cur = byUrl.get(url) || { url, title: '' };
    if (good.length > cur.title.length) cur.title = good;
    byUrl.set(url, cur);
  });
  return Array.from(byUrl.values());
}
async function mpBuildQueue() {
  const f = await mpGetFilter();
  const seen = new Set(); const queue = []; let rejected = 0;
  const add = jobs => jobs.forEach(j => { if (seen.has(j.url)) return; seen.add(j.url); if (mpJobMatches(j, f)) queue.push(j.url); else rejected++; });
  add(mpCollectJobs(document, window.location.href));
  if (queue.length < MP_MAX_JOBS) {                 // look at the next result pages too
    const u = new URL(window.location.href);
    const first = parseInt(u.searchParams.get('page') || '0', 10) || 0;
    for (let i = 1; i <= MP_SCAN_PAGES && queue.length < MP_MAX_JOBS; i++) {
      mpStatus(`Scanning result page ${first + i + 1} for "${f.include.join(' / ')}" (${queue.length} matches so far)...`);
      try {
        u.searchParams.set('page', String(first + i));
        const html = await (await fetch(u.href, { credentials: 'same-origin' })).text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const jobs = mpCollectJobs(doc, u.href);
        if (!jobs.length) break;
        add(jobs);
      } catch (e) { break; }
      await mpSleep(600);
    }
  }
  return { queue: queue.slice(0, MP_MAX_JOBS), rejected, filter: f };
}

async function mpToggle() {
  const st = await mpGet();
  if (st && st.running) {
    await autoMarkStop();
    await mpSet({ ...st, running: false });
    mpButton(false);
    mpStatus('Stopped');
    return;
  }
  // START
  await autoMarkStart();
  const path = window.location.pathname;
  const isDetail = path.includes('/job-detail/');
  const isApplyPage = path.includes('/job-apply');
  if (isApplyPage) {            // already on the application form: just continue from here
    await mpSet({ running: true, queue: [window.location.href], idx: 0, stage: 'form', formStep: 0, noBtn: 0, listUrl: 'https://www.michaelpage.co.in/jobs', applied: 0, skipped: 0 });
    mpButton(true);
    mpStatus('Continuing application on this page...');
    mpRunStep();
    return;
  }
  let queue = [];
  if (isDetail) {
    queue = [window.location.href];
  } else {
    mpStatus('Filtering jobs by title...');
    const built = await mpBuildQueue();
    queue = built.queue;
    if (queue.length === 0) {
      mpStatus(`No job titles matched "${built.filter.include.join(' / ')}" (skipped ${built.rejected}). Widen "Job title must contain" in the popup.`);
      return;
    }
    mpStatus(`${queue.length} matching job(s), ${built.rejected} skipped (title mismatch / excluded).`);
    await mpSleep(1200);
  }
  if (queue.length === 0) {
    mpStatus('No jobs found. Open michaelpage.co.in/jobs first.');
    return;
  }
  await mpSet({ running: true, queue, idx: 0, stage: 'detail', formStep: 0, noBtn: 0, listUrl: isDetail ? 'https://www.michaelpage.co.in/jobs' : window.location.href, applied: 0, skipped: 0 });
  mpButton(true);
  mpStatus(`Found ${queue.length} job(s). Starting...`);
  if (isDetail) { mpResume(); } else { await mpGoto(queue[0]); }
}

async function mpNext(st, result) {
  st = { ...st };
  if (result === 'applied') st.applied++; else st.skipped++;
  st.idx++;
  st.stage = 'detail';
  if (st.idx >= st.queue.length) {
    st.running = false;
    await mpSet(st);
    mpButton(false);
    mpStatus(`Done: ${st.applied} applied, ${st.skipped} skipped.`);
    await mpSleep(1500);
    if (!window.location.pathname.includes('/job-apply') && !window.location.href.startsWith(st.listUrl)) await mpGoto(st.listUrl);
    return;
  }
  await mpSet(st);
  mpStatus(`[${st.idx + 1}/${st.queue.length}] Next job...`);
  await mpSleep(1500 + Math.random() * 1500);
  await mpGoto(st.queue[st.idx]);
}

function mpNeedsLogin() {
  if (/\/(mypage|login|sign-?in)/i.test(window.location.pathname) && document.querySelector('input[type="password"]')) return true;
  return false;
}

function mpFindApplyControl() {
  const els = Array.from(document.querySelectorAll('a, button, input[type="submit"], input[type="button"]')).filter(mpVisible);
  // 1) exact text match
  let hit = els.find(el => /^(apply( now| for this job| for job)?|quick apply|easy apply)$/.test(mpText(el)));
  if (hit) return hit;
  // 2) link to an apply page
  hit = els.find(el => el.tagName === 'A' && /\/apply|job-apply|apply-job/i.test(el.getAttribute('href') || '') && !/recruitment-jobs/.test(el.getAttribute('href')));
  if (hit) return hit;
  // 3) text starts with apply
  return els.find(el => /^apply\b/.test(mpText(el)) && mpText(el).length < 30) || null;
}

function mpLabel(el) {
  const parts = [];
  if (el.id) { const l = document.querySelector(`label[for="${el.id.replace(/"/g, '\\"')}"]`); if (l) parts.push(l.innerText || l.textContent); }
  const w = el.closest('label'); if (w) parts.push(w.innerText || w.textContent);
  ['aria-label', 'placeholder', 'name', 'id', 'autocomplete'].forEach(a => { const v = el.getAttribute(a); if (v) parts.push(v); });
  const g = el.closest('.form-item, .form-group, .form-wrapper, fieldset, [class*="form-item"], [class*="field"]');
  if (g) { const l = g.querySelector('label, legend'); if (l) parts.push(l.innerText || l.textContent); }
  return parts.join(' ').toLowerCase().replace(/[_\-]+/g, ' ');
}

function mpValueFor(label, p) {
  const name = (p.fullName || '').trim();
  const parts = name.split(/\s+/);
  const rules = [
    [/first ?name|given name|fname/, parts[0]],
    [/last ?name|family name|surname|lname/, parts.slice(1).join(' ')],
    [/full ?name|your name|^name\b/, name],
    [/e ?mail/, p.email],
    [/phone|mobile|contact (no|number)|tel\b/, p.phone],
    [/expected (ctc|salary|compensation|package)|desired (ctc|salary)|salary expectation/, p.expectedCtc],
    [/current (annual )?(ctc|salary|compensation|package)|present (ctc|salary)|annual salary/, p.currentCtc],
    [/expected (ctc|salary|compensation|package)|desired (ctc|salary)|salary expectation/, p.expectedCtc],
    [/notice/, p.notice],
    [/total (work )?experience|years of experience|how many years|\bexperience\b/, p.exp],
    [/city|location/, p.city]
  ];
  for (const [re, v] of rules) if (v && re.test(label)) return v;
  return null;
}

function mpFillForm(p) {
  let n = 0;
  document.querySelectorAll('input, textarea').forEach(el => {
    const t = (el.type || 'text').toLowerCase();
    if (['hidden', 'checkbox', 'radio', 'file', 'submit', 'button', 'password', 'search'].includes(t)) return;
    if (el.disabled || el.readOnly || mpIgnored(el) || !mpVisible(el) || (el.value && el.value.trim())) return;
    let v = t === 'email' ? p.email : t === 'tel' ? p.phone : null;
    if (!v) v = mpValueFor(mpLabel(el), p);
    if (!v) return;
    setNativeInputValue(el, v);
    el.style.outline = '2px solid #3b82f6';
    n++;
  });
  document.querySelectorAll('select').forEach(sel => {
    if (sel.disabled || mpIgnored(sel) || !mpVisible(sel)) return;
    // keep whatever the site/you already chose; only fill untouched placeholder selects
    const cur = sel.options[sel.selectedIndex];
    if (cur && cur.value && !/^(select|choose|please|--|-)/i.test(cur.text.trim())) return;
    const v = mpValueFor(mpLabel(sel), p);
    if (!v) return;
    const want = String(v).toLowerCase();
    let opt = Array.from(sel.options).find(o => o.text.toLowerCase().includes(want));
    if (!opt && /notice/.test(mpLabel(sel))) {            // "30 Days" -> "1 Month", "0/Immediate" -> "Immediate"
      const days = parseInt((want.match(/\d+/) || [0])[0], 10);
      const months = Math.max(1, Math.round(days / 30));
      opt = (days === 0 || /immediate/.test(want))
        ? Array.from(sel.options).find(o => /immediate/i.test(o.text))
        : Array.from(sel.options).find(o => new RegExp('^\\s*' + months + '\\s*month', 'i').test(o.text));
    }
    if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); sel.style.outline = '2px solid #3b82f6'; n++; }
  });
  return n;
}

// Elements we must never touch: site header/nav/footer and cookie banners
const MP_IGNORE = 'header, nav, footer, [role="navigation"], [role="banner"], [id*="cookie" i], [class*="cookie" i], [id*="onetrust" i], [class*="onetrust" i], [id*="consent-banner" i]';
function mpIgnored(el) { return !!el.closest(MP_IGNORE); }

// The whole page (buttons like Next / Apply Now live OUTSIDE the <form> on Michael Page)
function mpScope() { return document; }

const MP_BTN_SEL = 'button, input[type="submit"], input[type="button"], a.button, a.btn, a[role="button"], [role="button"], a[class*="btn"], a[class*="button"], div[class*="btn"], div[class*="button"], span[class*="btn"], span[class*="button"], a[href*="step"], a[href*="next"]';
function mpRealClick(el) {
  el.scrollIntoView({ block: 'center' });
  ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(t => el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })));
  el.click();
}
// Re-fire validation events on every filled field so the site enables Next / Apply Now
function mpRevalidate() {
  document.querySelectorAll('input, textarea, select').forEach(el => {
    const t = (el.type || 'text').toLowerCase();
    if (['hidden', 'checkbox', 'radio', 'file', 'submit', 'button'].includes(t) || mpIgnored(el) || !el.value) return;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: false }));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
}
function mpButtonTexts() {
  return Array.from(document.querySelectorAll(MP_BTN_SEL)).filter(el => mpVisible(el) && !mpIgnored(el))
    .map(el => mpText(el).slice(0, 18)).filter(Boolean).slice(0, 8).join(' | ');
}
function mpClickables(scope) {
  return Array.from(scope.querySelectorAll(MP_BTN_SEL))
    .filter(el => mpVisible(el) && !mpIgnored(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.classList.contains('disabled'));
}

// A Next/Continue button that exists but is disabled (form not valid yet)
function mpFindDisabledNext() {
  const deepD = mpDeepFind(/^(next( step)?|continue)$/, true);
  if (deepD && mpIsDisabledEl(deepD)) return deepD;
  return Array.from(document.querySelectorAll(MP_BTN_SEL))
    .find(el => mpVisible(el) && !mpIgnored(el) && /^(next( step)?|continue)\b/.test(mpText(el)) &&
      (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('disabled'))) || null;
}
function mpEmptyRequired() {
  const out = [];
  document.querySelectorAll('input, textarea, select').forEach(el => {
    const t = (el.type || 'text').toLowerCase();
    if (['hidden', 'submit', 'button', 'password', 'search'].includes(t) || mpIgnored(el)) return;
    const req = el.required || el.getAttribute('aria-required') === 'true';
    const empty = t === 'checkbox' || t === 'radio' ? !el.checked : !(el.value && el.value.trim());
    if (req && empty && (mpVisible(el) || t === 'checkbox')) out.push((mpLabel(el).split(' ')[0] || el.name || el.id || 'field'));
  });
  return out;
}

// Final action: Apply / Submit
function mpFindSubmit0(scope) {
  return mpClickables(scope || document).find(el => /^(submit( application)?|apply( now| for this job| for job)?|send( application)?|confirm|finish|complete)$/.test(mpText(el))) || null;
}
// Step action: Next / Continue
function mpFindNext0(scope) {
  return mpClickables(scope || document).find(el => /^(next( step)?|continue|proceed|save (&|and) continue|go to next step)$/.test(mpText(el)) || /^next\b/.test(mpText(el))) || null;
}


// ---------- DEEP, TEXT-BASED FINDERS (works for non-<button> elements, shadow DOM and same-origin iframes) ----------
function mpShadowOf(el) {
  try { if (el.shadowRoot) return el.shadowRoot; } catch (e) {}
  try { if (typeof chrome !== 'undefined' && chrome.dom && chrome.dom.openOrClosedShadowRoot) return chrome.dom.openOrClosedShadowRoot(el); } catch (e) {}
  return null;
}
function mpDeepElements(root, out) {
  root = root || document; out = out || [];
  root.querySelectorAll('*').forEach(el => {
    out.push(el);
    const sr = mpShadowOf(el);
    if (sr) mpDeepElements(sr, out);
    if (el.tagName === 'IFRAME') { try { if (el.contentDocument) mpDeepElements(el.contentDocument, out); } catch (e) {} }
  });
  return out;
}
function mpIsDisabledEl(el) {
  const c = el.closest && el.closest('button, a, [role="button"], input') || el;
  let pe = '';
  try { pe = (c.ownerDocument.defaultView || window).getComputedStyle(c).pointerEvents; } catch (e) {}
  return !!(c.disabled || c.getAttribute('aria-disabled') === 'true' || /(^|[\s_-])disabled([\s_-]|$)/i.test(c.className && c.className.toString ? c.className.toString() : '') || pe === 'none');
}
// Leaf-most visible elements whose whole text matches `re`; returns the clickable ancestor (or the element itself)
function mpDeepFind(re, includeDisabled, noIgnore) {
  const skip = new Set(['SCRIPT', 'STYLE', 'HTML', 'BODY', 'HEAD', 'NOSCRIPT', 'OPTION', 'SELECT']);
  const cands = mpDeepElements().filter(el => {
    if (skip.has(el.tagName) || !mpVisible(el) || (!noIgnore && mpIgnored(el)) || (el.closest && el.closest('#auto-applier-bar'))) return false;
    const t = ((el.innerText || el.textContent || el.value || '') + '').trim().toLowerCase().replace(/\s+/g, ' ');
    return t.length > 0 && t.length < 30 && re.test(t);
  });
  const leaves = cands.filter(c => !cands.some(o => o !== c && c.contains(o)));
  const mapped = leaves.map(el => (el.closest && el.closest('button, a, [role="button"], [onclick]')) || el);
  return mapped.find(el => includeDisabled || !mpIsDisabledEl(el)) || null;
}
const MP_RE_SUBMIT = /^(submit( application)?|apply( now| for this job| for job)?|send( application)?|confirm|finish|complete)$/;
const MP_RE_NEXT = /^(next( step)?|continue|proceed|save (&|and) continue|go to next step)$/;
function mpFindSubmit(scope) { return mpFindSubmit0(scope) || mpDeepFind(MP_RE_SUBMIT) || mpDeepFind(/^apply now$/, false, true); }
function mpFindNext(scope) { return mpFindNext0(scope) || mpDeepFind(MP_RE_NEXT) || mpDeepFind(MP_RE_NEXT, false, true); }
function mpDiag() {
  const all = mpDeepElements();
  const ifr = Array.from(document.querySelectorAll('iframe')).map(f => (f.src || 'inline').replace(/^https?:\/\//, '').slice(0, 25));
  const shadows = all.filter(e => mpShadowOf(e)).length;
  const custom = Array.from(new Set(all.filter(e => e.tagName.includes('-')).map(e => e.tagName.toLowerCase()))).slice(0, 4).join(',');
  const txt = el => ((el.innerText || el.textContent || el.value || '') + '').trim().toLowerCase().replace(/\s+/g, ' ');
  const hits = all.filter(el => !['SCRIPT', 'STYLE', 'HTML', 'BODY', 'HEAD'].includes(el.tagName) && /\bnext\b/.test(txt(el)) && txt(el).length < 40);
  const leaf = hits.filter(c => !hits.some(o => o !== c && c.contains(o))).slice(0, 3)
    .map(el => `${el.tagName.toLowerCase()}.${String(el.className || '').slice(0, 20)}[vis=${mpVisible(el)},ignored=${mpIgnored(el)},dis=${mpIsDisabledEl(el)}]`);
  return `els:${all.length}; iframes:${ifr.join(',') || 'none'}; shadow:${shadows}; custom:${custom || 'none'}; next-like:${leaf.join(' ; ') || 'NONE in DOM'}`;
}
// Text that belongs to ONE checkbox only (its own label / the smallest wrapper holding just that checkbox)
function mpCheckboxText(cb) {
  const parts = [];
  if (cb.id) { const l = document.querySelector(`label[for="${cb.id.replace(/"/g, '\\"')}"]`); if (l) parts.push(l.innerText || l.textContent || ''); }
  const w = cb.closest('label'); if (w) parts.push(w.innerText || w.textContent || '');
  ['aria-label', 'name', 'id'].forEach(a => { const v = cb.getAttribute(a); if (v) parts.push(v); });
  let node = cb.parentElement, best = null;
  while (node && node !== document.body) {            // climb while the wrapper still contains only this one checkbox
    if (node.querySelectorAll('input[type="checkbox"]').length > 1) break;
    best = node; node = node.parentElement;
  }
  if (best) parts.push(best.innerText || best.textContent || '');
  return parts.join(' ').toLowerCase();
}
function mpIsMarketing(cb) {
  const t = mpCheckboxText(cb);
  return /email me more jobs|more jobs like this|newsletter|job alerts? (by|via)|similar jobs/.test(t) && !/privacy|consent|terms and conditions|submitting your/.test(t);
}
function mpAllBoxes(scope) {
  return mpDeepElements().filter(el => el.tagName === 'INPUT' && el.type === 'checkbox' && !el.disabled && !mpIgnored(el));
}
// Privacy / consent: checkbox "IMPORTANT: By submitting your email address..."
function mpConsentBoxes(scope) {
  return mpAllBoxes(scope).filter(cb => !mpIsMarketing(cb) &&
    /agree|consent|terms|privacy|policy|important|submitting your|acknowledge|read and (accepted|understood)|declar/.test(mpCheckboxText(cb)));
}
function mpMarketingBoxes(scope) { return mpAllBoxes(scope).filter(mpIsMarketing); }

function mpSetChecked(cb, want) {
  if (cb.checked === want) return false;
  const lab = (cb.id && document.querySelector(`label[for="${cb.id.replace(/"/g, '\\"')}"]`)) || cb.closest('label');
  cb.scrollIntoView({ block: 'center' });
  cb.click();                                            // normal click (fires Angular/React handlers)
  if (cb.checked !== want && lab) lab.click();           // custom-styled checkbox
  if (cb.checked !== want) {                             // last resort
    cb.checked = want;
    cb.dispatchEvent(new Event('input', { bubbles: true }));
    cb.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return true;
}
function mpTickConsent(scope) {
  let n = 0;
  mpConsentBoxes(scope).forEach(cb => { if (mpSetChecked(cb, true)) n++; });
  mpMarketingBoxes(scope).forEach(cb => { if (mpSetChecked(cb, false)) n++; });   // "Email me more jobs like this" must stay UNticked
  return n;
}

function mpHasErrors(scope) {
  return !!Array.from(scope.querySelectorAll('[aria-invalid="true"], .error, .form-error, .is-invalid, .has-error, [class*="error-message"], [class*="invalid"]')).find(el => mpVisible(el) && (el.innerText || '').trim().length > 0);
}
function mpLooksSuccessful() {
  return /thank you|application (has been |was )?(submitted|received|sent)|successfully (applied|submitted)|you have applied|already applied/i.test(document.body.innerText || '');
}

async function mpRunStep() {
  let st = await mpGet();
  if (!st || !st.running) return;
  const total = st.queue.length;
  const tag = `[${st.idx + 1}/${total}]`;

  if (mpNeedsLogin()) {
    await mpSet({ ...st, running: false });
    mpButton(false);
    mpStatus('Please sign in to Michael Page (MyPage) first, then press Start.');
    return;
  }

  // Make sure we are on the right job; if not, go there.
  const current = st.queue[st.idx];
  const onDetail = window.location.pathname.includes('/job-detail/');

  if (st.stage === 'detail') {
    if (!onDetail || window.location.href.split('#')[0] !== current.split('#')[0]) {
      if (onDetail) { /* different detail URL variant */ } else { await mpGoto(current); return; }
    }
    mpStatus(`${tag} Looking for Apply button...`);
    await mpSleep(2500);
    const applyEl = mpFindApplyControl();
    if (!applyEl) { mpStatus(`${tag} No Apply button - skipping`); await mpSleep(1000); return mpNext(st, 'skipped'); }
    st.stage = 'form';
    st.stageAt = Date.now();
    await mpSet(st);
    applyEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await mpSleep(800);
    mpStatus(`${tag} Clicking Apply...`);
    applyEl.click();
    await mpSleep(3500);
    // If page navigated, the script restarts on the new page and resumes at stage 'form'. Otherwise continue here.
  }

  st = await mpGet();
  if (!st || !st.running) return;
  if (st.stage === 'form') await mpFormLoop();
}

// ================= REMEMBERED DROPDOWNS (learn once / typed in popup, reuse on every job) =================
// Answers live in chrome.storage.local -> mpDropdowns { "<field name>": "<option text>" }.
// Field name = the placeholder without "Select " ("Select Sub Industry" -> "sub industry"), or the label above the box.
const MP_PLACEHOLDER = /^(select|choose|please|--|-|pick)/i;
const mpNorm = t => (t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const mpEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mpTxt = el => ((el.innerText || el.textContent || el.value || '') + '').trim();
const mpFirstLine = t => (t || '').split('\n').map(x => x.trim()).filter(Boolean)[0] || '';
const mpPhKey = t => { const l = mpFirstLine(t); return (MP_PLACEHOLDER.test(l) && l.length < 45) ? mpNorm(l.replace(/^(select|choose|pick)\s+(an?\s+|the\s+)?/i, '')) : ''; };

function mpControlLabel(el) {                   // label for native <select>/role=combobox
  const doc = el.ownerDocument;
  let t = '';
  if (el.id) { try { const l = doc.querySelector(`label[for="${el.id.replace(/"/g, '\\"')}"]`); if (l) t = l.innerText || l.textContent || ''; } catch (e) {} }
  if (!t) t = el.getAttribute('aria-label') || '';
  if (!t) {
    const ctl = 'select, [role="combobox"], [aria-haspopup="listbox"], input, textarea';
    let node = el.parentElement, best = null;
    while (node && node !== doc.body) { if (node.querySelectorAll(ctl).length > 1) break; best = node; node = node.parentElement; }
    if (best) { t = mpTxt(best).split('\n').map(x => x.trim()).filter(Boolean).find(x => x.length < 100 && !MP_PLACEHOLDER.test(x) && !/required/i.test(x)) || ''; }
  }
  return mpNorm(t);
}
function mpLabelAbove(el) {                     // nearest short text before the control (works for any custom widget)
  const own = mpTxt(el);
  let node = el;
  for (let i = 0; i < 5 && node && node.parentElement && node.parentElement !== node.ownerDocument.body; i++) {
    let sib = node.previousElementSibling, n = 0;
    while (sib && n < 3) {
      const t = mpFirstLine(mpTxt(sib));
      if (t && t.length < 80 && !MP_PLACEHOLDER.test(t) && !/required/i.test(t) && t !== own) return mpNorm(t);
      sib = sib.previousElementSibling; n++;
    }
    node = node.parentElement;
  }
  return '';
}
function mpPlaceholderTriggers() {              // custom dropdowns that currently show "Select ..."
  const skip = new Set(['SCRIPT', 'STYLE', 'HTML', 'BODY', 'HEAD', 'OPTION', 'SELECT', 'OPTGROUP', 'NOSCRIPT']);
  const c = mpDeepElements().filter(el => {
    if (skip.has(el.tagName) || !mpVisible(el) || mpIgnored(el) || (el.closest && el.closest('select, #auto-applier-bar'))) return false;
    const t = mpTxt(el);
    return t.length < 45 && t.split('\n').filter(x => x.trim()).length === 1 && /^select\s+\S/i.test(t);
  });
  return c.filter(x => !c.some(o => o !== x && x.contains(o)));
}
function mpDropdownControls() {
  const out = [];
  mpDeepElements().forEach(el => {
    if (mpIgnored(el) || !mpVisible(el) || (el.closest && el.closest('#auto-applier-bar'))) return;
    if (el.tagName === 'SELECT') { if (!el.multiple) out.push({ el, kind: 'native' }); }
    else if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && el.matches && el.matches('[role="combobox"], [aria-haspopup="listbox"]')) out.push({ el, kind: 'custom' });
  });
  mpPlaceholderTriggers().forEach(el => { if (!out.some(o => o.el === el || o.el.contains(el) || el.contains(o.el))) out.push({ el, kind: 'custom' }); });
  return out;
}
function mpDropdownValue(c) {
  if (c.kind === 'native') {
    const o = c.el.options[c.el.selectedIndex]; const t = o ? o.text.trim() : '';
    return (!o || !o.value || MP_PLACEHOLDER.test(t)) ? '' : t;
  }
  const t = mpFirstLine(mpTxt(c.el));
  return (!t || MP_PLACEHOLDER.test(t)) ? '' : t;
}
function mpKeysFor(c) {
  const keys = [];
  if (c.kind === 'native') {
    const ph = Array.from(c.el.options).find(o => !o.value || MP_PLACEHOLDER.test(o.text.trim()));
    if (ph) { const k = mpPhKey(ph.text); if (k) keys.push(k); }
    const l = mpControlLabel(c.el); if (l) keys.push(l);
    const n = c.el.getAttribute('name') || c.el.id; if (n) keys.push('@' + n);
  } else {
    const k = mpPhKey(mpTxt(c.el));
    if (k) keys.push(k);
    else { const a = mpLabelAbove(c.el); if (a) keys.push(a); const l = mpControlLabel(c.el); if (l) keys.push(l); }
  }
  return Array.from(new Set(keys));
}
function mpCollectDropdowns() {                 // synchronous snapshot of what is currently selected
  const map = {};
  mpDropdownControls().forEach(c => { const v = mpDropdownValue(c); if (v) mpKeysFor(c).forEach(k => { map[k] = v; }); });
  return map;
}
async function mpSaveDropdowns(map) {
  if (!map || !Object.keys(map).length) return;
  const cur = await new Promise(r => chrome.storage.local.get(['mpDropdowns'], x => r(x.mpDropdowns || {})));
  chrome.storage.local.set({ mpDropdowns: { ...cur, ...map } });
}
function mpRequiredErrorShown() {
  return mpDeepElements().some(el => !['SCRIPT', 'STYLE', 'HTML', 'BODY'].includes(el.tagName) && mpVisible(el) &&
    /^this field is required\.?$/i.test(((el.innerText || el.textContent || '') + '').trim()));
}
function mpDeepFindAll(re, maxLen) {            // leaf-most visible elements whose whole text matches re
  const skip = new Set(['SCRIPT', 'STYLE', 'HTML', 'BODY', 'HEAD', 'NOSCRIPT', 'SELECT']);
  const c = mpDeepElements().filter(el => {
    if (skip.has(el.tagName) || !mpVisible(el) || (el.closest && el.closest('#auto-applier-bar'))) return false;
    const t = mpTxt(el).toLowerCase().replace(/\s+/g, ' ');
    return t.length > 0 && t.length < (maxLen || 60) && re.test(t);
  });
  return c.filter(x => !c.some(o => o !== x && x.contains(o)));
}
async function mpUnfilledReport() {
  const saved = await new Promise(r => chrome.storage.local.get(['mpDropdowns'], x => r(x.mpDropdowns || {})));
  return mpDropdownControls().filter(c => !mpDropdownValue(c)).map(c => {
    const keys = mpKeysFor(c); const hit = keys.find(k => saved[k]);
    return `${keys[0] || 'dropdown'} [${c.kind}${hit ? ', saved but could not select "' + saved[hit] + '"' : ', no saved answer'}]`;
  });
}
function mpUnfilledDropdowns() { return mpDropdownControls().filter(c => !mpDropdownValue(c)).map(c => mpKeysFor(c)[0] || 'dropdown'); }

async function mpFillDropdowns() {
  const saved = await new Promise(r => chrome.storage.local.get(['mpDropdowns'], x => r(x.mpDropdowns || {})));
  if (!Object.keys(saved).length) return 0;
  let total = 0;
  for (let pass = 0; pass < 6; pass++) {        // several passes: Sub Industry / Current Role only fill after their parent is set
    let did = 0, waiting = false;
    for (const c of mpDropdownControls()) {
      if (await autoStopped()) return total;
      if (mpDropdownValue(c)) continue;
      const key = mpKeysFor(c).find(k => saved[k]);
      if (!key) continue;
      const want = mpNorm(saved[key]);
      if (c.kind === 'native') {
        const opts = Array.from(c.el.options).filter(o => o.value && !MP_PLACEHOLDER.test(o.text.trim()));
        if (!opts.length) { waiting = true; continue; }          // options not loaded yet
        const opt = opts.find(o => mpNorm(o.text) === want) || opts.find(o => mpNorm(o.text).includes(want));
        if (!opt) continue;
        c.el.value = opt.value;
        ['input', 'change'].forEach(t => c.el.dispatchEvent(new Event(t, { bubbles: true })));
        c.el.dispatchEvent(new Event('blur', { bubbles: false }));
        c.el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      } else {                                                    // custom dropdown: open it, click the option by its text
        const wantTxt = saved[key].trim().toLowerCase().replace(/\s+/g, ' ');
        const pick = () => {
          const ok = o => !c.el.contains(o) && !o.contains(c.el);
          let cands = mpDeepFindAll(new RegExp('^' + mpEsc(wantTxt) + '$')).filter(ok);
          if (!cands.length) cands = mpDeepFindAll(new RegExp(mpEsc(wantTxt))).filter(ok);
          if (!cands.length) return null;
          const tb = c.el.getBoundingClientRect().bottom;
          cands.sort((x, y) => Math.abs(x.getBoundingClientRect().top - tb) - Math.abs(y.getBoundingClientRect().top - tb));   // nearest to this dropdown
          return cands[0];
        };
        mpRealClick(c.el);
        await mpSleep(800);
        let o = pick();
        if (!o && c.el.parentElement) { mpRealClick(c.el.parentElement); await mpSleep(800); o = pick(); }
        if (!o) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); waiting = true; await mpSleep(300); continue; }
        mpRealClick(o);
      }
      c.el.style.outline = '2px solid #3b82f6';
      did++; total++;
      await mpSleep(1100);                                        // let dependent dropdowns load
    }
    if (!did && !waiting) break;
    if (!did) await mpSleep(1500);
  }
  return total;
}

// Multi-step application: personal info -> Next -> privacy -> Apply
async function mpFormLoop() {
  const MAX_STEPS = 8;
  for (let guard = 0; guard < MAX_STEPS; guard++) {
    let st = await mpGet();
    if (!st || !st.running || st.stage !== 'form') return;
    const tag = `[${st.idx + 1}/${st.queue.length}]`;
    st.formStep = (st.formStep || 0);

    if (mpNeedsLogin()) {
      await mpSet({ ...st, running: false });
      mpButton(false);
      mpStatus('Please sign in to Michael Page (MyPage) first, then press Start.');
      return;
    }
    if (st.formStep >= MAX_STEPS) { mpStatus(`${tag} Too many steps - skipping`); return mpNext({ ...st, formStep: 0 }, 'skipped'); }

    // Wait for the form to appear / the next step to render
    let scope = document;
    for (let i = 0; i < 6; i++) { scope = mpScope(); if (scope !== document || mpFindSubmit(document) || mpFindNext(document)) break; await mpSleep(1000); }
    await mpSleep(800);

    const profile = await new Promise(r => chrome.storage.local.get(null, r));
    mpStatus(`${tag} Step ${st.formStep + 1}: filling details...`);
    scope = mpScope();
    const filled = mpFillForm(profile);
    mpStatus(`${tag} Step ${st.formStep + 1}: selecting remembered dropdowns...`);
    const ddFilled = await mpFillDropdowns();
    mpRevalidate();
    const ticked = mpTickConsent(scope);
    await mpSleep(1000);           // let the site enable the button after ticking
    scope = mpScope();

    // Which page is this?  Privacy/consent checkboxes present -> final page (Apply Now); otherwise personal info (Next).
    const isFinalPage = mpConsentBoxes(scope).length > 0;
    let submit = null, next = null;
    for (let w = 0; w < 6; w++) {               // wait up to ~6s for the site to enable the button
      mpRevalidate();
      if (isFinalPage) { mpTickConsent(document); submit = mpFindSubmit(document); }
      else { next = mpFindNext(document); if (!next) submit = mpFindSubmit(document); }
      if (submit || next) break;
      await mpSleep(1000);
    }

    if (submit) {                   // FINAL: Apply / Submit
      mpTickConsent(document); await mpSleep(500);   // consent ON, marketing OFF, just before applying
      mpStatus(`${tag} Clicking ${mpText(submit) || 'Apply'}...`);
      submit.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await mpSleep(600);
      const after = { ...st, formStep: 0, applied: st.applied + 1, idx: st.idx + 1, stage: 'detail' };
      if (after.idx >= after.queue.length) after.running = false;
      await mpSet(after);
      mpRealClick(submit);
      await mpSleep(3500);
      // Form rejected (required field empty)? Then it did NOT go through: undo the count and STOP on the page (no navigation, no "Leave site?").
      if (!mpLooksSuccessful() && (mpHasErrors(mpScope()) || mpRequiredErrorShown())) {
        const rep = await mpUnfilledReport();
        await mpSet({ ...(await mpGet()), applied: after.applied - 1, idx: st.idx, stage: 'form', running: false });
        mpButton(false);
        mpStatus(`${tag} NOT applied - form rejected. Empty: ${rep.join('; ') || 'see red fields'}. Fill them once (or type them in the popup) and press Start again.`);
        return;
      }
      const cur = await mpGet();
      if (cur && cur.running) {
        mpStatus(`${tag} Applied. Next job...`);
        await mpSleep(1000 + Math.random() * 1500);
        await mpGoto(cur.queue[cur.idx]);
      } else if (cur) {
        mpButton(false);
        mpStatus(`Done: ${cur.applied} applied, ${cur.skipped} skipped.`);
      }
      return;
    }

    if (next) {                     // STEP: Next / Continue
      mpStatus(`${tag} Clicking ${mpText(next)}...`);
      next.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await mpSleep(600);
      await mpSet({ ...st, formStep: st.formStep + 1, noBtn: 0 }); // persisted in case Next reloads the page
      mpRealClick(next);
      await mpSleep(2500);
      if (mpRequiredErrorShown()) {          // site refused to move on: stop here, no navigation, no 'Leave site?'
        const rep = await mpUnfilledReport();
        await mpSet({ ...(await mpGet()), running: false });
        mpButton(false);
        mpStatus(`${tag} Required fields empty${rep.length ? ': ' + rep.join('; ') : ''}. Pick them once yourself (or type them in the popup), then press Start again.`);
        return;
      }
      continue;                     // loop again for the next step (or the script restarts on a new page)
    }

    // "Choose Apply Method" style first step: pick a plain continue/upload option (never social logins)
    const method = mpClickables(scope).find(el => /^(continue|upload (my |your )?cv|apply with (my )?cv|apply manually|continue as guest)$/.test(mpText(el)));
    if (method) {
      mpStatus(`${tag} Choosing: ${mpText(method)}`);
      await mpSet({ ...st, formStep: st.formStep + 1 });
      method.click();
      await mpSleep(2500);
      continue;
    }

    // Next exists but is disabled -> the form is incomplete. Do NOT navigate away (that triggers "Leave site?"); stop and tell the user.
    if (mpFindDisabledNext()) {
      st.noBtn = (st.noBtn || 0) + 1;
      await mpSet(st);
      if (st.noBtn >= 8) {
        const missing = mpEmptyRequired();
        await mpSet({ ...st, running: false, noBtn: 0 });
        mpButton(false);
        mpStatus(`${tag} Next is disabled. Fill manually` + (missing.length ? ': ' + missing.join(', ') : ' (check email/last name/CV)') + ' - then press Start again.');
        return;
      }
      await mpSleep(1500);
      continue;
    }

    // Nothing clickable yet: wait a little and retry before giving up
    st.noBtn = (st.noBtn || 0) + 1;
    await mpSet(st);
    if (st.noBtn >= 3 && window.location.pathname.includes('/job-apply')) {
      await mpSet({ ...st, running: false, noBtn: 0 });
      mpButton(false);
      mpStatus(`${tag} Stopped: no Next/Apply Now found. Buttons: ${mpButtonTexts() || 'none'} || ${mpDiag()}`);
      return;
    }
    if (st.noBtn >= 3) {
      mpStatus(`${tag} No Next/Apply button found (filled ${filled}, ticked ${ticked}) - skipping`);
      await mpSleep(1500);
      return mpNext({ ...st, noBtn: 0, formStep: 0 }, 'skipped');
    }
    await mpSleep(1500);
  }
}

async function mpResume() {
  const st = await mpGet();
  if (st && st.running) {
    mpButton(true);
    mpStatus('Resuming...');
    mpRunStep();
  }
}

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'local' && ch.autoStopAt) { mpButton(false); mpStatus('Stopped'); }
});
setTimeout(() => {
  injectControlPanel();
  if (isMichaelPage()) mpResume();
  if (typeof isIndeed === 'function' && isIndeed()) indResume();
  if (typeof isNaukri === 'function' && isNaukri()) nkResume();
}, 2000);

// Learn dropdown choices from REAL user clicks/changes (synthetic events from this script are not trusted, so they never overwrite your choices)
let mpLastUserClick = null;
function mpLearnFromClick(target, now) {
  const optText = mpFirstLine(mpTxt(target));
  const prev = mpLastUserClick;
  let ph = '';                                                  // placeholder name of what was clicked, read BEFORE the site changes it
  for (let n = target, i = 0; n && i < 3; n = n.parentElement, i++) { const k = mpPhKey(mpTxt(n)); if (k) { ph = k; break; } }
  mpLastUserClick = { el: target, t: now, ph, rect: target.getBoundingClientRect ? target.getBoundingClientRect() : null };
  if (!prev || now - prev.t > 20000 || !optText || optText.length > 80 || MP_PLACEHOLDER.test(optText)) return;
  setTimeout(() => {                                            // previous click = open dropdown, this click = chosen option
    const want = mpNorm(optText);
    let hit = null;
    for (let n = prev.el, i = 0; n && n.isConnected && i < 5; n = n.parentElement, i++) { if (mpNorm(mpFirstLine(mpTxt(n))) === want) { hit = n; break; } }
    if (!hit && prev.ph && mpDeepFindAll(new RegExp('^' + mpEsc(optText.toLowerCase().replace(/\s+/g, ' ')) + '$')).length) hit = prev.el;   // trigger was re-rendered
    if (!hit) return;
    const key = prev.ph || (hit.isConnected ? mpLabelAbove(hit) : '');
    if (key) mpSaveDropdowns({ [key]: optText });
  }, 600);
}
if (isMichaelPage()) {
  const learnNow = () => { if (window.location.pathname.includes('/job-apply')) mpSaveDropdowns(mpCollectDropdowns()); };
  document.addEventListener('click', e => {
    if (!e.isTrusted || !window.location.pathname.includes('/job-apply')) return;
    learnNow(); setTimeout(learnNow, 700);                      // native <select> snapshot (sync = before Next/Apply navigates)
    mpLearnFromClick(e.target, Date.now());                     // custom dropdown: open + pick option
  }, true);
  document.addEventListener('change', e => { if (e.isTrusted) setTimeout(learnNow, 300); }, true);
}
