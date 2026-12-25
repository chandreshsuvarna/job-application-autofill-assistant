// ================= NAUKRI (naukri.com) =================
// Flow:  listing tab (search results / recommended jobs)  ->  title filter  ->  background opens the job in a new tab  ->
//        job tab: click "Apply" -> detect Applied / questions / company site  ->  tab closes itself  ->  listing tab moves on.
// State lives in chrome.storage.local (nkState) so it works across tabs and page loads.
// Skipped on purpose: "Apply on company site" jobs, jobs already applied, jobs that ask screening questions (nothing is guessed).
const NK_MAX_JOBS = 15;             // successful applications per run
const NK_APPLY_TIMEOUT = 270000;     // ms to wait for one job tab before skipping it
const NK_MAX_PAGES = 6;             // extra result pages

function isNaukri() { return /(^|\.)naukri\.com$/.test(window.location.hostname); }
function nkIsJobPage() { return /job-listings/.test(window.location.pathname); }
function nkNeedsLogin() { return /^login\./.test(window.location.hostname) || /\/(nlogin|login)\b/i.test(window.location.pathname); }
const nkGet = () => new Promise(res => chrome.storage.local.get(['nkState', 'autoStopAt', 'autoStartAt'], r => { const s = r.nkState || null; res(s && autoIsStopped(r) ? { ...s, running: false } : s); }));
const nkSet = (s) => new Promise(res => chrome.storage.local.set({ nkState: s }, res));
const nkTabId = () => new Promise(res => chrome.runtime.sendMessage({ action: 'whoami' }, r => res(r && r.tabId)));
const nkJobId = (u) => { const m = (u || '').match(/-(\d{8,})/); return m ? m[1] : ''; };
function nkStop(msg) { nkGet().then(st => { if (st) nkSet({ ...st, running: false }); }); mpButton(false); mpStatus(msg); }

// ---------- listing page ----------
async function nkLoadAll() {                     // scroll down so lazy-loaded jobs appear
  let last = -1;
  for (let i = 0; i < 6; i++) {
    const n = document.querySelectorAll('a[href*="job-listings"]').length;
    if (n === last) break;
    last = n;
    window.scrollTo(0, document.body.scrollHeight);
    await mpSleep(1000);
  }
  window.scrollTo(0, 0);
}
function nkCollectJobs() {
  const byUrl = new Map();
  let links = Array.from(document.querySelectorAll('a[href*="job-listings"]'));
  if (!links.length) links = Array.from(document.querySelectorAll('a.title, a.job-title'));
  links.forEach(a => {
    let url = a.href || ''; if (!url) return; url = url.split('#')[0];
    const t = ((a.getAttribute('title') || a.innerText || a.textContent || '') + '').trim().replace(/\s+/g, ' ');
    if (t.length < 3 || /^(apply|save|hide|view|read more)/i.test(t)) return;
    const card = a.closest('article, .srp-jobtuple-wrapper, [class*="jobTuple"], [class*="tuple"]');
    const applied = card && /(^|\n)\s*applied\s*($|\n)/i.test(card.innerText || card.textContent || '');
    const cur = byUrl.get(url) || { url, title: '', applied: false };
    if (t.length > cur.title.length) cur.title = t;
    cur.applied = cur.applied || !!applied;
    byUrl.set(url, cur);
  });
  return Array.from(byUrl.values());
}
async function nkBuildQueue() {
  await nkLoadAll();
  const f = await mpGetFilter();
  const all = nkCollectJobs();
  const queue = all.filter(j => !j.applied && mpJobMatches({ title: j.title, url: '' }, f)).map(j => ({ url: j.url, title: j.title }));
  return { queue, rejected: all.length - queue.length, filter: f };
}
function nkNextPage() {
  return Array.from(document.querySelectorAll('a, button')).find(el => mpVisible(el) && !el.disabled && (/^next( page)?$/.test(mpText(el)) || /^next$/i.test(el.getAttribute('aria-label') || '')) && !/disabled/i.test(el.className || '')) || null;
}

