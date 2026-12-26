const panel = document.getElementById('sc-output');
const button = panel?.querySelector('.sc-luxury-expand');
if (panel && button) {
  const input = document.getElementById('sc-input');
  let restoreScroll = null;
  const close = () => {
    panel.classList.remove('sc-luxury-expanded');
    button.setAttribute('aria-pressed', 'false');
    button.textContent = 'Ampliar resultado';
    if (restoreScroll !== null) {
      const position = restoreScroll;
      restoreScroll = null;
      if (!panel.hidden) window.scrollTo({top:position, behavior:'instant'});
    }
  };
  button.hidden = false;
  button.addEventListener('click', () => {
    if (panel.classList.contains('sc-luxury-expanded')) return close();
    if (panel.hidden) return;
    restoreScroll = window.scrollY;
    panel.classList.add('sc-luxury-expanded');
    button.setAttribute('aria-pressed', 'true');
    button.textContent = 'Voltar ao editor';
    button.focus({preventScroll:true});
    panel.scrollIntoView({block:'start',behavior:'instant'});
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape' && panel.classList.contains('sc-luxury-expanded')) {
      event.preventDefault();
      event.stopPropagation();
      close();
      button.focus({preventScroll:true});
    }
  });
  new MutationObserver(() => { if (panel.hidden) {
    const wasExpanded = panel.classList.contains('sc-luxury-expanded');
    close();
    if (wasExpanded && input && !input.hidden) input.focus({preventScroll:true});
  } }).observe(panel, {attributes:true, attributeFilter:['hidden']});
  window.addEventListener('beforeprint', close);
}
