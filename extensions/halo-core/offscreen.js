// Copie dans le presse-papiers (un service worker n'y a pas accès directement)
chrome.runtime.onMessage.addListener(msg => {
  if (!msg || msg.type !== "halo-copy") return;
  const t = document.getElementById("t");
  t.value = msg.text;
  t.select();
  document.execCommand("copy");
});
