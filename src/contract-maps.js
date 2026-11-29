export const CONTRACT_MAPS=Object.freeze([
 {id:'apartment',name:'Morrow Court',address:'18 Morrow Court / residential floor',type:'APARTMENT',description:'A narrow residential passage, occupied flats and cramped domestic rooms.',jobs:['past-due']},
 {id:'clinic',name:'Northline Clinic',address:'Northline Clinic / ground floor',type:'CLINIC',description:'Consulting rooms, a closed dispensary and a tight treatment corridor.',jobs:['vacant-possession','lost-property']},
 {id:'office',name:'Bell & Finch',address:'Bell & Finch / street-level offices',type:'OFFICE',description:'Partitioned offices, records storage and a short administrative corridor.',jobs:['final-notice']},
 {id:'laundrette',name:'Whitewash Laundry',address:'61 Northline Road / closed laundrette',type:'LAUNDRETTE',description:'Rows of washers, a folding aisle and cramped staff rooms behind the shop.',jobs:['paper-trail']},
 {id:'motel',name:'Holloway Motor Lodge',address:'Holloway Motor Lodge / ground-floor rooms',type:'MOTEL',description:'A night desk, narrow guest corridor and small rooms still holding their occupants’ belongings.',jobs:['last-tenant']},
].map(map=>Object.freeze({...map,jobs:Object.freeze(map.jobs)})));
export function getContractMap(jobOrMapId){return CONTRACT_MAPS.find(map=>map.id===jobOrMapId||map.jobs.includes(jobOrMapId))??CONTRACT_MAPS[0];}
