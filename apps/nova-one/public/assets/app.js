
const apps=[{"name": "Bidworld Nexus", "description": "A connected marketplace and business platform."}, {"name": "Nova Book", "description": "Knowledge, documentation and organization."}, {"name": "Nova Cloud", "description": "Cloud infrastructure and operations."}, {"name": "Nova Code", "description": "Your intelligent development environment."}, {"name": "Nova Events", "description": "Event management and coordination."}, {"name": "Nova Fleet", "description": "The central command center for the NOVA ecosystem."}, {"name": "Nova Flow", "description": "Automated workflows and orchestration."}, {"name": "Nova Forge", "description": "Build, create and ship software."}, {"name": "Nova Graph", "description": "Connected data and visual intelligence."}, {"name": "Nova Hub", "description": "Your central application and integration hub."}, {"name": "Nova Identity", "description": "Identity, access and authentication."}, {"name": "Nova Iq", "description": "Intelligence, insights and analysis."}, {"name": "Nova One", "description": "Your unified NOVA productivity experience."}, {"name": "Nova Sweep", "description": "Intelligent scanning and operational workflows."}, {"name": "Nova Test", "description": "Testing, validation and quality assurance."}, {"name": "Nova Vault", "description": "Secure storage and secrets management."}];
const grid=document.getElementById('app-grid');
document.getElementById('app-count').textContent=
apps.length+' PRODUCTS IN DIRECTORY';

grid.innerHTML=apps.map((app,i)=>`
<article class="app-card">
<div class="app-icon">${app.name.replace('NOVA','N').slice(0,2)}</div>
<h3>${app.name}</h3>
<p>${app.description}</p>
<div class="app-meta">PRODUCT ${String(i+1).padStart(2,'0')} · NOVA ECOSYSTEM</div>
</article>`).join('');

const status=document.getElementById('health-status');
const detail=document.getElementById('health-detail');

async function checkHealth(){
status.textContent='Checking...';
detail.textContent='Requesting /health from this application.';
try{
const response=await fetch('/health',{cache:'no-store'});
if(!response.ok)throw new Error('HTTP '+response.status);
const data=await response.json();
status.textContent='Endpoint responding';
detail.textContent=JSON.stringify(data).slice(0,350);
}catch(error){
status.textContent='Health not verified';
detail.textContent='No successful health response: '+error.message;
}
}
document.getElementById('refresh').addEventListener('click',checkHealth);
document.getElementById('menu').addEventListener('click',()=>{
document.getElementById('sidebar').classList.toggle('open');
});
checkHealth();
