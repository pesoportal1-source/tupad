// TUPAD Program Gallery v10. Public UI only; registration/database APIs unchanged.
'use strict';
(() => {
  const programNames = {
    skillpass: 'SkillPass', tropa: 'Tropa Negosyo Trabaho', sagip: 'Sagip-Trabaho',
    kahanap: 'KaHanap', match: 'Match Fund-LGU', tulong: 'Tulong-Aral',
    dagat: 'Trabahong-Dagat and Blue Enterprise Development'
  };
  const cards = [...document.querySelectorAll('.program-tile')];
  const dialog = document.getElementById('program-detail-dialog');
  const detailTitle = document.getElementById('compact-detail-title');
  const detailImage = document.getElementById('compact-detail-image');
  const detailDesc = document.getElementById('compact-detail-description');
  const detailNumber = document.getElementById('compact-detail-number');
  const detailIcon = document.getElementById('compact-detail-icon');
  const detailRegister = document.getElementById('compact-detail-register');
  const detailPosition = document.getElementById('compact-detail-position');
  const closeButton = document.getElementById('compact-detail-close');
  let currentIndex = 0;
  let returnFocusTo = null;
  // Keep a visible 'Viewed' marker for posters opened during this browser tab.
  const viewedKey='tupadViewedPrograms';
  let viewed=new Set();
  try {
    const saved=JSON.parse(sessionStorage.getItem(viewedKey) || '[]');
    if(Array.isArray(saved)) viewed=new Set(saved.filter(key=>Object.hasOwn(programNames,key)));
  } catch {}
  cards.forEach(card=>{
    if(viewed.has(card.querySelector('[data-program]')?.dataset.program))card.classList.add('is-viewed');
  });


  // Original poster URLs remain as fallbacks when an office image is unavailable.
  document.querySelectorAll('img[data-fallback]').forEach(img => {
    img.addEventListener('error', () => {
      if (img.dataset.fallbackUsed) return;
      img.dataset.fallbackUsed = 'true';
      img.src = img.dataset.fallback;
    });
  });

  function showProgram(index) {
    currentIndex = (index + cards.length) % cards.length;
    const card = cards[currentIndex];
    const key = card.querySelector('[data-program]')?.dataset.program;
    if (!programNames[key]) return;
    cards.forEach(item=>{
      const selected=item===card;
      item.classList.toggle('is-selected',selected);
      item.querySelector('.flip-trigger--front')?.setAttribute('aria-pressed',String(selected));
    });
    viewed.add(key);
    card.classList.add('is-viewed');
    try {sessionStorage.setItem(viewedKey,JSON.stringify([...viewed]));} catch {}

    const image = card.querySelector('.flip-trigger--front img');
    detailTitle.textContent = programNames[key];
    detailDesc.textContent = card.querySelector('.back-desc')?.textContent.trim() || '';
    detailNumber.textContent = `PATHWAY ${String(currentIndex + 1).padStart(2,'0')} OF 07`;
    detailPosition.textContent = `${currentIndex + 1} of ${cards.length}`;
    detailImage.src = image?.currentSrc || image?.src || '';
    detailImage.alt = `${programNames[key]} official program poster`;
    detailImage.onerror = () => {
      if (image?.dataset.fallback) detailImage.src = image.dataset.fallback;
      detailImage.onerror = null;
    };
    const icon = card.querySelector('.back-icon svg');
    detailIcon.replaceChildren(...(icon ? [icon.cloneNode(true)] : []));
    detailRegister.href = `/register?program=${encodeURIComponent(key)}`;
    detailRegister.setAttribute('aria-label', `Register for ${programNames[key]}`);
  }

  cards.forEach((card, index) => {
    // The full description is shown in the dialog; tiny cards never hide text.
    const trigger = card.querySelector('.flip-trigger--front');
    trigger?.addEventListener('click', () => {
      returnFocusTo = trigger;
      showProgram(index);
      dialog.showModal();
      closeButton.focus();
    });
    card.querySelector('.program-tile__meta')?.addEventListener('click', () => trigger?.click());
  });

  const closeDetail = () => dialog.close();
  closeButton?.addEventListener('click', closeDetail);
  document.getElementById('compact-detail-prev')?.addEventListener('click', () => showProgram(currentIndex - 1));
  document.getElementById('compact-detail-next')?.addEventListener('click', () => showProgram(currentIndex + 1));
  dialog?.addEventListener('click', e => { if (e.target === dialog) closeDetail(); });
  dialog?.addEventListener('close', () => {
    cards.forEach(card=>{
      card.classList.remove('is-selected');
      card.querySelector('.flip-trigger--front')?.setAttribute('aria-pressed','false');
    });
    returnFocusTo?.focus();
    returnFocusTo=null;
  });
  dialog?.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); showProgram(currentIndex + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); showProgram(currentIndex - 1); }
  });

  // Keyword search is optional. Default view always displays all seven programs.
  const search = document.getElementById('program-search');
  const resultCount = document.getElementById('program-result-count');
  const emptyState = document.getElementById('program-empty');
  function filterPrograms() {
    const query = (search?.value || '').trim().toLocaleLowerCase();
    let shown = 0;
    cards.forEach(card => {
      const haystack = `${card.dataset.search || ''} ${card.querySelector('.back-desc')?.textContent || ''}`.toLocaleLowerCase();
      const found = !query || haystack.includes(query);
      card.hidden = !found;
      if (found) shown++;
    });
    if (resultCount) resultCount.textContent = String(shown);
    if (emptyState) emptyState.hidden = shown !== 0;
  }
  search?.addEventListener('input', filterPrograms);
  document.getElementById('program-reset')?.addEventListener('click', () => {
    if (search) search.value = '';
    filterPrograms();
    search?.focus();
  });
  filterPrograms();

  // Full program guidance remains available as a separate accessible dialog.
  const guide = document.getElementById('program-guidance-dialog');
  const openGuide = document.getElementById('program-guidance-button');
  openGuide?.addEventListener('click', () => guide?.showModal());
  document.getElementById('program-guidance-close')?.addEventListener('click', () => guide?.close());
  guide?.addEventListener('click', e => { if (e.target === guide) guide.close(); });
})();
