// Flip-card interactions and program-specific registration routes.
const PROGRAM_NAMES = {
  skillpass: "SkillPass",
  tropa: "Tropa Negosyo Trabaho",
  sagip: "Sagip-Trabaho",
  kahanap: "KaHanap",
  match: "Match Fund-LGU",
  tulong: "Tulong-Aral",
  dagat: "Trabahong-Dagat and Blue Enterprise Development"
};

// Prefer the office-provided local poster in /img. If it has not been uploaded
// yet, fall back to the DOLE image URL from the original prototype.
document.querySelectorAll(".flip-trigger--front img[data-fallback]").forEach((image) => {
  image.addEventListener("error", () => {
    if (image.dataset.fallbackUsed) return;
    image.dataset.fallbackUsed = "true";
    image.src = image.dataset.fallback;
  });
});

document.querySelectorAll(".flip-card").forEach((card) => {
  const triggers = card.querySelectorAll(".flip-trigger");
  const frontFace = card.querySelector(".flip-card__front");
  const backFace = card.querySelector(".flip-card__back");
  backFace.inert = true;
  triggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const isFlipped = card.classList.toggle("flipped");
      frontFace.inert = isFlipped;
      backFace.inert = !isFlipped;
      card.querySelectorAll(".flip-trigger").forEach((button) => {
        button.setAttribute("aria-pressed", String(isFlipped));
      });
    });
  });
});

// Each registration button carries its own program key in the URL. The form
// reads that key and uses the matching program title on all four pages.
document.querySelectorAll("[data-register]").forEach((link) => {
  const key = link.dataset.register;
  link.href = `/registration.html?program=${encodeURIComponent(key)}`;
  link.addEventListener("click", (event) => {
    if (!PROGRAM_NAMES[key]) {
      event.preventDefault();
      const toast = document.getElementById("site-toast");
      if (toast) {
        toast.textContent = "This program is not configured. Please contact the PESO office.";
        toast.classList.add("is-visible");
        window.setTimeout(() => toast.classList.remove("is-visible"), 4000);
      }
    }
  });
});

// Orientation is optional and separate from the official PESO registration form.
const guideButton=document.getElementById('program-guidance-button');
const guideDialog=document.getElementById('program-guidance-dialog');
if(guideButton&&guideDialog){
  guideButton.addEventListener('click',()=>guideDialog.showModal());
  document.getElementById('program-guidance-close').addEventListener('click',()=>guideDialog.close());
  guideDialog.addEventListener('click',event=>{if(event.target===guideDialog)guideDialog.close();});
}
const motionButton=document.getElementById('program-motion-button');
if(motionButton){
  let paused=false;try{paused=localStorage.getItem('tupadPauseMotion')==='1';}catch{}
  const applyMotion=()=>{document.body.classList.toggle('motion-paused',paused);motionButton.textContent=paused?'Resume floating animation':'Pause floating animation';motionButton.setAttribute('aria-pressed',String(paused));};
  applyMotion();motionButton.addEventListener('click',()=>{paused=!paused;applyMotion();try{localStorage.setItem('tupadPauseMotion',paused?'1':'0');}catch{}});
}
