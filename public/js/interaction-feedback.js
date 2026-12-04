/* Non-blocking press/bounce feedback for links and buttons. No added checkmarks.
   A click never implies that a form submission has succeeded. */
(() => {
  'use strict';
  const selector='button, a[href]';
  const timers=new WeakMap();
  let pressed=null;

  const actionable=el=>!!el && !el.disabled && !el.hidden &&
    el.getAttribute('aria-disabled')!=='true' && !el.closest('[inert], [hidden]');
  const elementFor=target=>target instanceof Element ? target.closest(selector) : null;
  const release=()=>{
    pressed?.classList.remove('is-pressing');
    pressed=null;
  };

  document.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    const el=elementFor(event.target);
    if(!actionable(el))return;
    pressed=el;
    el.classList.add('tap-feedback-target','is-pressing');
  },{passive:true});
  document.addEventListener('pointerup',release,{passive:true});
  document.addEventListener('pointercancel',release,{passive:true});
  window.addEventListener('blur',release);

  document.addEventListener('click',event=>{
    const el=elementFor(event.target);
    if(!actionable(el)|| (el.tagName==='A' &&
      (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)))return;
    el.classList.add('tap-feedback-target');
    el.classList.remove('just-clicked');
    void el.offsetWidth; // Restart the animation on repeated clicks.
    el.classList.add('just-clicked');
    clearTimeout(timers.get(el));
    timers.set(el,setTimeout(()=>el.classList.remove('just-clicked'),520));
  });
})();
