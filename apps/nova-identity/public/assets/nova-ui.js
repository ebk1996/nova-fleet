
(() => {
 const app=window.NOVA_APP;
 const $=s=>document.querySelector(s);
 const toast=(message)=>{const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(window.__novaToast);window.__novaToast=setTimeout(()=>el.classList.remove('show'),2600)};
 const sidebar=$('#sidebar');
 $('#menu')?.addEventListener('click',()=>sidebar.classList.toggle('open'));
 $('#theme')?.addEventListener('click',()=>{document.body.classList.toggle('retro');const on=document.body.classList.contains('retro');localStorage.setItem('nova-theme',on?'retro':'dark');toast(on?'Retro theme enabled':'Dark theme enabled')});
 if(localStorage.getItem('nova-theme')==='retro')document.body.classList.add('retro');
 $('#refresh')?.addEventListener('click',checkHealth);
 async function checkHealth(){
   const status=$('#health-status'), detail=$('#health-detail');
   status.textContent='Checking endpoint…';
   try{
     const r=await fetch('/health',{cache:'no-store',headers:{'Accept':'application/json'}});
     if(!r.ok)throw new Error('HTTP '+r.status);
     const data=await r.json();
     status.textContent='Endpoint responding';
     detail.textContent=typeof data==='object'?JSON.stringify(data).slice(0,240):String(data).slice(0,240);
   }catch(e){status.textContent='Not verified';detail.textContent=e.message; }
 }
 checkHealth();
 const search=$('#app-search');
 search?.addEventListener('input',()=>{
   const q=search.value.toLowerCase();
   document.querySelectorAll('.directory-card').forEach(card=>{
     card.hidden=!card.textContent.toLowerCase().includes(q);
   });
 });
 document.querySelectorAll('[data-action]').forEach(el=>el.addEventListener('click',()=>{
   const action=el.dataset.action;
   if(action==='directory')$('#directory-section')?.scrollIntoView({behavior:'smooth'});
   else if(action==='modules')$('#modules-section')?.scrollIntoView({behavior:'smooth'});
   else toast(el.dataset.message||'This workspace section is ready for its connected feature.');
 }));
 document.querySelectorAll('.directory-card').forEach(card=>{
   card.addEventListener('click',()=>{sidebar.classList.remove('open')});
 });
})();
