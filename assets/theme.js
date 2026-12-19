// Runs before the page is drawn, so a chosen theme doesn't flash. The choice stays in this browser.
document.documentElement.classList.add('js');
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch { /* storage is off: follow the system */ }

// Between an app's tabs, the page slides the way the tabs are ordered, like a push in iOS. This has to be ready before
// the new page is first drawn, so it's here and not in site.js.
addEventListener('pagereveal', event => {
  const from = event.viewTransition && window.navigation?.activation?.from?.url;
  if (!from) return;
  const place = address => {
    const [app, tab = ''] = new URL(address).pathname.split('/').filter(Boolean);
    return { app, at: ['', 'support', 'privacy'].indexOf(tab) };
  };
  const old = place(from), now = place(location.href);
  if (now.app && old.app === now.app && old.at !== now.at) event.viewTransition.types?.add(now.at > old.at ? 'push' : 'pop');
});