async function nkRunList() {
  while (true) {
    let st = await nkGet();
    if (!st || !st.running) return;
    mpButton(true);
    if (nkNeedsLogin()) { nkStop('Please log in to Naukri first, then press Start.'); return; }
    if (nkIsJobPage()) return;                  // job tabs are handled by nkApplyJob

    if (st.stage === 'apply') {                 // a job tab is working
      if (Date.now() - (st.stageAt || 0) > NK_APPLY_TIMEOUT) {
        if (st.openedTabId) chrome.runtime.sendMessage({ action: 'close_tab_id', tabId: st.openedTabId });   // never leave stray tabs
        await nkSet({ ...st, stage: 'list', idx: st.idx + 1, skipped: st.skipped + 1, openedTabId: null });
        continue;
      }
      mpStatus(`Application in progress... (${st.applied}/${NK_MAX_JOBS} done)`);
      await mpSleep(1500);
      continue;
    }
    if (st.rebuild) {                           // new result page: collect its jobs
      mpStatus('Reading next result page...');
      await mpSleep(2000);
      const b = await nkBuildQueue();
      await nkSet({ ...st, queue: b.queue, idx: 0, rebuild: false });
      continue;
    }
    if (st.applied >= NK_MAX_JOBS || st.idx >= st.queue.length) {
      if (st.applied < NK_MAX_JOBS && (st.pages || 0) < NK_MAX_PAGES) {
        const nx = nkNextPage();
        if (nx) {
          mpStatus(`Page done (${st.applied}/${NK_MAX_JOBS} applied). Opening next page...`);
          await nkSet({ ...st, rebuild: true, pages: (st.pages || 0) + 1 });
          await mpSleep(800);
          nx.click();
          await mpSleep(2500);
          continue;
        }
      }
      await nkSet({ ...st, running: false });
      mpButton(false);
      mpStatus(`Done: ${st.applied} applied, ${st.skipped} skipped (company site / questions / already applied).`);
      return;
    }
    const job = st.queue[st.idx];
    mpStatus(`[${st.idx + 1}/${st.queue.length} | ${st.applied}/${NK_MAX_JOBS} applied] Opening: ${job.title.slice(0, 38)}`);
    await nkSet({ ...st, stage: 'apply', stageAt: Date.now(), currentUrl: job.url, openedTabId: null });
    const resp = await new Promise(r => chrome.runtime.sendMessage({ action: 'open_tab', url: job.url }, r));   // the extension opens the tab itself
    const fresh = await nkGet();
    if (fresh) await nkSet({ ...fresh, openedTabId: resp && resp.tabId });                                       // exact tab id = reliable handshake
    await mpSleep(3000);
  }
}

