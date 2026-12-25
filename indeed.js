// ================= INDEED (in.indeed.com / smartapply.indeed.com) =================
// Flow:  search results (listing tab)  ->  click job -> click "Apply now"  ->
//        Indeed Smart Apply form (usually opens in a NEW tab)  ->  fill -> Continue... -> Submit  ->
//        apply tab closes itself  ->  listing tab moves to the next job.
// Shared state lives in chrome.storage.local (indState) so it survives page changes and works across tabs.
// Only "Easily apply" jobs are attempted; "Apply on company site" jobs are skipped.
// Questions we cannot answer from your profile are left blank, and such jobs are skipped (nothing is guessed).
const IND_MAX_JOBS = 15;            // successful applications per run
const IND_MAX_SCAN = 60;            // job cards looked at per run (across result pages) while searching for matching titles
const IND_APPLY_TIMEOUT = 90000;    // ms to wait for one application before skipping it

function isIndeed() { return /(^|\.)indeed\.com$/.test(window.location.hostname); }
function indIsApplyPage() { return window.location.hostname.startsWith('smartapply.') || /\/indeedapply\//.test(window.location.pathname); }
const indGet = () => new Promise(res => chrome.storage.local.get(['indState', 'autoStopAt', 'autoStartAt'], r => { const s = r.indState || null; res(s && autoIsStopped(r) ? { ...s, running: false } : s); }));
const indSet = (s) => new Promise(res => chrome.storage.local.set({ indState: s }, res));
const indTabId = () => new Promise(res => chrome.runtime.sendMessage({ action: 'whoami' }, r => res(r && r.tabId)));

function indNeedsLogin() {
  return /^(secure|accounts)\./.test(window.location.hostname) || /\/(auth|account\/login)/i.test(window.location.pathname);
}
function indStop(msg) {
  indGet().then(st => { if (st) indSet({ ...st, running: false }); });
  mpButton(false);
  mpStatus(msg);
}

// ---------- listing page helpers ----------
function indCards() {
  let cards = Array.from(document.querySelectorAll('.job_seen_beacon')).filter(mpVisible);
  if (!cards.length) {
    cards = Array.from(document.querySelectorAll('a.jcs-JobTitle, h2.jobTitle a'))
      .map(a => a.closest('li') || a.parentElement).filter(Boolean);
    cards = Array.from(new Set(cards));
  }
  return cards;
}

function indCardTitle(card) {
  const el = card.querySelector('h2.jobTitle span[title], h2.jobTitle, a.jcs-JobTitle, a[data-jk]');
  return ((el && (el.getAttribute('title') || el.innerText || el.textContent)) || (card.innerText || '').split('\n')[0] || '').trim();
}
function indFindCompanySite() {
  const pane = document.querySelector('#jobsearch-ViewjobPaneWrapper, .jobsearch-RightPane, #viewJobSSRRoot') || document;
  return Array.from(pane.querySelectorAll('button, a')).find(el => mpVisible(el) && /apply on company site|apply on employer site/.test(mpText(el))) || null;
}
function indPaneApplied() {                     // job pane shows the greyed "Applied" button -> this job is applied
  const pane = document.querySelector('#jobsearch-ViewjobPaneWrapper, .jobsearch-RightPane, #viewJobSSRRoot') || document;
  return Array.from(pane.querySelectorAll('button, [role="button"], span, div')).some(el => mpVisible(el) && /^applied$/.test(mpText(el)));
}
function indNextPageLink() {
  return Array.from(document.querySelectorAll('a[data-testid="pagination-page-next"], a[aria-label="Next Page"], a[aria-label="Next"]')).find(mpVisible) || null;
}

const IND_APPLY_RE = /^(easily apply|apply now|apply|apply with( your)? indeed( resume)?|apply with indeed apply)\b/;
const IND_NOT_APPLY_RE = /company|employer|website|external/;
function indFindApply() {
  const pane = document.querySelector('#jobsearch-ViewjobPaneWrapper, .jobsearch-RightPane, #viewJobSSRRoot') || document;
  const ok = el => el && mpVisible(el) && !IND_NOT_APPLY_RE.test(mpText(el)) && !el.disabled;
  // 1) Indeed's own button ids
  let btn = pane.querySelector('#indeedApplyButton, button[id^="indeedApply"], [data-testid="indeedApplyButton"], [class*="indeedApplyButton"]');
  if (ok(btn)) return btn;
  // 2) any button / link whose text starts with "Apply with Indeed", "Apply now", "Easily apply" ...
  btn = Array.from(pane.querySelectorAll('button, a, [role="button"]')).find(el => ok(el) && IND_APPLY_RE.test(mpText(el)));
  if (btn) return btn;
  // 3) text-based search on any element type (incl. shadow DOM)
  const deep = mpDeepFind(/^apply with( your)? indeed|^easily apply$|^apply now$/, false, true);
  return ok(deep) ? deep : null;
}
async function indRunList() {
  const filter = await mpGetFilter();           // same title filter / skip words as Michael Page (popup)
  while (true) {
    let st = await indGet();
    if (!st || !st.running) return;
    mpButton(true);

    if (indNeedsLogin()) { indStop('Please sign in to Indeed first, then press Start.'); return; }

    // We navigated into a full job page (narrow window) - skip that job and go back to the list.
    if (/^\/viewjob/.test(window.location.pathname)) {
      await indSet({ ...st, idx: st.idx + 1, skipped: st.skipped + 1, stage: 'list' });
      await mpGoto(st.listUrl);
      return;
    }
    if (st.stage === 'list' && st.listUrl !== window.location.href) { st = { ...st, listUrl: window.location.href }; await indSet(st); }  // follows result-page changes

    // An application is in progress in another tab (or this one) - wait for it.
    if (st.stage === 'apply') {
      if (Date.now() - (st.stageAt || 0) > 6000 && indPaneApplied()) {      // Indeed itself says "Applied" -> done, no need to wait for the other tab
        const cur = await indGet();
        if (cur && cur.stage === 'apply') {
          await indSet({ ...cur, stage: 'list', idx: cur.idx + 1, applied: cur.applied + 1 });
          mpStatus(`Applied (confirmed on Indeed). ${cur.applied + 1}/${IND_MAX_JOBS} done. Next job...`);
          await mpSleep(1000);
        }
        continue;
      }
      if (Date.now() - (st.stageAt || 0) > IND_APPLY_TIMEOUT) {
        await indSet({ ...st, stage: 'list', idx: st.idx + 1, skipped: st.skipped + 1 });
        continue;
      }
      mpStatus(`Application in progress... (${st.applied}/${IND_MAX_JOBS} done)`);
      await mpSleep(1500);
      continue;
    }

    const base = st.base || 0;
    const cards = indCards();
    const finished = async () => {
      await indSet({ ...st, running: false });
      mpButton(false);
      mpStatus(`Done: ${st.applied} applied, ${st.skipped} skipped (title mismatch / company site / questions).`);
    };
    if (st.applied >= IND_MAX_JOBS || base + st.idx >= IND_MAX_SCAN) { await finished(); return; }
    if (st.idx >= cards.length) {                // end of this result page -> next page
      const nx = indNextPageLink();
      if (nx) {
        mpStatus(`Result page done. Opening next page... (${st.applied}/${IND_MAX_JOBS} applied)`);
        await indSet({ ...st, base: base + cards.length, idx: 0 });
        await mpSleep(800);
        nx.click();
        return;                                  // page navigates; indResume continues the loop
      }
      await finished(); return;
    }

    const tag = `[#${base + st.idx + 1} | ${st.applied}/${IND_MAX_JOBS} applied]`;
    const card = cards[st.idx];

    // 1) title filter - skip without even opening the job
    const title = indCardTitle(card);
    if (!mpJobMatches({ title, url: '' }, filter)) {
      mpStatus(`${tag} Skipping (title doesn't match): ${title.slice(0, 40)}`);
      await indSet({ ...st, idx: st.idx + 1, skipped: st.skipped + 1 });
      await mpSleep(150);
      continue;
    }

    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await mpSleep(800);

    if (/\bapplied\b/i.test(card.innerText || '')) {
      mpStatus(`${tag} Already applied - skipping`);
      await indSet({ ...st, idx: st.idx + 1, skipped: st.skipped + 1 });
      continue;
    }

    mpStatus(`${tag} Opening: ${title.slice(0, 40)}`);
    const link = card.querySelector('a.jcs-JobTitle, h2.jobTitle a, a[data-jk]') || card;
    link.click();
    await mpSleep(1500);
    if (/^\/viewjob/.test(window.location.pathname)) return; // page is navigating; resume logic handles it

    // 2) wait (up to ~8s) for the job pane to show either the Indeed Apply button or "Apply on company site"
    let btn = null, company = null;
    for (let k = 0; k < 16; k++) {
      btn = indFindApply();
      if (btn) break;
      company = indFindCompanySite();
      if (company) break;
      await mpSleep(500);
    }
    if (!btn && indPaneApplied()) {
      mpStatus(`${tag} Already applied (shows Applied) - skipping`);
      await indSet({ ...st, idx: st.idx + 1, skipped: st.skipped + 1 });
      await mpSleep(500);
      continue;
    }
    if (!btn) {
      mpStatus(company ? `${tag} Company-site job (cannot auto-apply on Indeed) - skipping` : `${tag} Apply button not found - skipping`);
      await indSet({ ...st, idx: st.idx + 1, skipped: st.skipped + 1 });
      await mpSleep(800);
      continue;
    }

    mpStatus(`${tag} Clicking Apply...`);
    await indSet({ ...st, stage: 'apply', stageAt: Date.now(), formStep: 0 });
    btn.click();
    await mpSleep(3000);
    // loop continues: waits until the application finishes (this tab or the new tab)
  }
}

// ---------- application form helpers ----------
function indSetValue(el, value) {
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value); else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
}

