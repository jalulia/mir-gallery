(()=>{'use strict';
const config=window.MirCollaboration||{},LEGACY='mir-gallery:access:v1',MAX_FILE=5*1024*1024;
const pages=[...document.querySelectorAll('section.page')];
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function encode(buffer){let s='';for(const n of new Uint8Array(buffer))s+=String.fromCharCode(n);return btoa(s)}
// This verifier already exists in the public function source; it cannot authorize a submission.
const REVIEW_PROOF='6049f74b4a8e96aca7dd49fce6ce7745a3ee800b926073bd8722982234820bdf';
let reviewToken=null;
const draftListeners=[];
const enc=new TextEncoder();
async function isReviewToken(value){const proof=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('Bearer '+value)));return Array.from(proof,x=>x.toString(16).padStart(2,'0')).join('')===REVIEW_PROOF}
async function unlockReview(input){let value=input.value;input.value='';if(reviewToken&&!value)return reviewToken;if(!value)throw Error('review_required');
 const material=await crypto.subtle.importKey('raw',enc.encode(value),'PBKDF2',false,['deriveBits']);value='';
 const token=encode(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('mir-gallery-shared-library-2026-v1'),iterations:600000,hash:'SHA-256'},material,256));
 if(!await isReviewToken(token))throw Error('review_wrong');reviewToken=token;return token;
}
async function key(){if(!reviewToken)throw Error('review_required');return crypto.subtle.importKey('raw',decode(reviewToken),'AES-GCM',false,['encrypt','decrypt'])}
function announceUnlock(){for(const notify of draftListeners)notify()}
window.addEventListener('mir-review-lock',()=>{reviewToken=null});
for(const page of pages){
 const slug=page.id.replace(/^page-/,''),host=page.querySelector('.article')||page.querySelector('.main')||page;
 const panel=document.createElement('section');panel.className='mir-feedback';panel.setAttribute('aria-labelledby','review-'+slug);
 panel.innerHTML=`<h2 id="review-${slug}">Submit for review</h2><form><div class="mir-fields"><label>Name<input name="author" maxlength="100" autocomplete="name" placeholder="Your name or Mir"></label><label>What is it?<input name="title" maxlength="160" required placeholder="A note, correction, proposed update…"></label></div><label class="mir-paste">Paste text<textarea name="note" maxlength="16000" placeholder="Your feedback or proposed update"></textarea></label><details class="mir-review-access"><summary>Review password</summary><label>Existing review password <input name="reviewPassword" type="password" maxlength="256" autocomplete="current-password"></label><button type="button" data-draft>Unlock saved draft</button><small>Use the existing review password to submit or reopen a saved draft. The viewing code does not unlock either.</small></details><div class="mir-bottom"><div class="mir-upload"><input type="file" name="upload" hidden><button type="button" data-upload>Upload a file</button><span class="mir-filename"></span><button type="button" data-remove hidden aria-label="Remove attached file">Remove</button></div><button class="mir-primary" type="submit">Submit for review</button></div><p class="mir-state" role="status" aria-live="polite"></p></form>`;
 host.append(panel);const form=panel.querySelector('form'),status=panel.querySelector('.mir-state'),submit=form.querySelector('[type=submit]'),upload=form.elements.upload,filename=panel.querySelector('.mir-filename'),remove=panel.querySelector('[data-remove]');const review=form.elements.reviewPassword,reviewAccess=panel.querySelector('.mir-review-access'),draftButton=panel.querySelector('[data-draft]');let pendingId=null,file=null,timer=0,sequence=0;const draftId='mir-gallery:draft:'+location.pathname+':'+slug;
 if(!config.endpoint){submit.disabled=true;status.textContent='Review inbox is being connected.'}
 panel.querySelector('[data-upload]').onclick=()=>upload.click();
 upload.addEventListener('change',()=>{const selected=upload.files[0];if(selected&&selected.size>MAX_FILE){upload.value='';file=null;filename.textContent='';remove.hidden=true;status.textContent='Please choose a file smaller than 5 MB.';return}file=selected||null;filename.textContent=file?.name||'';remove.hidden=!file;pendingId=null;if(config.endpoint)status.textContent=''});
 remove.onclick=()=>{file=null;upload.value='';filename.textContent='';remove.hidden=true;pendingId=null};
 async function saveDraft(){const n=++sequence;try{const iv=crypto.getRandomValues(new Uint8Array(12)),ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),new TextEncoder().encode(JSON.stringify({author:form.elements.author.value,title:form.elements.title.value,note:form.elements.note.value})));if(n===sequence)localStorage.setItem(draftId,JSON.stringify({iv:encode(iv),ciphertext:encode(ciphertext)}))}catch{}}
 form.addEventListener('input',event=>{if(event.target===review)return;pendingId=null;clearTimeout(timer);if(reviewToken)timer=setTimeout(saveDraft,600)});
 async function restoreDraft(){try{const raw=localStorage.getItem(draftId);if(!raw)return;const saved=JSON.parse(raw),plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(saved.iv)},await key(),decode(saved.ciphertext)),draft=JSON.parse(new TextDecoder().decode(plain));for(const name of ['author','title','note'])if(!form.elements[name].value)form.elements[name].value=draft[name]||''}catch{}}
 draftListeners.push(restoreDraft);
 function credentialError(error){reviewAccess.open=true;status.textContent=error.message==='review_wrong'?'That review password didn’t match. Your draft has not changed.':'Enter the existing review password to continue.';review.focus()}
 draftButton.onclick=async()=>{draftButton.disabled=true;try{await unlockReview(review);await restoreDraft();announceUnlock();if(form.elements.title.value||form.elements.note.value||form.elements.author.value)await saveDraft();status.textContent='Review unlocked on this page. Typed drafts are saved on this device.'}catch(error){credentialError(error)}finally{draftButton.disabled=false}};
 form.addEventListener('submit',async event=>{event.preventDefault();if(!config.endpoint||submit.disabled)return;submit.disabled=true;try{await unlockReview(review);await restoreDraft();announceUnlock()}catch(error){credentialError(error);submit.disabled=false;return}const note=form.elements.note.value.trim();if(!note&&!file){status.textContent='Paste some text or attach a file.';form.elements.note.focus();submit.disabled=false;return}submit.disabled=true;submit.textContent='Submitting…';status.textContent='';clearTimeout(timer);await saveDraft();pendingId=pendingId||crypto.randomUUID();
 try{const body={schema_version:2,id:pendingId,author:form.elements.author.value.trim(),title:form.elements.title.value.trim(),note,page:slug,page_title:page.dataset.title||document.title,page_url:location.origin+location.pathname+'#'+slug,base_revision:config.revision||'11',upload:file?{name:file.name,type:file.type||'application/octet-stream',bytes:file.size,base64:encode(await file.arrayBuffer())}:null};
 const token=reviewToken;if(!token)throw Error();const response=await fetch(config.endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});if(response.status===401){reviewToken=null;throw Error('review_wrong')}if(!response.ok)throw Error();const result=await response.json();if(result.id!==pendingId)throw Error();sequence++;form.reset();file=null;filename.textContent='';remove.hidden=true;pendingId=null;try{localStorage.removeItem(draftId)}catch{}status.textContent='Submitted for review. Thank you.';
 }catch(error){if(error.message==='review_wrong')credentialError(error);else status.textContent='Couldn’t submit. Your text is still here—please try again.'}finally{submit.disabled=false;submit.textContent='Submit for review'}});
}
(async()=>{try{const token=sessionStorage.getItem(LEGACY);if(token&&await isReviewToken(token)){reviewToken=token;announceUnlock()}}catch{}})();
})();