// ---------- job page ----------
function nkPageApplied() {
  if (mpDeepFind(/^applied$/, true, true)) return true;
  return /you have successfully applied|successfully applied|applied successfully|application (has been )?(sent|submitted)/i.test((document.body.innerText || document.body.textContent || '').slice(0, 6000));
}
function nkFindExternal() { return mpDeepFind(/^apply on (company|employer) site$/, true, true); }
function nkFindLoginToApply() { return mpDeepFind(/^(login|log in|register) to apply$/, true, true); }
function nkFindApply() {
  const byId = document.querySelector('#apply-button, button.apply-button');
  if (byId && mpVisible(byId) && /^(apply|i am interested|easy apply|quick apply)\b/.test(mpText(byId)) && !/company|employer/.test(mpText(byId)) && !mpIsDisabledEl(byId)) return byId;
  const b = Array.from(document.querySelectorAll('button, a, [role="button"]')).find(el => mpVisible(el) && !(el.closest && el.closest('#auto-applier-bar')) && /^(apply( now)?|i am interested|easy apply|quick apply)$/.test(mpText(el)) && !mpIsDisabledEl(el));
  return b || mpDeepFind(/^(apply( now)?|i am interested|easy apply|quick apply)$/, false, true);
}
function nkQuestionsOpen() {
  const ov = document.querySelectorAll('[class*="chatbot" i], [id*="chatbot" i], [class*="drawer" i], [class*="questionnaire" i], [role="dialog"], [class*="modal" i]');
  return Array.from(ov).some(o => mpVisible(o) && o.querySelector('input:not([type="hidden"]):not([type="checkbox"]), textarea, select, [role="radio"]') && !/log ?in|sign in|password/i.test(mpText(o).slice(0, 300)));
}
async function nkFinish(result) {
  if (await autoStopped()) { mpButton(false); mpStatus('Stopped'); return; }   // Stop pressed: do not count or close this tab
  let st = await nkGet();
  if (!st || st.stage !== 'apply') return;
  if (result === 'waiting') {
    mpStatus('Waiting for your answer in the Naukri recruiter chat. The job tab will stay open.');
    return;
  }
  st = { ...st };
  if (result === 'applied') st.applied++; else st.skipped++;
  st.idx++; st.stage = 'list';
  const msg = { applied: 'Applied', already: 'Already applied - skipped', external: 'Company-site job - skipped', questions: 'Questions not answered in time - skipped', unknown: 'Could not apply - skipped' }[result] || 'Skipped';
  if (st.standalone) { st.running = false; await nkSet(st); mpButton(false); mpStatus(msg + '.'); return; }
  await nkSet(st);
  mpStatus(`${msg}. Closing tab...`);
  await mpSleep(1200);
  chrome.runtime.sendMessage({ action: 'close_tab' });
}
async function nkApplyJobInner() {
  const st = await nkGet();
  if (!st || !st.running || st.stage !== 'apply') return;
  const tag = `[${st.idx + 1}/${(st.queue || []).length}]`;
  mpStatus(`${tag} Job opened, looking for Apply...`);
  await mpSleep(2500);
  if (nkNeedsLogin()) { nkStop('Please log in to Naukri first, then press Start.'); return; }
  let result = 'unknown', btn = null;
  for (let k = 0; k < 14; k++) {
    if (await autoStopped()) return;
    if (nkFindLoginToApply()) { nkStop('Not logged in to Naukri. Log in, then press Start.'); return; }
    if (nkPageApplied()) { result = 'already'; break; }
    btn = nkFindApply();
    if (btn) break;
    if (nkFindExternal()) { result = 'external'; break; }
    await mpSleep(700);
  }
  if (btn && result === 'unknown') {
    mpStatus(`${tag} Clicking Apply...`);
    mpRealClick(btn);
    for (let k = 0; k < 12; k++) {
      await mpSleep(1000);
      if (await autoStopped()) return;
      if (nkPageApplied()) { result = 'applied'; break; }
      if (nkChatOpen()) { result = await nkAnswerChat(tag); break; }          // recruiter questions: answer them
      if (nkQuestionsOpen()) { result = await nkAnswerChat(tag); break; }       // wait for the user in any recruiter/question form
    }
  }
  return nkFinish(result);
}

async function nkApplyJob() {
  // There is deliberately no timeout here: recruiter questions require the
  // user to answer, and the job tab must remain open until that happens.
  // The global Stop Auto-Apply control is the cancellation path.
  try { await nkApplyJobInner(); }
  catch (e) { mpStatus('Error: ' + ((e && e.message) || e) + ' - skipping'); await mpSleep(1200); await nkFinish('unknown'); }
}


