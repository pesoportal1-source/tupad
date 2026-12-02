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
// Searching and category browsing are purely client-side. All seven cards stay
// in the document, and program identifiers / form links are unchanged.
const searchInput = document.getElementById('program-search');
const filterButtons = [...document.querySelectorAll('[data-program-filter]')];
const programTiles = [...document.querySelectorAll('.program-tile')];
const resultCount = document.getElementById('program-result-count');
const emptyState = document.getElementById('program-empty');
let activeCategory = 'all';
function updateProgramResults() {
  const needle = (searchInput?.value || '').trim().toLocaleLowerCase();
  let visible = 0;
  for (const tile of programTiles) {
    const searchable = [tile.dataset.search, tile.querySelector('.back-desc')?.textContent || ''].join(' ').toLocaleLowerCase();
    const matches = (activeCategory === 'all' || tile.dataset.category === activeCategory) && (!needle || searchable.includes(needle));
    tile.hidden = !matches;
    if (matches) visible++;
  }
  if (resultCount) resultCount.textContent = String(visible);
  if (emptyState) emptyState.hidden = visible !== 0;
}
searchInput?.addEventListener('input', updateProgramResults);
filterButtons.forEach((button) => button.addEventListener('click', () => {
  activeCategory = button.dataset.programFilter;
  filterButtons.forEach((item) => {
    const selected = item === button;
    item.classList.toggle('is-active', selected);
    item.setAttribute('aria-pressed', String(selected));
  });
  updateProgramResults();
}));
document.getElementById('program-reset')?.addEventListener('click', () => {
  if (searchInput) searchInput.value = '';
  filterButtons.find((button) => button.dataset.programFilter === 'all')?.click();
  searchInput?.focus();
});
updateProgramResults();

// Motion is OFF by default to avoid dizziness. Optional gentle movement can
// be enabled explicitly, and respects the system's reduced-motion preference.
const motionButton = document.getElementById('program-motion-button');
if (motionButton) {
  let enabled = false;
  try { enabled = localStorage.getItem('tupadGentleMotion') === '1'; } catch {}
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) enabled = false;
  const sync = () => {
    document.body.classList.toggle('motion-enabled', enabled);
    motionButton.textContent = enabled ? 'Pause gentle motion' : 'Enable gentle motion';
    motionButton.setAttribute('aria-pressed', String(enabled));
  };
  sync();
  motionButton.addEventListener('click', () => {
    enabled = !enabled;
    sync();
    try { localStorage.setItem('tupadGentleMotion', enabled ? '1' : '0'); } catch {}
  });
}
