// Runs before the page is drawn, so a chosen theme doesn't flash. The choice stays in this browser.
document.documentElement.classList.add('js', 'fresh');
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch { /* storage is off: follow the system */ }