// ================= RECRUITER QUESTIONNAIRE (Naukri chatbot: "Kindly answer all the recruiter's questions") =================
// Answer order:  1) your rules (popup)  2) answers learned from you before  3) your profile (experience, CTC, notice, city...)
//                4) unknown -> it WAITS for you to answer once (type + Save) and remembers it for next time. Nothing is invented.
const NK_GREETING = /kindly answer all the recruiter|recruiter.?s questions|thank you for showing interest/i;
const NK_SKILL_Q = /(experience|years|exp)\b[^?]{0,50}\b(in|with|on|using)\s+(?!total\b|all\b|years\b)\S/i;   // "years of experience in Zoho CRM" is NOT total experience
const NK_USER_WAIT = 0;          // 0 = wait indefinitely; the user must answer recruiter questions
var nkUser = { ts: 0 };          // last time YOU touched the chat (trusted events only)
['keydown', 'mousedown', 'input', 'focusin', 'paste'].forEach(ev => document.addEventListener(ev, e => {
  if (!e.isTrusted || !isNaukri()) return;
  const root = nkChatRoot(nkChatInput());
  if (root && root.contains(e.target)) nkUser.ts = Date.now();
}, true));
//      // how long it waits for you to answer an unknown question

function nkChatInput() {
  return Array.from(document.querySelectorAll('input:not([type]), input[type="text"], input[type="number"], textarea, [contenteditable="true"], [contenteditable=""]')).find(el => {
    if (!mpVisible(el) || (el.closest && el.closest('#auto-applier-bar, header, nav'))) return false;
    const ph = ((el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || el.getAttribute('aria-label') || '') + '').toLowerCase();
    if (/search|email|password|phone|city|skills/.test(ph) && !/message|answer/.test(ph)) return false;
    return /type|message|answer|reply/.test(ph) || el.isContentEditable || el.hasAttribute('contenteditable');
  }) || null;
}
function nkChatRoot(input) {
  let n = input || null;
  if (!n) { n = mpDeepFindAll(/kindly answer all the recruiter|recruiter.?s questions|thank you for showing interest/, 300)[0] || null; if (!n) return null; }
  for (let i = 0; i < 10 && n.parentElement; i++) { n = n.parentElement; if (NK_GREETING.test(n.textContent || '')) return n; }
  return input ? (input.closest('[role="dialog"], [class*="chatbot" i], [class*="drawer" i]') || input.parentElement) : null;
}
function nkChatOpen() { return !!nkChatInput() || mpDeepFindAll(/kindly answer all the recruiter|recruiter.?s questions/, 300).length > 0; }
function nkLeaves(root, input) {
  return Array.from(root.querySelectorAll('*')).filter(el => {
    if (el === input || (input && el.contains(input)) || (el.closest && el.closest('button, [role="button"], #auto-applier-bar, select, option, script, style'))) return false;
    if (Array.from(el.children).some(c => ((c.textContent || '').trim()))) return false;          // leaf elements only
    const t = (el.textContent || '').trim();
    return t.length >= 6 && t.length <= 300 && mpVisible(el);
  });
}
function nkLastBubble() {
  const input = nkChatInput(), root = nkChatRoot(input);
  if (!root) return null;
  let leaves = nkLeaves(root, input);
  if (input) leaves = leaves.filter(l => (input.compareDocumentPosition(l) & 2));            // bubbles above the input box
  const last = leaves[leaves.length - 1];
  return last ? { el: last, text: (last.textContent || '').trim().replace(/\s+/g, ' '), input, root } : null;
}
function nkChatOptions(root, qLeaf) {                                                       // clickable choices (chips / radios) shown after the question
  const els = Array.from(root.querySelectorAll('button, [role="radio"], [role="option"], label, input[type="radio"], [class*="chip" i], [class*="option" i]'))
    .filter(el => mpVisible(el) && (qLeaf.compareDocumentPosition(el) & 4) && !el.contains(qLeaf) && !qLeaf.contains(el));
  const ok = els.filter(el => { const t = mpText(el); return t.length > 0 && t.length < 40 && !/^(save|send|submit|skip|close|cancel)$/.test(t); });
  return ok.filter(x => !ok.some(o => o !== x && x.contains(o)));
}
function nkChatState(asked, sent) {                                                          // the NEW question waiting for an answer, or null
  const b = nkLastBubble();
  if (!b || NK_GREETING.test(b.text)) return null;
  const nt = mpNorm(b.text);
  if (sent.includes(nt) || asked.includes(nt)) return null;                                  // that is our own answer / an already handled question
  const options = b.input ? [] : nkChatOptions(b.root, b.el);
  if (!b.input && !options.length) return null;
  return { text: b.text, input: b.input, root: b.root, options, leaf: b.el };
}

