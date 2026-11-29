import {GAME_NAME} from './brand.js';
import './contracts.css';
import './classic.css';
import {SET,save} from './settings.js';

/** The original wave game, reached from the same physical safehouse bench. */
export function createClassicMenu({canvas,rig,vm,audio,game,pad,again,world,qa=false,autostart=false}){
 const menu={state:'loading',page:'start'},name=world.meta.classicMap?.name??'Blackout House';
 document.body.classList.add('contract-mode','classic-mode','menus');document.title=GAME_NAME+' — '+name;
 const root=document.createElement('section');root.id='contract-panel';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','ct-title');root.innerHTML='<div class="ct-panel-inner"></div>';document.body.append(root);
 const content=root.firstElementChild;
 const clearInput=()=>{rig.keys.clear();rig.useHeld=false;rig.aiming=false;vm.triggerHeld=false;};
 function show(page){
  menu.page=page;root.hidden=false;root.dataset.page=page;clearInput();pad.off=true;audio.hold?.(true);game.pauseSound?.();
  document.body.classList.add('menu','paused');document.body.classList.remove('playing');
  if(page==='controls')content.innerHTML=`<p class="ct-context">CLASSIC ZOMBIES</p><h1 id="ct-title">Controls</h1><p class="ct-description">WASD move · Mouse look<br>Left click fire · Right click aim<br>R reload · E buy / open · Hold E rebuild<br>F torch · Z / C lean · Shift hurry<br>Esc pause · M mute</p><label class="ct-sensitivity" for="classic-sensitivity"><span>Mouse sensitivity</span><input id="classic-sensitivity" type="range" min=".4" max="2" step=".1" value="${SET.look}"><output id="classic-sensitivity-value">${Number(SET.look).toFixed(1)}×</output></label><p class="ct-foot">If mouse capture is unavailable, hold right mouse to look or use the arrow keys.</p><div class="ct-actions"><button class="ct-primary" data-classic="back">Back</button></div>`;
  else if(page==='finished')content.innerHTML=`<p class="ct-context">${name.toUpperCase()} / SIGNAL LOST</p><h1 id="ct-title">Wave ${game.wave}</h1><p class="ct-description">${game.kills} eliminations · Best wave ${game.best}</p><div class="ct-actions"><button class="ct-primary" data-classic="start">Try again</button><a href="?safehouse">Return to safehouse</a></div>`;
  else if(page==='pause')content.innerHTML=`<p class="ct-context">${name.toUpperCase()} / CLASSIC ZOMBIES</p><h1 id="ct-title">Paused</h1><div class="ct-actions"><button class="ct-primary" data-classic="resume">Resume</button><button data-classic="controls">Controls</button><button data-classic="start">Restart survival</button><a href="?safehouse">Return to safehouse</a></div>`;
  else content.innerHTML=`<p class="ct-context">CLASSIC ZOMBIES / NIGHT WATCH</p><h1 id="ct-title">${name}</h1><p class="ct-description">Hold the rooms. Survive the waves.<br>Watch the windows. Hold E to rebuild torn boards for points.</p><p class="ct-foot">Original service pistol · 500 starting points</p><div class="ct-actions"><button class="ct-primary" data-classic="start">Start survival</button><a href="?safehouse">Return to safehouse</a></div>`;
  content.querySelector('.ct-primary')?.focus();
 }
 function resume(){
  menu.state='play';root.hidden=true;menu.page='play';clearInput();pad.off=false;vm.lower=0;audio.hold?.(false);audio.resume();
  document.body.classList.remove('menu','paused');document.body.classList.add('playing');
  const fallback=()=>{rig.freeLook=true;document.body.classList.add('free-look');};
  if(qa)fallback();else try{const p=canvas.requestPointerLock?.();if(p?.catch)p.catch(fallback);if(!canvas.requestPointerLock)fallback();}catch{fallback();}
  canvas.focus();
 }
 menu.begin=()=>{again();resume();};
 menu.pause=()=>{if(menu.state!=='play')return;menu.state='pause';show('pause');if(document.pointerLockElement===canvas)document.exitPointerLock();};
 menu.open=()=>{for(const id of ['boot','osd'])document.getElementById(id)?.remove();const end=document.getElementById('end');if(end)end.style.display='none';menu.state='ready';if(autostart)menu.begin();else show('start');};
 menu.frame=()=>{if(menu.state==='play'&&game.dead&&game.deadFor>2){menu.state='finished';show('finished');if(document.pointerLockElement===canvas)document.exitPointerLock();}return menu.state==='play';};
 menu.line=()=>menu.state==='play'?game.line():null;menu.hint=()=>null;
 root.addEventListener('input',e=>{if(e.target.id==='classic-sensitivity'){SET.look=Math.max(.4,Math.min(2,Number(e.target.value)||1));const value=document.getElementById('classic-sensitivity-value');if(value)value.textContent=SET.look.toFixed(1)+'×';save();}});
 root.addEventListener('click',e=>{const action=e.target.closest('[data-classic]')?.dataset.classic;if(action==='start')menu.begin();else if(action==='resume')resume();else if(action==='controls')show('controls');else if(action==='back')show(menu.state==='ready'?'start':'pause');});
 window.addEventListener('keydown',e=>{if(!['Escape','KeyP','Tab'].includes(e.code)||e.repeat)return;if(e.code==='Tab'&&menu.state!=='play')return;e.preventDefault();if(menu.state==='play')menu.pause();else if(menu.page==='controls')show(menu.state==='ready'?'start':'pause');else if(menu.state==='pause')resume();});
 let locked=false;document.addEventListener('pointerlockchange',()=>{const now=document.pointerLockElement===canvas;if(now){rig.freeLook=false;document.body.classList.remove('free-look');}if(locked&&!now)menu.pause();locked=now;});
 window.addEventListener('blur',()=>menu.pause());document.addEventListener('visibilitychange',()=>{if(document.hidden)menu.pause();});
 return menu;
}