// "Years of experience with Python" is NOT your total experience - never answer those from the generic field.
const IND_SKILL_EXP = /(experience|years)[^?]{0,40}\b(with|using|in|on)\s+(?!total\b|all\b|years\b)\S/;

function indFillForm(p) {
  let n = 0;
  document.querySelectorAll('input, textarea').forEach(el => {
    const t = (el.type || 'text').toLowerCase();
    if (!['text', 'tel', 'email', 'number', 'textarea'].includes(t === 'textarea' ? 'textarea' : t)) return;
    if (el.disabled || el.readOnly || mpIgnored(el) || !mpVisible(el) || (el.value && el.value.trim())) return;
    const label = mpLabel(el);
    if (IND_SKILL_EXP.test(label)) return;
    let v = t === 'email' ? p.email : t === 'tel' ? p.phone : null;
    if (!v) v = mpValueFor(label, p);
    if (!v) return;
    indSetValue(el, String(v));
    el.style.outline = '2px solid #3b82f6';
    n++;
  });
  return n;
}

const IND_BTN_SEL = 'button, a[role="button"], a[class*="btn"], a[class*="button"], input[type="submit"], input[type="button"], [role="button"]';
const IND_SUBMIT_RE = /^(submit( your)?( application)?|send( your)? application|submit( my)? application|apply|finish|confirm)\b/;
const IND_CONT_RE = /^(continue( applying)?|next|review( your application)?|save and continue)\b/;
const indDisabled = el => !!(el.disabled || el.getAttribute('aria-disabled') === 'true');
// NOTE: no mpIgnored() here - Indeed puts Continue/Submit in a sticky <footer>, which mpIgnored would hide.
function indAllButtons() {
  return Array.from(document.querySelectorAll(IND_BTN_SEL)).filter(el => mpVisible(el) && !(el.closest && el.closest('#auto-applier-bar')));
}
function indClickables() { return indAllButtons().filter(el => !indDisabled(el)); }
function indFindSubmit() {
  const b = indClickables().find(el => IND_SUBMIT_RE.test(mpText(el)) && !/indeed|company|employer/.test(mpText(el)));
  if (b) return b;
  const d = mpDeepFind(/^submit( your)? application$|^submit$|^send( your)? application$/, false, true);   // any element type
  return d || null;
}
function indFindContinue() { return indClickables().find(el => IND_CONT_RE.test(mpText(el))) || null; }
function indDisabledSubmit() { return indAllButtons().find(el => indDisabled(el) && IND_SUBMIT_RE.test(mpText(el))) || null; }
function indButtonTexts() { return indAllButtons().map(el => mpText(el).slice(0, 22) + (indDisabled(el) ? '(disabled)' : '')).filter(Boolean).slice(0, 8).join(' | '); }
function indLooksLikeReview() { return /review/i.test(window.location.pathname) || /review your application/i.test((document.body.innerText || '').slice(0, 3000)); }
function indLooksSuccessful() {
  return /post-apply|\/confirmation|application-submitted/i.test(window.location.pathname) ||
    /your application has been submitted|application submitted|thanks for applying|you['’]ve applied|application sent|already applied/i.test(document.body.innerText || '');
}

async function indFinish(st, result) {
  if (await autoStopped()) { mpButton(false); mpStatus('Stopped'); return; }   // Stop pressed: do not count, close or navigate
  st = { ...(st || await indGet()) };
  if (!st || st.stage !== 'apply') return;       // guard against double-counting
  if (result === 'applied') st.applied++; else st.skipped++;
  st.idx++;
  st.stage = 'list';
  if (st.standalone) {
    st.running = false;
    await indSet(st);
    mpButton(false);
    mpStatus(result === 'applied' ? 'Application submitted.' : 'Could not complete - skipped.');
    return;
  }
  await indSet(st);
  mpStatus(result === 'applied' ? 'Applied. Returning to the list...' : 'Skipped. Returning to the list...');
  await mpSleep(1200 + Math.random() * 1000);
  const me = await indTabId();
  if (st.listTabId && me && st.listTabId !== me) chrome.runtime.sendMessage({ action: 'close_tab' }); // new tab -> close it
  else await mpGoto(st.listUrl);                                                            // same tab -> go back
}

async function indFormLoop() {
  const MAX_STEPS = 12;
  let lastSig = '', stuck = 0, noBtn = 0;
  for (let g = 0; g < MAX_STEPS; g++) {
    let st = await indGet();
    if (!st || !st.running || st.stage !== 'apply') return;
    const tag = `[${st.idx + 1}/${st.max}]`;

    if (indNeedsLogin()) { indStop('Please sign in to Indeed first, then press Start.'); return; }
    await mpSleep(1500);
    if (indLooksSuccessful()) return indFinish(st, 'applied');

    const profile = await new Promise(r => chrome.storage.local.get(null, r));
    mpStatus(`${tag} Step ${g + 1}: filling details...`);
    const filled = indFillForm(profile);
    await mpSleep(700);

    let submit = indFindSubmit();
    for (let w = 0; w < 8 && !submit && (indLooksLikeReview() || indDisabledSubmit()); w++) {   // review page: wait up to ~8s for the button to appear/enable
      mpStatus(`${tag} Review page - waiting for "Submit your application"...`);
      await mpSleep(1000);
      submit = indFindSubmit();
    }
    if (submit) {
      mpStatus(`${tag} Submitting application...`);
      submit.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await mpSleep(600);
      mpRealClick(submit);
      await mpSleep(4000);                       // if the page navigates, this script restarts and detects success
      if (indLooksSuccessful()) return indFinish(await indGet(), 'applied');
      if (mpHasErrors(document)) { mpStatus(`${tag} Form has errors (extra question?) - skipped`); await mpSleep(1200); return indFinish(await indGet(), 'skipped'); }
      continue;
    }

    const next = indFindContinue();
    if (next) {
      const sig = ((document.querySelector('h1, h2') || {}).innerText || '') + '|' + document.querySelectorAll('input, textarea, select').length;
      stuck = (sig === lastSig) ? stuck + 1 : 0;
      lastSig = sig;
      if (stuck >= 2) { mpStatus(`${tag} Stuck on a question I can't answer - skipped. Buttons: ${indButtonTexts()}`); await mpSleep(1200); return indFinish(st, 'skipped'); }
      mpStatus(`${tag} Clicking ${mpText(next)} (filled ${filled})...`);
      next.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await mpSleep(500);
      mpRealClick(next);
      await mpSleep(2500);
      continue;
    }

    noBtn++;
    if (noBtn >= 3) { mpStatus(`${tag} No Continue/Submit button - skipped. Buttons: ${indButtonTexts() || 'none'}`); await mpSleep(1200); return indFinish(st, 'skipped'); }
    await mpSleep(1500);
  }
  const st = await indGet();
  if (st && st.stage === 'apply') { mpStatus('Too many steps - skipped'); return indFinish(st, 'skipped'); }
}

// ---------- start / stop / resume ----------
async function indToggle() {
  const st = await indGet();
  if (st && st.running) {
    await autoMarkStop();
    await indSet({ ...st, running: false });
    mpButton(false);
    mpStatus('Stopped');
    return;
  }
  if (indNeedsLogin()) { mpStatus('Please sign in to Indeed first.'); return; }
  await autoMarkStart();

  const base = { running: true, idx: 0, applied: 0, skipped: 0, formStep: 0, stageAt: 0 };

  if (indIsApplyPage()) {       // already on an application form: just finish this one
    await indSet({ ...base, stage: 'apply', stageAt: Date.now(), max: 1, standalone: true, listUrl: 'https://in.indeed.com/jobs' });
    mpButton(true);
    mpStatus('Continuing application on this page...');
    indFormLoop();
    return;
  }

  const cards = indCards();
  if (!cards.length) { mpStatus('No jobs found. Open an Indeed job search first (use the popup).'); return; }
  const tabId = await indTabId();
  await indSet({ ...base, stage: 'list', max: IND_MAX_SCAN, base: 0, listUrl: window.location.href, listTabId: tabId });
  mpButton(true);
  mpStatus(`Found ${cards.length} job(s) on this page. Filtering by title...`);
  indRunList();
}

async function indResume() {
  const st = await indGet();
  if (!st || !st.running) return;
  mpButton(true);
  if (indNeedsLogin()) { indStop('Please sign in to Indeed first, then press Start.'); return; }
  if (indIsApplyPage()) {
    if (st.stage === 'apply') { mpStatus('Resuming application...'); indFormLoop(); }
    return;
  }
  const me = await indTabId();
  if (st.listTabId && me === st.listTabId) { mpStatus('Resuming...'); indRunList(); } // only the original tab drives the list
}