function nkMoney(q, v) {                                                                      // 1650000 -> 16.5 when the question asks in lakhs/LPA
  const d = parseFloat(String(v || '').replace(/[^\d.]/g, ''));
  if (!isFinite(d)) return String(v || '');
  return (/lakh|lac|lpa/i.test(q) && d >= 1000) ? String(+(d / 100000).toFixed(2)) : String(d);
}
async function nkAnswerFor(q) {
  const p = await new Promise(r => chrome.storage.local.get(null, r));
  const nq = mpNorm(q);
  // 1) your rules: lines like  "zoho = 3"  /  "relocate = Yes"
  for (const line of (p.nkRules || '').split('\n')) {
    const i = line.search(/[=:]/); if (i < 1) continue;
    const kw = mpNorm(line.slice(0, i)), ans = line.slice(i + 1).trim();
    if (kw && ans && nq.includes(kw)) return ans;
  }
  // 2) learned from you earlier (same question text)
  if (p.nkLearned && p.nkLearned[nq]) return p.nkLearned[nq];
  // 3) skill-specific experience: never use total experience; optional default from the popup
  if (NK_SKILL_Q.test(q)) return (p.nkSkillYears || '').trim() || null;
  // 4) profile
  if (/current (ctc|salary|package|compensation)|present (ctc|salary)|current annual/i.test(q) && p.currentCtc) return nkMoney(q, p.currentCtc);
  if (/expected (ctc|salary|package|compensation)|salary expectation|desired (ctc|salary)/i.test(q) && p.expectedCtc) return nkMoney(q, p.expectedCtc);
  if (/notice period|how soon|when can you (join|start)|joining (time|period)/i.test(q) && p.notice) return p.notice;
  if (/total (work )?experience|overall experience|how many years of (total |work |overall )?experience|years of experience/i.test(q) && p.exp) return String(p.exp);
  if (/(current|present|preferred) (location|city)|which city|where do you (live|stay)|reside/i.test(q) && p.city) return p.city;
  if (/(phone|mobile|contact) (number|no)/i.test(q) && p.phone) return p.phone;
  if (/e-?mail/i.test(q) && p.email) return p.email;
  if (/(full |your )?name\b/i.test(q) && p.fullName) return p.fullName;
  return null;
}
function nkPickOption(options, ans) {
  const na = mpNorm(ans), items = options.map(el => ({ el, t: mpNorm(mpText(el)) }));
  let hit = items.find(i => i.t === na) || items.find(i => i.t && na.length >= 2 && i.t.length >= 2 && (i.t.includes(na) || na.includes(i.t)));
  if (!hit && /^(yes|y|true)$/.test(na)) hit = items.find(i => /^yes\b/.test(i.t));
  if (!hit && /^(no|n|false)$/.test(na)) hit = items.find(i => /^no\b/.test(i.t));
  if (!hit) {                                                                                 // notice period "30 days" -> "1 month" style chips
    const m = String(ans).match(/(\d+(?:\.\d+)?)\s*(day|week|month)/i);
    if (m && items.some(i => /month|day/.test(i.t))) {
      const d = +m[1] * ({ day: 1, week: 7, month: 30 }[m[2].toLowerCase()]);
      const want = mpNorm(d <= 15 ? '15 days or less' : d <= 30 ? '1 month' : d <= 60 ? '2 months' : d <= 90 ? '3 months' : 'more than 3 months');
      hit = items.find(i => i.t.includes(want));
    }
  }
  return hit ? hit.el : null;
}
async function nkTypeAndSend(q, text, qStart) {
  if (nkUser.ts > qStart) return false;                       // you started typing: never touch the box
  const inp = q.input;
  inp.focus();
  if (inp.isContentEditable || inp.hasAttribute('contenteditable')) {
    let ok = false;
    try { document.execCommand('selectAll', false); ok = document.execCommand('insertText', false, text); } catch (e) {}
    if (!ok || !(inp.textContent || '').includes(text)) {
      inp.textContent = text;
      inp.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    }
  } else setNativeInputValue(inp, text);
  await mpSleep(500);
  if (nkUser.ts > qStart) return false;
  const save = Array.from(q.root.querySelectorAll('button, [role="button"]')).find(el => mpVisible(el) && /^(save|send|submit|next)$/.test(mpText(el)) && !mpIsDisabledEl(el));
  if (save) mpRealClick(save);
  else ['keydown', 'keypress', 'keyup'].forEach(t => inp.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })));
  return true;
}
async function nkAnswerChat(tag) {
  const asked = [], sent = [];
  const cfg = await new Promise(r => chrome.storage.local.get(['nkMode'], r));
  const manual = cfg.nkMode === 'manual';                       // popup: "Manual - I answer every question myself"
  let idleSince = Date.now();
  for (let step = 0; ; step++) {
    if (await autoStopped()) return 'stopped';
    if (nkPageApplied()) return 'applied';
    const q = nkChatState(asked, sent);
    if (!q) {
      // Keep the application tab open while Naukri renders a question or
      // while the user is composing an answer. Never convert this state into
      // a skipped application just because rendering takes time.
      await mpSleep(800); continue;
    }
    idleSince = Date.now();
    const qStart = Date.now();
    asked.push(mpNorm(q.text));
    let ans = manual ? null : await nkAnswerFor(q.text);
    let target = null;
    if (ans && !q.input) { target = nkPickOption(q.options, ans); if (!target) ans = null; }

    if (ans) {                                                  // 5 s grace period: click or type in the chat and the script backs off
      let tookOver = false;
      for (let i = 0; i < 17; i++) {
        mpStatus(`${tag} Will answer "${String(ans).slice(0, 28)}" in ${5 - Math.floor(i * 0.3)}s - click or type in the chat to answer yourself`);
        await mpSleep(300);
        if (await autoStopped()) return 'stopped';
        if (nkUser.ts > qStart) { tookOver = true; break; }
      }
      if (tookOver) ans = null;
    }
    if (!ans) {                                                 // you answer; waiting time restarts whenever you type/click
      mpStatus(`${tag} ${manual ? 'Manual mode' : 'Your turn'} - answer in the chat (type + Save). I remember it. Q: ${q.text.slice(0, 45)}`);
      let done = false;
      while (NK_USER_WAIT === 0 || Date.now() - Math.max(qStart, nkUser.ts) < NK_USER_WAIT) {
        await mpSleep(700);
        if (await autoStopped()) return 'stopped';
        if (nkPageApplied()) return 'applied';
        const cur = nkLastBubble();
        if (cur && mpNorm(cur.text) !== mpNorm(q.text)) { sent.push(mpNorm(cur.text)); done = true; break; }   // your answer bubble appeared
      }
      if (!done) {
        // Do not skip or close the job when the user is still answering.
        // Remove the question from the handled set so it is re-detected after
        // the user submits it. Stop Auto-Apply remains available.
        asked.pop();
        await mpSleep(700);
        continue;
      }
      idleSince = Date.now(); continue;
    }
    mpStatus(`${tag} Answering: ${String(ans).slice(0, 30)}`);
    let did = true;
    if (q.input) did = await nkTypeAndSend(q, ans, qStart); else mpRealClick(target);
    if (did === false) { idleSince = Date.now(); asked.pop(); continue; }                                      // you took over at the last moment
    sent.push(mpNorm(ans));
    await mpSleep(1500);
  }
  return nkPageApplied() ? 'applied' : 'waiting';
}

