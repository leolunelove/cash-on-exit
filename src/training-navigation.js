import {DIFFICULTIES} from './training-modes.js';

// Keep an active assessment attached only while its arena, mode and minimum
// opposition level still match. Incompatible choices are labelled before use.
export function trainingArenaRoute(mode,map,difficulty,assignment=null){
 const levels=Object.keys(DIFFICULTIES),level=levels.indexOf(difficulty),required=levels.indexOf(assignment?.difficulty);
 const eligible=!!assignment&&assignment.mode===mode&&assignment.map===map&&level>=0&&required>=0&&level>=required;
 const query=new URLSearchParams({mode,map,difficulty});
 if(eligible)query.set('assignment',assignment.id);
 return {href:'?'+query.toString(),assessment:eligible,freePractice:!!assignment&&!eligible};
}
