const panel = document.getElementById('sc-output');
const button = panel?.querySelector('.sc-luxury-expand');
if (panel && button) {
  const close = () => {
    panel.classList.remove('sc-luxury-expanded');
    button.setAttribute('aria-pressed', 'false');
    button.textContent = 'Ampliar resultado';
  };
  button.hidden = false;
  button.addEventListener('click', () => {
    if (panel.classList.contains('sc-luxury-expanded')) return close();
    if (panel.hidden) return;
    panel.classList.add('sc-luxury-expanded');
    button.setAttribute('aria-pressed', 'true');
    button.textContent = 'Voltar ao editor';
    button.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.classList.contains('sc-luxury-expanded')) {
      close();
      button.focus();
    }
  });
  new MutationObserver(() => { if (panel.hidden) close(); }).observe(panel, {attributes:true, attributeFilter:['hidden']});
  window.addEventListener('beforeprint', close);
}
