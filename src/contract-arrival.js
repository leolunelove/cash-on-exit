// Preparation, the van exit and the site conversation are one playable arrival.
// The paid job clock starts only after crossing the building threshold.
const APPROACHES={
 'past-due':{contact:'Building caretaker',lines:[
  'You are here for Rusk? He is still in the living room. He knows why you came.',
  'He agreed to leave the payment in the utility room. Keep this civil, collect what he owes and come back through this door.',
 ]},
 'last-tenant':{contact:'Elise Mercer',lines:[
  'My mother is Ada. She is in Room 04. She will not come out on her own.',
  'Tell her I am waiting here. Stay close to her, please. Bring her back alive.',
 ]},
 'vacant-possession':{contact:'Site surveyor',lines:[
  'Six infected inside. The survey crew pulled out before they could reach the rear rooms.',
  'Clear them, then sign the clearance log in the service room. We stay here until you return.',
 ]},
 'lost-property':{contact:'Northline courier',lines:[
  'Grey medical case, Consulting 01. I left it when the corridor went bad.',
  'Keep the seals intact. I only need the case. The consulting rooms are off the main corridor.',
 ]},
 'final-notice':{contact:null,lines:[],radio:'No contact on site. The identification packet is in the meeting room. Verify Vale before acting.'},
 'paper-trail':{contact:null,lines:[],radio:'Whitewash is closed. Recover the office ledger, dispose of the boiler-room cache, then leave.'},
};

export function getApproach(id){return APPROACHES[id]??APPROACHES['past-due'];}

export class ContractArrival{
 constructor(id,{van=false}={}){this.brief=getApproach(id);this.hasVan=van;this.phase=van?'equip':this.brief.contact?'contact':'equip';this.vanOpened=false;this.leftVan=false;this.line=-1;this.talking=false;this.weaponReady=false;this.issued=false;this.readyIn=0;}
 openVan(){if(this.phase!=='van'||!this.issued||this.readyIn>0||this.vanOpened)return false;this.vanOpened=true;return true;}
 leaveVan(){if(this.phase!=='van'||!this.vanOpened||!this.issued)return false;this.leftVan=true;this.phase=this.brief.contact?'contact':'enter';return true;}
 talk(){
  if(this.phase!=='contact')return false;
  this.talking=true;this.line++;
  if(this.line>=this.brief.lines.length){this.talking=false;this.phase=this.issued?'enter':'equip';}
  return true;
 }
 stopTalking(){this.talking=false;this.line=-1;}
 get dialogue(){return this.talking?this.brief.lines[this.line]??null:null;}
 equip(){if(this.phase!=='equip'||this.issued)return false;this.issued=true;this.weaponReady=true;this.readyIn=.7;this.phase=this.hasVan&&!this.leftVan?'van':'enter';return true;}
 toggleWeapon(){if(!this.issued)return false;this.weaponReady=!this.weaponReady;this.readyIn=this.weaponReady?.5:0;return true;}
 update(dt){if(Number.isFinite(dt)&&dt>0)this.readyIn=Math.max(0,this.readyIn-dt);}
 enter(){if(this.phase!=='enter'||!this.weaponReady||this.readyIn>0)return false;this.phase='inside';return true;}
 get canFire(){return this.phase==='inside'&&this.weaponReady&&this.readyIn===0;}
 get objective(){return this.phase==='van'?(this.vanOpened?'Step out of the van':this.readyIn>0?'Check your weapon':'Open the van doors · E'):this.phase==='contact'?`Speak to ${this.brief.contact}`:this.phase==='equip'?(this.hasVan?'Prepare your weapon in the van':'Take your weapon from the gear case'):this.phase==='enter'?(this.weaponReady?'Open the entrance and go inside':'Ready your weapon · B'):null;}
}
