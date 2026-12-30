/* Public visitor totals. Configure only with the owner's verified GoatCounter account. */
(() => {
  'use strict';
  const siteCode = ''; // Intentionally disabled until the owner confirms their account name.
  const ownerKey = 'zherryace.visitor.owner.v1';
  const dayKey = 'zherryace.visitor.last-day.v1';
  const allowedHosts = ['zherryace.in.th', 'adjima-kirsche.github.io'];
  const stat = document.getElementById('visitorStat');
  const value = document.getElementById('statVisitorsCount');
  if (!stat || !value || !/^[a-z0-9][a-z0-9-]*$/.test(siteCode) ||
      location.protocol !== 'https:' || !allowedHosts.includes(location.hostname) ||
      window.top !== window.self) return;
  const base = 'https://' + siteCode + '.goatcounter.com';
  stat.hidden = false;
  async function readTotal() {
    try {
      const response = await fetch(base + '/counter/TOTAL.json', {
        credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'
      });
      if (!response.ok) throw Error('Counter unavailable');
      const result = await response.json();
      const total = String(result.count ?? '');
      if (!/^\d[\d, .]*$/.test(total)) throw Error('Invalid counter');
      value.textContent = total;
    } catch {
      value.textContent = '—';
    }
  }
  let attempted = false;
  function visit() {
    if (attempted || document.visibilityState !== 'visible' || document.prerendering) return;
    attempted = true;
    document.removeEventListener('visibilitychange', visit);
    // No visitor identifier is stored. Only a local day and an owner exclusion flag.
    // Use Bangkok calendar days, and fail closed if storage is unavailable.
    try {
      const day = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
      if (localStorage.getItem(ownerKey) !== '1' &&
          localStorage.getItem(dayKey) !== day &&
          !navigator.webdriver &&
          !/bot|crawler|spider|headless/i.test(navigator.userAgent)) {
        localStorage.setItem(dayKey, day);
        const url = new URL(base + '/count');
        url.searchParams.set('p', '/');
        url.searchParams.set('t', 'zherryace portfolio');
        url.searchParams.set('rnd', String(Date.now()));
        // Do not retry an ambiguous network result and inflate the total.
        fetch(url.href, {
          mode: 'no-cors', credentials: 'omit', cache: 'no-store',
          referrerPolicy: 'no-referrer', keepalive: true
        }).catch(() => {});
      }
    } catch {
      // Never count a browser when its owner exclusion cannot be checked.
    }
    readTotal();
  }
  document.addEventListener('visibilitychange', visit);
  visit();
})();
