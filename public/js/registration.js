(() => {
  "use strict";

  const PROGRAMS = {
    skillpass: "SkillPass",
    tropa: "Tropa Negosyo Trabaho",
    sagip: "Sagip-Trabaho",
    kahanap: "KaHanap",
    match: "Match Fund-LGU",
    tulong: "Tulong-Aral",
    dagat: "Trabahong-Dagat and Blue Enterprise Development"
  };
  const params = new URLSearchParams(window.location.search);
  const requestedProgramKey = params.get("program");
  if (!requestedProgramKey || !Object.prototype.hasOwnProperty.call(PROGRAMS, requestedProgramKey)) {
    window.location.replace("/programs");
    return;
  }
  const programKey = requestedProgramKey;
  const programName = PROGRAMS[programKey];
  document.title = `${programName} Registration | TUPAD – Rosario PESO`;
  document.getElementById("selected-program-title").textContent = programName;

  const form = document.getElementById("tupad-application");
  const pages = [...document.querySelectorAll(".form-page")];
  const stepButtons = [...document.querySelectorAll("[data-step-jump]")];
  const previousButton = document.getElementById("previous-page");
  const nextButton = document.getElementById("next-page");
  const submitButton = document.getElementById("submit-application");
  const pageCount = document.getElementById("page-count");
  const saveStatus = document.getElementById("save-status");
  const toast = document.getElementById("site-toast");
  const overlay = document.getElementById("submission-overlay");
  const canvas = document.getElementById("signature-canvas");
  const signatureContext = canvas.getContext("2d");

  const buildCell = (name, type = "text", aria = "") => {
    if (type === "date") return `<input type="date" name="${name}" aria-label="${aria}">`;
    return `<input type="text" name="${name}" maxlength="180" aria-label="${aria}" autocomplete="off">`;
  };

  const educationLevels = ["Elementary", "Secondary", "Tertiary", "Graduate Studies"];
  document.getElementById("education-rows").innerHTML = educationLevels.map((level, i) => {
    const key = ["elementary", "secondary", "tertiary", "graduate"][i];
    return `<tr><th>${level}</th>
      <td>${buildCell(`education_${key}_school`, "text", `${level} school`)}</td>
      <td>${buildCell(`education_${key}_course`, "text", `${level} course`)}</td>
      <td>${buildCell(`education_${key}_yearGraduated`, "text", `${level} year graduated`)}</td>
      <td>${buildCell(`education_${key}_undergradLevel`, "text", `${level} undergraduate level`)}</td>
      <td>${buildCell(`education_${key}_lastAttended`, "text", `${level} year last attended`)}</td>
      <td>${buildCell(`education_${key}_awards`, "text", `${level} awards received`)}</td></tr>`;
  }).join("");

  document.getElementById("training-rows").innerHTML = Array.from({ length: 4 }, (_, i) => {
    const n = i + 1;
    return `<tr><th>${n}.</th><td>${buildCell(`training_${n}_course`, "text", `Training course ${n}`)}</td>
      <td>${buildCell(`training_${n}_duration`, "text", `Training duration ${n}`)}</td>
      <td>${buildCell(`training_${n}_institution`, "text", `Training institution ${n}`)}</td>
      <td>${buildCell(`training_${n}_certificate`, "text", `Training certificate ${n}`)}</td></tr>`;
  }).join("");

  document.getElementById("license-rows").innerHTML = Array.from({ length: 2 }, (_, i) => {
    const n = i + 1;
    return `<tr><td>${buildCell(`eligibility_${n}_title`, "text", `Civil service eligibility ${n}`)}</td>
      <td>${buildCell(`eligibility_${n}_rating`, "text", `Eligibility rating ${n}`)}</td>
      <td>${buildCell(`eligibility_${n}_examDate`, "date", `Date of examination ${n}`)}</td>
      <td>${buildCell(`license_${n}_title`, "text", `Professional license ${n}`)}</td>
      <td>${buildCell(`license_${n}_validUntil`, "date", `License valid until ${n}`)}</td></tr>`;
  }).join("");

  document.getElementById("experience-rows").innerHTML = Array.from({ length: 5 }, (_, i) => {
    const n = i + 1;
    return `<tr><td>${buildCell(`experience_${n}_company`, "text", `Company name ${n}`)}</td>
      <td>${buildCell(`experience_${n}_address`, "text", `Company address ${n}`)}</td>
      <td>${buildCell(`experience_${n}_position`, "text", `Position ${n}`)}</td>
      <td>${buildCell(`experience_${n}_dates`, "text", `Inclusive dates ${n}`)}</td>
      <td>${buildCell(`experience_${n}_status`, "text", `Employment status ${n}`)}</td></tr>`;
  }).join("");

  // Only an unguessable, short-lived draft access key is stored in sessionStorage.
  // Applicant names, IDs and signatures live encrypted in PostgreSQL, never in localStorage.
  const draftSessionKey = `tupadServerDraft:${programKey}`;
  const oldDraftId = (() => { try {return sessionStorage.getItem(`tupadDraftId:${programKey}`);}catch{return null;} })();
  let draftId = window.crypto?.randomUUID?.() || `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  let draftHandle = null;
  let currentPage = 0;
  let saveTimer = null;
  let saveQueue = Promise.resolve();
  let toastTimer = null;
  let signatureDrawn = false;
  let isSubmitting = false;
  let submissionComplete = false;
  let restoring = true;

  function showToast(message, type = "info") {
    toast.textContent = message;
    toast.dataset.type = type;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 5200);
  }

  function localDate() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function serializeForm() {
    const result = {};
    [...form.elements].forEach((control) => {
      if (!control.name || control.name === "website" || control.disabled) return;
      if (control.type === "radio") {
        if (control.checked) result[control.name] = control.value;
        else if (!(control.name in result)) result[control.name] = "";
      } else if (control.type === "checkbox") {
        if (!Array.isArray(result[control.name])) result[control.name] = [];
        if (control.checked) result[control.name].push(control.value);
      } else if (control.type !== "submit" && control.type !== "button") {
        result[control.name] = control.value;
      }
    });
    return result;
  }

  function snapshot() {
    return {version:3,programKey,savedAt:new Date().toISOString(),page:currentPage,
      data:serializeForm(),signature:signatureDrawn?canvas.toDataURL('image/png'):''};
  }
  function getSavedHandle() {try{return JSON.parse(sessionStorage.getItem(draftSessionKey)||'null');}catch{return null;}}
  function setSavedHandle(handle) {try{handle?sessionStorage.setItem(draftSessionKey,JSON.stringify(handle)):sessionStorage.removeItem(draftSessionKey);}catch{}}
  async function createServerDraft() {
    const response=await fetch('/api/drafts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({programKey})});
    if(!response.ok)throw Error('Secure draft storage is currently unavailable. Please contact Rosario PESO.');
    const handle=await response.json();
    draftHandle={id:handle.id,token:handle.token};draftId=handle.id;setSavedHandle(draftHandle);
    return draftHandle;
  }
  async function draftRequest(method,handle,body) {
    return fetch(`/api/drafts/${encodeURIComponent(handle.id)}`,{method,
      headers:{Authorization:`Bearer ${handle.token}`,...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{})});
  }
  async function persistDraftNow() {
    if(submissionComplete||restoring||!draftHandle)return;
    const handle=draftHandle,content=snapshot();
    // All writes are serialized; a slow response cannot overwrite a more recent draft.
    saveQueue=saveQueue.catch(()=>{}).then(async()=>{
      if(submissionComplete||handle!==draftHandle)return;
      const response=await draftRequest('PUT',handle,{programKey,snapshot:content});
      if(!response.ok)throw Error('Secure draft save failed. Check your connection.');
      saveStatus.textContent=`Secure draft saved · ${new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`;
    });
    try{await saveQueue;}catch(e){saveStatus.textContent=e.message;}
  }
  function saveDraft(immediate=false) {
    if(submissionComplete||restoring)return;
    clearTimeout(saveTimer);
    if(immediate){void persistDraftNow();return;}
    saveTimer=setTimeout(()=>void persistDraftNow(),900);
  }
  async function restoreDraft() {
    restoring=true;
    let handle=getSavedHandle(),saved=null;
    if(handle?.id&&handle?.token){
      try{const response=await draftRequest('GET',handle);if(response.ok)saved=(await response.json()).snapshot;else handle=null;}
      catch{saveStatus.textContent='Could not connect to your secure draft. Check your connection.';restoring=false;showPage(0,false,false);return;}
    }
    if(!handle){
      await createServerDraft();
      // Migrate the previous localStorage draft once, then delete sensitive browser data.
      try{
        const legacyKey=oldDraftId?`tupadDraft:${programKey}:${oldDraftId}`:null;
        const legacy=legacyKey?JSON.parse(localStorage.getItem(legacyKey)||'null'):null;
        if(legacy?.data&&legacy.programKey===programKey){
          saved={...legacy,version:3,programKey};
          const response=await draftRequest('PUT',draftHandle,{programKey,snapshot:saved});
          if(response.ok)localStorage.removeItem(legacyKey);
        }
      }catch{ /* An old browser draft is optional. */ }
    }else{draftHandle=handle;draftId=handle.id;}
    if(saved?.data){
      Object.entries(saved.data).forEach(([name,value])=>{
        const controls=[...form.elements].filter(control=>control.name===name);
        controls.forEach(control=>{
          if(control.type==='checkbox')control.checked=Array.isArray(value)?value.includes(control.value):Boolean(value);
          else if(control.type==='radio')control.checked=control.value===value;
          else control.value=value??'';
        });
      });
      if(saved.signature)await loadSignature(saved.signature);
      if(Number.isInteger(saved.page)&&saved.page>=0&&saved.page<pages.length)currentPage=saved.page;
      saveStatus.textContent='Secure draft restored';
    }else{
      const field=form.elements.namedItem('certificationDate');if(field)field.value=localDate();
      saveStatus.textContent='Secure draft ready';
    }
    updateEmploymentFields();restoring=false;showPage(currentPage,false,false);
  }

  function updateEmploymentFields() {
    const status = form.querySelector('input[name="employmentStatus"]:checked')?.value || "";
    const employed = document.getElementById("employed-details");
    const unemployed = document.getElementById("unemployed-details");
    employed.querySelectorAll("input").forEach((input) => { input.disabled = status !== "Employed"; });
    unemployed.querySelectorAll("input").forEach((input) => { input.disabled = status !== "Unemployed"; });
    employed.style.opacity = status === "Employed" ? "1" : ".52";
    unemployed.style.opacity = status === "Unemployed" ? "1" : ".52";

    const abroadSelected = [...unemployed.querySelectorAll('input[value="Terminated / Laid-off (abroad)"]')].some((input) => input.checked);
    const otherSelected = [...unemployed.querySelectorAll('input[value="Others"]')].some((input) => input.checked);
    const abroadWrap = document.getElementById("abroad-country-wrap");
    const otherWrap = document.getElementById("unemployment-other-wrap");
    abroadWrap.hidden = !abroadSelected;
    otherWrap.hidden = !otherSelected;
    abroadWrap.querySelector("input").disabled = !abroadSelected || status !== "Unemployed";
    otherWrap.querySelector("input").disabled = !otherSelected || status !== "Unemployed";
  }

  function showPage(index, scroll = true, save = true) {
    currentPage = Math.max(0, Math.min(pages.length - 1, index));
    pages.forEach((page, i) => {
      const active = i === currentPage;
      page.hidden = !active;
      page.classList.toggle("is-active", active);
    });
    stepButtons.forEach((button, i) => {
      button.classList.toggle("is-active", i === currentPage);
      button.classList.toggle("is-complete", i < currentPage);
      if (i === currentPage) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    previousButton.disabled = currentPage === 0;
    nextButton.hidden = currentPage === pages.length - 1;
    submitButton.hidden = currentPage !== pages.length - 1;
    pageCount.textContent = `Page ${currentPage + 1} of ${pages.length}`;
    if (save) saveDraft(true);
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function validatePage(index) {
    const page = pages[index];
    const invalid = [...page.querySelectorAll("input, select, textarea")]
      .filter((control) => !control.disabled && !control.checkValidity());
    if (invalid.length) {
      invalid[0].setAttribute("aria-invalid", "true");
      invalid[0].reportValidity();
      invalid[0].focus({ preventScroll: false });
      showToast("Please complete the highlighted required field before continuing.", "error");
      return false;
    }
    return true;
  }

  previousButton.addEventListener("click", () => showPage(currentPage - 1));
  nextButton.addEventListener("click", () => {
    if (validatePage(currentPage)) showPage(currentPage + 1);
  });
  stepButtons.forEach((button) => button.addEventListener("click", () => {
    const target = Number(button.dataset.stepJump);
    if (target < currentPage) showPage(target);
    else if (target === currentPage + 1 && validatePage(currentPage)) showPage(target);
  }));

  form.addEventListener("change", (event) => {
    if (event.target.name === "employmentStatus" || event.target.name === "unemploymentReasons") updateEmploymentFields();
    saveDraft();
  });
  form.addEventListener("input", (event) => {
    event.target?.removeAttribute?.("aria-invalid");
    saveDraft();
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveDraft(true); });

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height)
    };
  }
  let drawing = false;
  canvas.addEventListener("pointerdown", (event) => {
    drawing = true;
    canvas.setPointerCapture(event.pointerId);
    const point = canvasPoint(event);
    signatureContext.beginPath();
    signatureContext.moveTo(point.x, point.y);
    signatureContext.lineTo(point.x + 0.2, point.y + 0.2);
    signatureContext.lineWidth = 4;
    signatureContext.lineCap = "round";
    signatureContext.lineJoin = "round";
    signatureContext.strokeStyle = "#101010";
    signatureContext.stroke();
    signatureDrawn = true;
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drawing) return;
    const point = canvasPoint(event);
    signatureContext.lineTo(point.x, point.y);
    signatureContext.stroke();
    saveDraft();
  });
  const stopDrawing = () => { if (drawing) { drawing = false; signatureContext.closePath(); saveDraft(); } };
  canvas.addEventListener("pointerup", stopDrawing);
  canvas.addEventListener("pointercancel", stopDrawing);
  canvas.addEventListener("lostpointercapture", stopDrawing);

  function loadSignature(dataUrl) {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        signatureContext.clearRect(0, 0, canvas.width, canvas.height);
        signatureContext.drawImage(image, 0, 0, canvas.width, canvas.height);
        signatureDrawn = true;
        resolve();
      };
      image.onerror = () => resolve();
      image.src = dataUrl;
    });
  }
  document.getElementById("clear-signature").addEventListener("click", () => {
    signatureContext.clearRect(0, 0, canvas.width, canvas.height);
    signatureDrawn = false;
    saveDraft();
  });

  document.getElementById("new-application").addEventListener("click", async () => {
    if (submissionComplete) { window.location.assign(`/register?program=${encodeURIComponent(programKey)}`); return; }
    if (!window.confirm('Start a new applicant form? The current secure draft for this tab will be permanently deleted.')) return;
    clearTimeout(saveTimer);
    const oldHandle=draftHandle;
    draftHandle=null;setSavedHandle(null);
    if(oldHandle){try{await saveQueue;await draftRequest('DELETE',oldHandle);}catch{showToast('The previous draft could not be deleted. Contact PESO if this device is shared.','error');}}
    form.reset();signatureContext.clearRect(0,0,canvas.width,canvas.height);signatureDrawn=false;
    form.elements.namedItem('certificationDate').value=localDate();updateEmploymentFields();
    try{await createServerDraft();saveStatus.textContent='New secure draft ready';}catch(error){saveStatus.textContent=error.message;showToast(error.message,'error');}
    showPage(0);
  });

  function fullName(data) {
    return [data.surname, data.firstName, data.middleName, data.suffix].filter(Boolean).join(" ").trim();
  }

  const reviewDialog = document.getElementById('application-review');
  const confirmationButton = document.getElementById('confirm-submit');
  const reviewSummary = document.getElementById('review-summary');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if(isSubmitting||submissionComplete)return;
    if(form.elements.namedItem('website').value)return;
    if(currentPage!==pages.length-1){if(validatePage(currentPage))showPage(currentPage+1);return;}
    if(!validatePage(3))return;
    const invalidPage=pages.findIndex(page=>[...page.querySelectorAll('input,select,textarea')].some(control=>!control.disabled&&!control.checkValidity()));
    if(invalidPage>=0){showPage(invalidPage);validatePage(invalidPage);return;}
    if(!signatureDrawn){showToast('Please draw your signature before submitting.','error');canvas.scrollIntoView({behavior:'smooth',block:'center'});return;}
    const data=serializeForm();
    reviewSummary.replaceChildren();
    for(const [label,value] of [
      ['Program',programName],['Applicant name',fullName(data)],['Date of birth',data.dateOfBirth],
      ['Contact number',data.contactNumber],['Email',data.email||'Not provided'],
      ['Barangay',data.addressBarangay||data.barangay||'Not provided'],
      ['Employment status',data.employmentStatus||'Not provided']]){
      const box=document.createElement('div'),key=document.createElement('dt'),text=document.createElement('dd');
      key.textContent=label;text.textContent=value||'Not provided';box.append(key,text);reviewSummary.append(box);
    }
    reviewDialog.showModal();
  });
  document.getElementById('edit-review').addEventListener('click',()=>reviewDialog.close());
  confirmationButton.addEventListener('click',async () => {
    reviewDialog.close();
    if(isSubmitting||submissionComplete)return;
    if(!draftHandle){showToast('The secure draft has not connected yet. Try again after it is ready.','error');return;}
    const data=serializeForm();
    const payload={programKey,programName,submissionId:draftId,applicantName:fullName(data),data,
      signatureData:canvas.toDataURL('image/png'),submittedFrom:'Rosario PESO website'};
    clearTimeout(saveTimer);
    isSubmitting=true;form.setAttribute('aria-busy','true');overlay.hidden=false;submitButton.disabled=true;
    const confirmationLabel=confirmationButton.textContent;
    confirmationButton.disabled=true;
    confirmationButton.textContent='Submitting…';
    confirmationButton.setAttribute('aria-busy','true');
    try {
      await persistDraftNow();
      const response=await fetch('/api/applications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(result.message||'Submission could not be completed. Your secure draft is retained.');
      submissionComplete=true;clearTimeout(saveTimer);
      const handle=draftHandle;draftHandle=null;setSavedHandle(null);
      if(handle)void draftRequest('DELETE',handle).catch(()=>{});
      showSuccess(result.applicationId||'',result.receiptToken||'',result.duplicateReview);
    }catch(error){showToast(error.message||'Unable to submit. Your secure draft is retained.','error');}
    finally{
      overlay.hidden=true;form.removeAttribute('aria-busy');isSubmitting=false;submitButton.disabled=false;
      confirmationButton.disabled=false;
      confirmationButton.textContent=confirmationLabel;
      confirmationButton.removeAttribute('aria-busy');
    }
  });
  function showSuccess(applicationId,receiptToken,duplicateReview) {
    const main=document.querySelector('.registration-main');
    main.replaceChildren();const section=document.createElement('section');section.className='submission-success';section.setAttribute('role','status');
    const check=document.createElement('div');check.className='success-check';check.textContent='✓';
    const h=document.createElement('h1');h.textContent='Application successfully received!';
    const program=document.createElement('p');program.textContent=`Your ${programName} application has been securely recorded for PESO review.`;
    const ref=document.createElement('p');ref.className='application-reference';ref.textContent=`Reference No.: ${applicationId}`;
    const note=document.createElement('p');note.textContent=duplicateReview?'Your application requires an additional identity/duplicate review by PESO staff. This is not an automatic rejection.':'Submission does not guarantee approval, program eligibility or benefits.';
    const download=document.createElement('button');download.className='success-back';download.type='button';download.textContent='Download PDF acknowledgment';
    download.addEventListener('click',async()=>{
      download.disabled=true;
      const downloadLabel=download.textContent;
      download.textContent='Preparing PDF…';
      download.setAttribute('aria-busy','true');
      try{const response=await fetch(`/api/receipts/${encodeURIComponent(applicationId)}`,{headers:{Authorization:`Bearer ${receiptToken}`}});
        if(!response.ok)throw Error('Unable to retrieve PDF receipt.');
        const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`${applicationId}.pdf`;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
      }catch(error){showToast(error.message,'error');}finally{
        download.disabled=false;download.removeAttribute('aria-busy');download.textContent=downloadLabel;
      }
    });
    const back=document.createElement('a');back.className='success-back';back.href='/programs';back.textContent='Return to Program Selection';
    section.append(check,h,program,ref,note,download,back);main.append(section);window.scrollTo({top:0,behavior:'smooth'});
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }

  // Set a sensible default date without overwriting an existing saved draft.
  if (!form.elements.namedItem("certificationDate").value) form.elements.namedItem("certificationDate").value = localDate();
  const dateOfBirth = form.elements.namedItem("dateOfBirth");
  if (dateOfBirth) dateOfBirth.max = localDate();
  // Small-screen tables are rendered as labeled cards without altering the PESO fields.
  document.querySelectorAll(".form-table tbody td").forEach((cell) => {
    const input=cell.querySelector("input");if(input)cell.dataset.label=input.getAttribute("aria-label")||"Form field";
  });
  void restoreDraft().then(() => updateEmploymentFields()).catch((error) => {
    restoring = false;
    showPage(0, false, false);
    saveStatus.textContent = "Registration temporarily unavailable — secure storage is offline.";
    form.inert = true;
    showToast('Registration is temporarily unavailable. Please return when secure storage is connected.','error');
    console.warn("Could not restore saved draft:", error);
  });
})();
