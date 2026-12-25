document.addEventListener('DOMContentLoaded', () => {
  const fields = ['fullName', 'email', 'jobTitle', 'city', 'titleFilter', 'excludeWords', 'ddIndustry', 'ddSubIndustry', 'ddDepartment', 'ddRole', 'nkMode', 'nkRules', 'nkSkillYears', 'exp', 'currentCtc', 'expectedCtc', 'notice', 'phone'];

  // Restore saved data
  chrome.storage.local.get(fields, (data) => {
    fields.forEach(f => {
      if (data[f] !== undefined && document.getElementById(f)) {
        document.getElementById(f).value = data[f];
      }
    });
  });

  const saveProfile = (callback) => {
    const profile = {};
    fields.forEach(f => {
      const el = document.getElementById(f);
      if (el) profile[f] = el.value.trim();
    });
    chrome.storage.local.set(profile, () => {
      // seed the remembered-dropdown answers from the typed values (learned values are kept for everything else)
      chrome.storage.local.get(['mpDropdowns'], (d) => {
        const m = { ...(d.mpDropdowns || {}) };
        const put = (keys, v) => { if (v) keys.forEach(k => { m[k] = v; }); };
        put(['industry', 'what industry do you currently work in'], profile.ddIndustry);
        put(['sub industry'], profile.ddSubIndustry);
        put(['department', 'what department do you currently work in'], profile.ddDepartment);
        put(['current role'], profile.ddRole);
        chrome.storage.local.set({ mpDropdowns: m }, () => { showRemembered(); callback && callback(); });
      });
    });
  };
  const showRemembered = () => chrome.storage.local.get(['mpDropdowns'], (d) => {
    const m = d.mpDropdowns || {}, keys = Object.keys(m).filter(k => !k.startsWith('@'));
    const el = document.getElementById('ddList');
    if (el) el.textContent = keys.length ? 'Remembered:\n' + keys.map(k => k + ' -> ' + m[k]).join('\n') : 'Nothing remembered yet.';
  });
  showRemembered();
  const showNk = () => chrome.storage.local.get(['nkLearned'], (d) => {
    const m = d.nkLearned || {}, ks = Object.keys(m);
    const el = document.getElementById('nkList');
    if (el) el.textContent = ks.length ? 'Learned Naukri answers:\n' + ks.map(k => k.slice(0, 40) + ' -> ' + m[k]).join('\n') : 'No learned Naukri answers yet.';
  });
  showNk();
  document.getElementById('forgetNk').addEventListener('click', () => chrome.storage.local.remove('nkLearned', () => { showNk(); alert('Learned Naukri answers cleared.'); }));

  document.getElementById('saveBtn').addEventListener('click', () => {
    saveProfile(() => alert('Preferences Saved!'));
  });

  document.getElementById('forgetDd').addEventListener('click', () => {
    chrome.storage.local.remove('mpDropdowns', () => { showRemembered(); alert('Remembered dropdown answers cleared.'); });
  });

  // Naukri Search & Open
  document.getElementById('openNaukri').addEventListener('click', () => {
    saveProfile(() => {
      const title = document.getElementById('jobTitle').value.trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');
      const city = document.getElementById('city').value.trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');
      
      const targetUrl = `https://www.naukri.com/${title}-jobs-in-${city}`;
      chrome.tabs.create({ url: targetUrl });
    });
  });

  // LinkedIn Search & Open
  document.getElementById('openLinkedIn').addEventListener('click', () => {
    saveProfile(() => {
      const title = document.getElementById('jobTitle').value.trim();
      const city = document.getElementById('city').value.trim();
      
      const targetUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(title)}&location=${encodeURIComponent(city)}&f_AL=true`;
      chrome.tabs.create({ url: targetUrl });
    });
  });

  // Shine Search & Open
  document.getElementById('openShine').addEventListener('click', () => {
    saveProfile(() => {
      const title = document.getElementById('jobTitle').value.trim();
      const city = document.getElementById('city').value.trim();
      
      const targetUrl = `https://www.shine.com/job-search/${encodeURIComponent(title)}-jobs-in-${encodeURIComponent(city)}`;
      chrome.tabs.create({ url: targetUrl });
    });
  });

  // Indeed Search & Open
  document.getElementById('openIndeed').addEventListener('click', () => {
    saveProfile(() => {
      const title = document.getElementById('jobTitle').value.trim();
      const city = document.getElementById('city').value.trim();
      const targetUrl = `https://in.indeed.com/jobs?q=${encodeURIComponent(title)}&l=${encodeURIComponent(city)}&iafilter=1`;   // iafilter=1: Indeed Apply (Easily apply) jobs only
      chrome.tabs.create({ url: targetUrl });
    });
  });

  // Michael Page Search & Open
  document.getElementById('openMichaelPage').addEventListener('click', () => {
    saveProfile(() => {
      const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');
      const title = slug(document.getElementById('jobTitle').value);
      const city = slug(document.getElementById('city').value);
      let targetUrl = 'https://www.michaelpage.co.in/jobs';
      if (title && city) targetUrl += `/${title}/${city}`;
      else if (title || city) targetUrl += `/${title || city}`;
      chrome.tabs.create({ url: targetUrl });
    });
  });
});
