// Runs before the first paint, so that a saved look and the welcome note do not change the page after it appeared.
try {
  const {dataset} = document.documentElement, look = JSON.parse(localStorage.getItem('boombox.look.v1'));
  if (look) { dataset.theme = look.theme; dataset.text = look.textSize; }
  if (localStorage.getItem('boombox.welcome.v1') === 'seen') dataset.welcomed = '';
} catch { /* Without storage the page starts with its defaults. */ }