// Learn from YOUR answers (trusted events only): question text -> what you typed / clicked
async function nkLearn(answer) {
  const b = nkLastBubble();
  if (!b || !answer || NK_GREETING.test(b.text)) return;
  const nq = mpNorm(b.text);
  const cur = await new Promise(r => chrome.storage.local.get(['nkLearned'], x => r(x.nkLearned || {})));
  chrome.storage.local.set({ nkLearned: { ...cur, [nq]: String(answer).trim() } });
}
const nkInputValue = (el) => ((el.value !== undefined && el.value !== '') ? el.value : (el.textContent || '')).trim();
if (isNaukri()) {
  document.addEventListener('keydown', e => {
    if (!e.isTrusted || e.key !== 'Enter') return;
    const inp = nkChatInput(); if (inp && nkChatOpen()) nkLearn(nkInputValue(inp));
  }, true);
  document.addEventListener('click', e => {
    if (!e.isTrusted || !nkChatOpen()) return;
    const el = e.target.closest ? (e.target.closest('button, [role="button"], [role="radio"], [role="option"], label, [class*="chip" i], [class*="option" i]') || e.target) : e.target;
    const t = mpText(el), inp = nkChatInput();
    if (/^(save|send|submit)$/.test(t)) { if (inp) nkLearn(nkInputValue(inp)); }
    else if (!inp && t && t.length < 40) nkLearn((el.innerText || el.textContent || '').trim());
  }, true);
}

