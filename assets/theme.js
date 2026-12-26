// Runs before the page is drawn, so a chosen theme doesn't flash. The choice stays in this browser.
document.documentElement.classList.add('js', 'fresh');
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch { /* storage is off: follow the system */ }

// While a page or its look changes, the browser shows pictures of it, and a press on a picture gets lost.
// So a press ends the change and goes to what lies under it.
function pressThrough(transition) {
  let from = null, taken = false, arrived = false;
  const on = {
    pointerdown(event) {
      if (event.button) return;
      from = event; taken = arrived = false;
      transition.skipTransition();
    },
    pointerup(event) {
      const start = from; from = null;
      if (!start || Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 10) return;
      taken = event.pointerType === 'touch';
      transition.finished.finally(() => setTimeout(() => {
        const under = arrived ? null : document.elementFromPoint(event.clientX, event.clientY);
        (under?.closest('a, button, summary, label, input, select') ?? under)?.click();
      }, 20));
    },
    pointercancel() { from = null; },
    // A finger's own click may come late or never, so there is only the one above. A mouse's comes at once.
    touchend(event) { if (taken) { taken = false; event.preventDefault(); } },
    click(event) { if (event.isTrusted && event.target !== document.documentElement) arrived = true; }
  };
  const each = change => Object.entries(on).forEach(([type, act]) => change(type, act, { capture: true, passive: false }));
  each(addEventListener);
  transition.ready.catch(() => { /* cut short */ });
  transition.finished.finally(() => {
    // The finger that ended the change may still be on the glass.
    removeEventListener('pointerdown', on.pointerdown, true);
    setTimeout(() => each(removeEventListener), 1000);
  });
}
addEventListener('pagereveal', event => { if (event.viewTransition) pressThrough(event.viewTransition); });
