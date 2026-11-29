// One shared physical schedule for rule-owned ammunition and the rendered
// insertion. Partial reloads retain shell cadence and omit unneeded slots.
export const isShellWeapon=weapon=>weapon?.kind==='shotgun'||weapon?.id==='pump-shotgun';
const count=value=>Math.max(0,Math.floor(Number(value)||0));
export function createShellReloadPlan({id=0,capacity=6,ammo=0,reserve=Infinity,duration=3.35}={}){
 capacity=Math.max(1,count(capacity));const shells=Math.min(capacity-count(ammo),reserve===Infinity?capacity:count(reserve));
 if(shells<=0)return null;
 const full=Number.isFinite(duration)&&duration>0?duration:3.35,intro=full*.15,slot=full*.63/capacity,tail=full*.22,total=intro+slot*shells+tail;
 return{id,kind:'shell',shells,inserted:0,status:'active',duration:total,start:intro/total,end:(intro+slot*shells)/total};
}
export function shellSeatProgress(plan,index){return plan.start+(plan.end-plan.start)/plan.shells*(index+.72);}
export function seatedShellCount(plan,progress){
 if(!plan||plan.kind!=='shell')return 0;
 let due=0;for(let i=0;i<plan.shells;i++)if(progress+1e-10>=shellSeatProgress(plan,i))due++;
 return due;
}
export function shellReloadWindow(plan,shells=1){return{shells:plan?.shells??shells,start:plan?.start??.15,end:plan?.end??.78};}
