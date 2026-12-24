const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const workout={id:'golf',name:'Golf',exercises:[{name:'Curl',sets:2},{name:'Row',sets:1}]};
const draft={id:'draft',workoutID:'golf',workout,assignmentID:null,sets:[{completed:true,load:'10'},{completed:false},{completed:true,load:'20'}],exerciseNotes:['first','second'],notes:'saved',status:'paused',startedAt:'2026-12-13T00:00:00Z',updatedAt:'2026-12-13T01:00:00Z'};
const fixture=()=>({activeSession:structuredClone(draft),sessions:[]});
const ctx=vm.createContext({data:fixture(),sessionUser:{id:'owner'},syncBusy:false,assignmentSyncRequested:false,structuredClone,save:()=>{},render:()=>{},toast:()=>{},document:{getElementById:()=>({close:()=>{}})}});
vm.runInContext(src.slice(src.indexOf('function actualSetError'),src.indexOf('function definitionKey'))+'\n'+src.slice(src.indexOf('function isActiveStatus'),src.indexOf('function prepareWorkout')),ctx);
assert.equal(vm.runInContext('concludeDraft(true)',ctx),true);
assert.equal(ctx.data.activeSession,null);assert.equal(ctx.data.sessions[0].id,'draft');assert.equal(ctx.data.sessions[0].status,'abandoned');
assert.equal(ctx.data.sessions[0].results[0].sets[0].load,'10');assert.equal(ctx.data.sessions[0].results[1].notes,'second');
ctx.data=fixture();assert.equal(vm.runInContext('concludeDraft(false)',ctx),true);assert.equal(ctx.data.sessions[0].status,'completed');assert.equal(ctx.data.sessions[0].results[0].sets[1].completed,false);
const merge=src.slice(src.indexOf('  const cloudSessionIDs='),src.indexOf('  lastSyncAt='));
const remote={id:'draft',user_id:'owner',assignment_id:null,workout_snapshot:workout,results:[],status:'paused',started_at:draft.startedAt,updated_at:draft.updatedAt};
for(const status of ['completed','abandoned']){
  const terminal={id:'draft',userID:'owner',workout,status,results:[],updatedAt:'2026-12-23T00:00:00Z'};
  const c=vm.createContext({local:{sessions:[terminal],activeSession:null},data:{sessions:[terminal],activeSession:null},sessionUser:{id:'owner'},sessionResult:{data:[remote]},isActiveStatus:s=>['paused','in_progress'].includes(s),document:{getElementById:()=>null}});
  vm.runInContext(merge,c);assert.equal(c.data.activeSession,null);assert.equal(c.data.sessions[0].status,status);
}
const c=vm.createContext({local:fixture(),data:fixture(),sessionUser:{id:'owner'},sessionResult:{data:[{...remote,status:'abandoned',updated_at:'2026-12-23T00:00:00Z'}]},isActiveStatus:s=>['paused','in_progress'].includes(s),document:{getElementById:()=>null}});
vm.runInContext(merge,c);assert.equal(c.data.activeSession,null);assert.equal(c.data.sessions[0].status,'abandoned');
console.log('Draft completion, cancellation, logged result retention and terminal sync tests passed.');
