// Documento offscreen: limpa a área de transferência depois de copiar uma password.
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type !== 'offscreen-clear') return;
  const t = document.getElementById('t');
  t.value = ' ';
  t.select();
  document.execCommand('copy');
});
