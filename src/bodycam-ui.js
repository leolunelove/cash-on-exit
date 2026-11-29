import {GAME_NAME} from './brand.js';
import './bodycam-ui.css';

const mounted=new WeakMap();

/** Decorative camera readout shared by play and menus. It watches actual UI
 * state rather than running a second clock or claiming a measured frame rate.
 * Live safehouse workbench panels deliberately do not pause the recording.
 */
export function mountCameraInterface({document:doc=globalThis.document,MutationObserver:Observer=globalThis.MutationObserver}={}){
 const body=doc?.body;if(!body)return {element:null,refresh(){},dispose(){}};
 const previous=mounted.get(body);if(previous?.element.parentNode===body)return previous;previous?.dispose();
 const element=doc.createElement('div');element.id='camera-interface';element.setAttribute('aria-hidden','true');
 const add=(tag,classes,text,parent=element)=>{const node=doc.createElement(tag);node.className=classes;if(text)node.textContent=text;parent.append(node);return node;};
 const ident=add('div','cam-ident');add('i','cam-record-dot','',ident);add('b','cam-rec-label','REC',ident);add('span','cam-unit','CAM 02 / 4417',ident);
 const signal=add('div','cam-signal'),bars=add('span','cam-bars','',signal);for(let i=0;i<5;i++)add('i','','',bars);add('span','cam-format','LOCAL / OSD',signal);
 const foot=add('div','cam-foot'),service=add('span','cam-service','',foot);add('b','',GAME_NAME,service);add('span','','PRIVATE CONTRACT SERVICES',service);const status=add('span','cam-state','',foot);
 const meta=add('div','cam-menu-meta','CONTROL OVERLAY / FEED RETAINED');
 const corners=add('div','cam-corners');for(const corner of ['tl','tr','bl','br'])add('i','cam-corner cam-corner--'+corner,'',corners);
 body.append(element);
 let disposed=false,bodyObserver=null,panelObserver=null,panels=[];
 const context=()=>body.classList.contains('safehouse')?'safehouse':body.classList.contains('training')?'training':body.classList.contains('classic-mode')?'classic':body.classList.contains('contract-mode')?'contract':'field';
 function refresh(){
  if(disposed)return;
  const mode=context(),classes=body.classList,menu=classes.contains('menu')||classes.contains('paused')||classes.contains('sh-paused'),panelOpen=panels.some(panel=>!panel.hidden);
  const waiting=mode==='training'?!panels.length:mode==='safehouse'?false:!classes.contains('ready')&&!classes.contains('playing');
  const held=!!doc.hidden||menu||panelOpen||waiting;
  element.dataset.state=held?'hold':'live';element.dataset.context=mode;status.textContent=held?'BUFFER HOLD':'LIVE RECORDING';meta.hidden=!held;
 }
 function watchPanels(){
  const next=['contract-panel','pb-panel'].map(id=>doc.getElementById(id)).filter(Boolean);
  if(next.length===panels.length&&next.every((panel,i)=>panel===panels[i]))return;
  panels=next;panelObserver?.disconnect();for(const panel of panels)panelObserver?.observe(panel,{attributes:true,attributeFilter:['hidden']});
 }
 function dispose(){
  if(disposed)return;disposed=true;bodyObserver?.disconnect();panelObserver?.disconnect();doc.removeEventListener?.('visibilitychange',refresh);element.remove();if(mounted.get(body)===api)mounted.delete(body);
 }
 const api={element,refresh,dispose};mounted.set(body,api);
 if(typeof Observer==='function'){
  panelObserver=new Observer(refresh);
  bodyObserver=new Observer(records=>{
   if(element.parentNode!==body){dispose();return;}
   if(records.some(record=>record.type==='childList'))watchPanels();refresh();
  });
  // Body-level changes discover newly mounted menus without observing the
  // frequently changing ammo, timer, damage and name-label DOM below them.
  bodyObserver.observe(body,{attributes:true,attributeFilter:['class'],childList:true});
 }
 watchPanels();doc.addEventListener?.('visibilitychange',refresh);refresh();return api;
}
