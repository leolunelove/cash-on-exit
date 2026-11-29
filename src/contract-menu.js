import {SET,save} from './settings.js';
import './contracts.css';

const money=n=>Number(n).toLocaleString()+' CR';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
const key=label=>`<kbd>${label}</kbd>`;

export function createContractMenu({canvas,rig,vm,audio,game,pad,again,qa=false}){
 const menu={state:'loading',page:'play'},job=game.job;
 const root=document.createElement('div');root.id='contract-panel';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','ct-title');root.innerHTML='<div class="ct-panel-inner"></div>';document.body.append(root);const content=root.firstElementChild;
 let wasLocked=false,opened=false;
 const fallback=()=>{rig.freeLook=true;document.body.classList.add('free-look');if(menu.state==='play')document.body.classList.add('playing');};
 function lock(){
  if(qa){fallback();return;}
  try{const p=canvas.requestPointerLock?.();if(p?.catch)p.catch(fallback);if(!canvas.requestPointerLock)fallback();}catch{fallback();}
 }
 function show(page){
  menu.page=page;root.dataset.page=page;root.hidden=false;root.scrollTop=0;document.body.classList.add('menu');document.body.classList.remove('playing');rig.keys.clear();rig.aiming=false;vm.triggerHeld=false;pad.off=true;delete root.dataset.outcome;
  if(page==='pause'){
   content.innerHTML=`<p class="ct-context">${escape(game.map?.name??job.location)}</p><h1 id="ct-title">Paused</h1><p class="ct-description">${escape(job.title)}</p><div class="ct-actions"><button class="ct-primary" data-ct="resume">Resume</button><button data-ct="controls">Controls</button><a href="?safehouse">Return to safehouse</a></div><p class="ct-foot">Unfinished contracts do not pay.</p>`;
  }else if(page==='controls'){
   content.innerHTML=`<h1 id="ct-title">Controls</h1><dl class="ct-controls"><div><dt>Move / hurry</dt><dd>${key('WASD')}<span>/</span>${key('Shift')}</dd></div><div><dt>Look / aim</dt><dd>${key('Mouse')}<span>/</span>${key('RMB')}</dd></div><div><dt>Draw / holster</dt><dd>${key('B')}</dd></div><div><dt>Fire / reload</dt><dd>${key('LMB')}<span>/</span>${key('R')}</dd></div><div><dt>Talk / take / open</dt><dd>${key('E')}</dd></div><div><dt>Extract at entrance</dt><dd>${key('E')}<em>hold 2 sec</em></dd></div><div><dt>Trauma kit</dt><dd>${key('H')}<em>if equipped</em></dd></div><div><dt>Lean / torch</dt><dd>${key('Z')}${key('C')}<span>/</span>${key('F')}</dd></div><div><dt>Pause / mute</dt><dd>${key('Esc')}<span>/</span>${key('M')}</dd></div></dl><label class="ct-sensitivity" for="ct-sens"><span>Mouse sensitivity</span><input id="ct-sens" type="range" min=".4" max="2" step=".1" value="${SET.look}"><output id="ct-sens-value" for="ct-sens">${Number(SET.look).toFixed(1)}×</output></label><p class="ct-foot">If mouse capture is unavailable, hold right mouse to look. Left/right turn; Page Up/Down look vertically; Home levels the view.</p><div class="ct-actions"><button class="ct-primary" data-ct="back">Back</button></div>`;
   document.getElementById('ct-sens').oninput=e=>{SET.look=Number(e.target.value);document.getElementById('ct-sens-value').textContent=SET.look.toFixed(1)+'×';save();};
  }else{
   const r=game.report;root.dataset.outcome=r.success?'success':'failed';
   content.innerHTML=`<p class="ct-context">${escape(job.title)}</p><h1 id="ct-title">${r.success?'Contract settled':'Contract failed'}</h1>${r.success?'':`<p class="ct-description">${escape(r.reason)}</p>`}<dl class="ct-receipt"><div><dt>${r.success?'Payment':'Payment withheld'}</dt><dd>${money(r.total)}</dd></div><div><dt>Time on site</dt><dd>${time(r.seconds)}</dd></div></dl>${game.saved?'':'<p class="ct-foot">This report is available for this session only.</p>'}<div class="ct-actions"><a class="ct-primary" href="?safehouse">Return to safehouse</a><button class="ct-retry" data-ct="retry">Retry contract</button></div>`;
  }
  if(page==='controls'){content.tabIndex=-1;content.focus({preventScroll:true});}else content.querySelector('.ct-primary')?.focus({preventScroll:true});
 }
 function resume(){
  menu.state='play';menu.page='play';root.hidden=true;document.body.classList.remove('menu','paused');document.body.classList.add('playing');rig.keys.clear();pad.off=false;
  if(game.syncWeapon)game.syncWeapon();else vm.lower=game.weaponReady===false||(game.phase&&game.phase!=='inside')?1:0;
  audio.hold?.(false);audio.resume();lock();canvas.focus();
 }
 menu.begin=()=>{again();resume();};
 menu.pause=()=>{if(menu.state!=='play'||game.report)return;menu.state='pause';game.pause();audio.hold?.(true);document.body.classList.add('paused');show('pause');if(document.pointerLockElement===canvas)document.exitPointerLock();};
 root.addEventListener('click',e=>{
  const action=e.target.closest('[data-ct]')?.dataset.ct;if(!action)return;
  if(action==='begin'||action==='retry')menu.begin();
  if(action==='resume')resume();
  if(action==='controls')show('controls');
  if(action==='back')show('pause');
 });
 window.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLInputElement)return;
  if(e.code==='Tab'&&menu.state!=='play')return;
  if(['Escape','KeyP','Tab'].includes(e.code)){e.preventDefault();if(e.repeat)return;if(menu.state==='play')menu.pause();else if(menu.page==='controls')show('pause');else if(menu.state==='pause')resume();}
 });
 document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===canvas;
  if(locked){rig.freeLook=false;document.body.classList.remove('free-look');}
  if(wasLocked&&!locked)menu.pause();wasLocked=locked;
 });
 document.addEventListener('pointerlockerror',fallback);
 window.addEventListener('blur',()=>menu.pause());document.addEventListener('visibilitychange',()=>{if(document.hidden)menu.pause();});
 game.onEnd=()=>{menu.state='finished';audio.hold?.(true);show('finished');if(document.pointerLockElement===canvas)document.exitPointerLock();};
 menu.frame=()=>menu.state==='play';menu.line=()=>menu.state==='play'?null:'CAMERA PAUSED';menu.hint=()=>null;
 menu.open=()=>{
  if(opened)return;opened=true;
  document.getElementById('boot')?.remove();document.getElementById('osd')?.remove();document.getElementById('end')?.remove();const hint=document.getElementById('hint');if(hint)hint.hidden=true;document.body.classList.add('menus');menu.begin();
 };
 return menu;
}