// ---------- start / stop / resume ----------
async function nkToggle() {
  const st = await nkGet();
  if (st && st.running) {
    await autoMarkStop();
    await nkSet({ ...st, running: false });
    const me = await nkTabId();
    if (st.openedTabId && st.openedTabId !== me) chrome.runtime.sendMessage({ action: 'close_tab_id', tabId: st.openedTabId });   // close the job tab, but never the tab you are in
    mpButton(false); mpStatus('Stopped'); return;
  }
  if (nkNeedsLogin()) { mpStatus('Please log in to Naukri first.'); return; }
  await autoMarkStart();
  const base = { running: true, idx: 0, applied: 0, skipped: 0, stage: 'list', stageAt: 0, pages: 0 };
  if (nkIsJobPage()) {                          // already on a job: just apply to this one
    await nkSet({ ...base, stage: 'apply', stageAt: Date.now(), standalone: true, queue: [{ url: window.location.href, title: document.title }], currentUrl: window.location.href });
    mpButton(true);
    nkApplyJob();
    return;
  }
  mpButton(true);
  mpStatus('Scanning jobs...');
  const b = await nkBuildQueue();
  if (!b.queue.length) {
    mpButton(false);
    mpStatus(`No job titles matched "${b.filter.include.join(' / ')}" (skipped ${b.rejected}). Widen "Job title must contain" in the popup.`);
    return;
  }
  const tabId = await nkTabId();
  await nkSet({ ...base, queue: b.queue, listUrl: window.location.href, listTabId: tabId, rebuild: false });
  mpStatus(`${b.queue.length} matching job(s), ${b.rejected} skipped by title. Starting...`);
  await mpSleep(1000);
  nkRunList();
}
async function nkResume() {
  const st = await nkGet();
  if (!st || !st.running) return;
  mpButton(true);
  if (nkNeedsLogin()) { nkStop('Please log in to Naukri first, then press Start.'); return; }
  const me = await nkTabId();
  if (nkIsJobPage()) {
    let cur = st;
    for (let i = 0; i < 8 && cur.stage === 'apply' && !cur.openedTabId && !cur.standalone; i++) { await mpSleep(500); cur = (await nkGet()) || cur; }   // wait for the opener to record our tab id
    if (cur.stage !== 'apply') { mpStatus('Job tab: nothing to do (stage ' + cur.stage + ').'); return; }
    if (cur.standalone || cur.openedTabId === me) { nkApplyJob(); }
    else mpStatus(`Not the tab opened by Auto-Apply (this ${me}, expected ${cur.openedTabId}).`);
    return;
  }
  if (st.listTabId && me === st.listTabId) { mpStatus('Resuming...'); nkRunList(); }
}
