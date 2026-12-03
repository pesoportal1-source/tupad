/* Small, non-blocking visual acknowledgment for clicks and keyboard activation.
   Never modifies navigation, form validation, or submission behavior. */
(() => {
  'use strict';
  const selector='button, a[href]';
  const timers=new WeakMap();
  let pressed=null;
  const actionable=el=>!!el && !el.disabled && !el.hidden &&
    el.getAttribute('aria-disabled')!=='true' && !el.closest('[inert], [hidden]');
  const elementFor=target=>target instanceof Element ? target.closest(selector) : null;

  document.addEventListener('pointerdown',event=>{
    const el=elementFor(event.target);
    if(!actionable(el))return;
    pressed=el;
    el.classList.add('tap-feedback-target','is-pressing');
  },{passive:true});
  const release=()=>{ pressed?.classList.remove('is-pressing');pressed=null; };
  document.addEventListener('pointerup',release,{passive:true});
  document.addEventListener('pointercancel',release,{passive:true});
  window.addEventListener('blur',release);

  document.addEventListener('click',event=>{
    const el=elementFor(event.target);
    if(!actionable(el) || (el.tagName==='A' && (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)))return;
    el.classList.add('tap-feedback-target');
    el.classList.remove('just-clicked');
    // Restart the animation if someone clicks the same button again.
    void el.offsetWidth;
    el.classList.add('just-clicked');
    const current=el.querySelector(':scope > .tap-feedback-marker');
    current?.remove();
    const marker=document.createElement('span');
    const isSubmit=el.matches('#submit-application,#confirm-submit');
    marker.className='tap-feedback-marker'+(isSubmit?' is-pending':'');
    marker.textContent=isSubmit?'…':'✓';
    marker.setAttribute('aria-hidden','true');
    el.append(marker);
    clearTimeout(timers.get(el));
    timers.set(el,setTimeout(()=>{
      marker.remove();
      el.classList.remove('just-clicked');
    },850));
  });
})();
