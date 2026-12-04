// Keyboard and mouse: maps key presses and button clicks to game intents.

export function bindInput(handlers) {
  const { onLetter, onBackspace, onSubmit, onHint, onPurge, onPause, onCopy, onOverlayKey, onEnterOverlay, overlayOpen } = handlers;

  // Buttons never keep focus after a click, so Space/Enter can't re-fire the last button clicked.
  // (Keyboard activation inside overlays keeps focus, so Tab navigation there still works.)
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && e.detail > 0) b.blur(); });
  // Space does nothing in play (it would activate a focused button); it still confirms overlays below.
  window.addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' && !overlayOpen()) { e.preventDefault(); return; }
    if (overlayOpen()) {
      if (onOverlayKey(e.key)) { e.preventDefault(); return; }
      // A focused overlay button (reached with Tab) gets its own Enter/Space; otherwise they confirm the overlay.
      const focused = document.activeElement && document.activeElement.closest && document.activeElement.closest('#overlay button');
      if (focused) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onEnterOverlay(); }
      return;
    }
    if (/^[a-zA-Z]$/.test(e.key)) { onLetter(e.key.toLowerCase()); e.preventDefault(); }
    else if (e.key === 'Backspace') { onBackspace(); e.preventDefault(); }
    else if (e.key === 'Enter') { onSubmit(); e.preventDefault(); }
    else if (e.key === 'Tab') { onHint(); e.preventDefault(); }
    else if (e.key === 'Escape') { onPause(); e.preventDefault(); }
    else if (e.key === '=') { onCopy(); e.preventDefault(); }
  });

  document.getElementById('btnMutate').addEventListener('click', onSubmit);
  document.getElementById('btnHint').addEventListener('click', onHint);
  document.getElementById('btnPurge').addEventListener('click', () => onPurge(true));
  document.getElementById('btnPause').addEventListener('click', onPause);
  // Tap the specimen to copy it into the entry and edit it, instead of retyping the whole word.
  document.getElementById('specimen').addEventListener('click', onCopy);
}
