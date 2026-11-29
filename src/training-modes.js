// Every exercise uses the same difficulty vocabulary. Damage and equipment
// remain fair in force-on-force; readiness changes the opponents' response.
export const DIFFICULTIES = {
  recruit:{id:'recruit',name:'Recruit',description:'More time to react. Slower specimens and forgiving opposing trainees.',botReaction:.72,botAimError:1.45,botSpeed:.86,botPause:1.35,mobSpeed:.84,mobDamage:.72},
  regular:{id:'regular',name:'Regular',description:'The field standard. Alert trainees and sustained containment pressure.',botReaction:.32,botAimError:1,botSpeed:1,botPause:1,mobSpeed:1,mobDamage:1},
  veteran:{id:'veteran',name:'Veteran',description:'Faster responses, tighter fire and aggressive containment releases.',botReaction:.18,botAimError:.72,botSpeed:1.08,botPause:.75,mobSpeed:1.16,mobDamage:1.18},
};
export const getDifficulty=id=>DIFFICULTIES[id]??DIFFICULTIES.regular;
export const SUPPORT_CHOICES = [
  {id:'recover',label:'Medical recovery',key:'J',description:'Restore 30 health before the next release.'},
  {id:'armor',label:'Fresh armor',key:'K',description:'Absorb 40 damage during the next release.'},
  {id:'haste',label:'Reload drill',key:'L',description:'Reload 30% faster during the next release.'},
];
// Training in the Quarantine world: distinct exercises, shared facilities.
export const AIRSOFT_WEAPONS = [
  {name:'Service Pistol',short:'GBB / P12',kind:'pistol',ammo:12,damage:36,delay:.29,reload:2.15,speed:82,spread:.012,auto:false,length:.29},
  {name:'Submachine Gun',short:'AEG / SMG24',kind:'compact',ammo:24,damage:25,delay:.095,reload:2.55,speed:86,spread:.033,auto:true,length:.48},
  {name:'Patrol Carbine',short:'AEG / C18',kind:'rifle',ammo:18,damage:40,delay:.18,reload:2.7,speed:105,spread:.013,auto:true,length:.66},
  {name:'Pump Shotgun',short:'SPRING / S06',kind:'shotgun',ammo:6,damage:21,delay:.8,reload:3.35,speed:82,spread:.095,pellets:7,auto:false,length:.70},
  {name:'Burst Rifle',short:'AEG / B24',kind:'burst',ammo:24,damage:36,delay:.48,reload:2.7,speed:112,spread:.016,burst:3,auto:false,length:.61},
  {name:'Designated Marksman',short:'AEG / D08',kind:'marksman',ammo:8,damage:72,delay:.55,reload:2.85,speed:140,spread:.006,auto:false,length:.79},
  {name:'Bolt-Action Rifle',short:'SPRING / L05',kind:'sniper',ammo:5,damage:100,delay:.92,reload:3.1,speed:170,spread:.003,auto:false,length:.96},
  {name:'Qualification Revolver',short:'GAS / FINAL',kind:'revolver',ammo:1,damage:100,delay:.75,reload:2.5,speed:112,spread:.005,auto:false,length:.33},
];
export const PAINTBALL_WEAPONS = [
  {name:'Issued Field Marker',short:'PNEUMATIC / M18',kind:'rifle',ammo:18,damage:40,delay:.18,reload:2.7,speed:90,spread:.018,auto:true,length:.56},
];
export const LIVE_WEAPONS=AIRSOFT_WEAPONS.map(w=>({...w,short:w.short.replace(/GBB|AEG|SPRING|GAS/,'ISSUED'),speed:w.speed*1.6,ammo:w.kind==='rifle'||w.kind==='burst'?30:w.ammo}));
export const TRAINING_MODES = {
  airsoft:{id:'airsoft',name:'Airsoft Gun Game',label:'GUN GAME / AIRSOFT',field:'03',ladder:true,goal:8,weapons:AIRSOFT_WEAPONS,paint:false,title:'WEAPON<br>QUALIFICATION',start:'START GUN GAME',brief:'Issued airsoft replicas. Instrumented vests. Complete the eight-platform rotation against opposing trainees before deployment.',objective:'ONE CONFIRMED ELIMINATION PER PLATFORM',ammo:'6MM TRAINING BBs'},
  paintball:{id:'paintball',name:'Paintball Contact Drill',label:'PAINTBALL / CONTACT DRILL',field:'02',ladder:false,goal:12,weapons:PAINTBALL_WEAPONS,paint:true,title:'CONTACT<br>DRILL',start:'START PAINTBALL DRILL',brief:'Force-on-force assessment with issued paintball markers. Work through the compound and record twelve confirmed eliminations against opposing trainees.',objective:'FIXED LOADOUT / TWELVE CONFIRMED ELIMINATIONS',ammo:'PAINT TRAINING ROUNDS'},
  killhouse:{id:'killhouse',name:'Kill House',label:'KILL HOUSE / LIVE CONTAINMENT',field:'04',ladder:false,goal:10,weapons:LIVE_WEAPONS,paint:false,live:true,title:'KILL<br>HOUSE',start:'BEGIN CONTAINMENT',brief:'Live specimens. Controlled release. Hold the enclosed arena through ten escalating waves. All issued weapons are available. There is no redeployment.',objective:'TEN RELEASES / MAINTAIN CONTAINMENT',ammo:'LIVE AMMUNITION'},
};
export const getTrainingMode=id=>TRAINING_MODES[id]??TRAINING_MODES.airsoft;
