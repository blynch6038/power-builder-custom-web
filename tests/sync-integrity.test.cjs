const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const user='fixture-user';
const stamp='2026-12-01T00:00:00Z';
const initial={id:'w1',name:'Original workout',category:'Custom',description:'',source:'My workout',exercises:[],archived:false};
const row=(w)=>({id:w.id,owner_id:user,definition:structuredClone(w),archived:!!w.archived,updated_at:stamp});
function fixture({workouts=[initial],plans=[],remote=[row(initial)],remotePlans=[],failWrite=false,afterWrite=null,remoteSessions=[],localSessions=[],active=null}={}){
  const db={power_custom_workouts:structuredClone(remote),power_custom_plans:structuredClone(remotePlans),power_custom_sessions:structuredClone(remoteSessions),power_custom_assignments:[],power_custom_memberships:[{user_id:user,email:'fixture@example.test',role:'member'}]};
  const writes=[]; const storage=new Map(); const ctx={console,structuredClone,Date,crypto:require('node:crypto').webcrypto,setTimeout:()=>0,clearTimeout:()=>{},navigator:{onLine:false},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},document:{getElementById:()=>null},render:()=>{},renderAuth:()=>{},toast:()=>{},readOriginalHistory:async()=>[],isActiveStatus:s=>['paused','in_progress'].includes(s),fmtTarget:()=>''};
  const client={from(table){
    let op='read',payload,filters=[],slice=null,single=false,returnRows=false;
    const q={select(){returnRows=true;return q},eq(k,v){filters.push(r=>r[k]===v);return q},or(){return q},in(k,vals){filters.push(r=>vals.includes(r[k]));return q},order(){return q},range(a,b){slice=[a,b+1];return q},maybeSingle(){single=true;return q},insert(v){op='insert';payload=v;return q},upsert(v,options){op='upsert';payload=v;q.ignore=options?.ignoreDuplicates;return q},update(v){op='update';payload=v;return q},then(resolve,reject){
      return Promise.resolve().then(()=>{
        let rows=db[table]; if(!rows)throw Error('unexpected table '+table);
        const match=r=>filters.every(f=>f(r));
        if(op==='read'){let selected=rows.filter(match);if(slice)selected=selected.slice(...slice);return {data:structuredClone(single?selected[0]??null:selected),error:null}}
        writes.push({table,op,payload:structuredClone(payload)});if(failWrite)return {data:null,error:{message:'fixture write failure'}};
        if(op==='update'){let affected=rows.filter(match);for(const r of affected)Object.assign(r,structuredClone(payload));if(afterWrite)afterWrite({ctx,table,op});return {data:returnRows?structuredClone(affected):null,error:null}}
        let affected=[];for(const v of Array.isArray(payload)?payload:[payload]){let old=rows.find(r=>r.id===v.id);if(old&&op==='insert')return {data:null,error:{code:'23505',message:'duplicate'}};if(old){if(!q.ignore){Object.assign(old,structuredClone(v));affected.push(old)}}else{const copy=structuredClone(v);rows.push(copy);affected.push(copy)}}
        if(afterWrite)afterWrite({ctx,table,op});return {data:returnRows?structuredClone(affected):null,error:null};
      }).then(resolve,reject)
    }};return q;
  },functions:{invoke:async()=>({error:null})}};
  Object.assign(ctx,{supabaseClient:client,STORE:'fixture:',sessionUser:{id:user},accountRole:'member',membershipMessage:'',memberRoster:[],sharedAssignments:[],syncBusy:false,assignmentSyncRequested:false,syncTimer:null,lastSyncAt:null,seed:[],data:{workouts:structuredClone(workouts),plans:structuredClone(plans),sessions:structuredClone(localSessions),activeSession:structuredClone(active),pendingAssignments:[],pendingInvitations:[]}});
  vm.createContext(ctx);
  vm.runInContext(src.slice(src.indexOf('function load()'),src.indexOf('function assignmentParticipants()')),ctx);
  ctx.localStorage.setItem('fixture:'+user,JSON.stringify(ctx.data));
  return {ctx,db,writes,async sync(){ctx.navigator.onLine=true;await vm.runInContext('syncCloud()',ctx);ctx.navigator.onLine=false},mutate(fn){fn(ctx.data);vm.runInContext('save()',ctx);},persisted(){return JSON.parse(ctx.localStorage.getItem('fixture:'+user))}};
}
test('same-ID offline workout edit survives stale cloud pull and updates cloud',async()=>{
  const f=fixture();await f.sync(); f.mutate(d=>{d.workouts[0].name='Edited offline'});
  await f.sync();assert.equal(f.ctx.data.workouts[0].name,'Edited offline');assert.equal(f.db.power_custom_workouts[0].definition.name,'Edited offline');
});
test('archive survives stale cloud pull',async()=>{
  const f=fixture();await f.sync();f.mutate(d=>{d.workouts[0].archived=true});
  await f.sync();assert.equal(f.ctx.data.workouts[0].archived,true);assert.equal(f.db.power_custom_workouts[0].archived,true);
});
test('no local change must not upsert existing remote clean definitions',async()=>{
  const f=fixture();await f.sync();assert.equal(f.writes.filter(w=>w.table==='power_custom_workouts').length,0);
});
test('new local definition survives interrupted upload, retries using same identity',async()=>{
  const f=fixture({failWrite:true});f.mutate(d=>{d.workouts.push({...initial,id:'w2',name:'New offline'})});await f.sync();
  assert.equal(f.persisted().workouts.find(w=>w.id==='w2').name,'New offline');assert.equal(f.db.power_custom_workouts.some(w=>w.id==='w2'),false);
});
test('newer remote definition and dirty local edit are retained for explicit reconciliation',async()=>{
  const f=fixture();await f.sync();f.mutate(d=>{d.workouts[0].name='Local edit'});
  f.db.power_custom_workouts[0]={...row({...initial,name:'Remote edit'}),updated_at:'2026-12-02T00:00:00Z'};
  await f.sync();assert.equal(f.db.power_custom_workouts[0].definition.name,'Remote edit');assert.equal(f.ctx.data.workouts[0].name,'Local edit');
});
test('local and remote conflict copies are persisted without upload',async()=>{
  const f=fixture();await f.sync();f.mutate(d=>{d.workouts[0].name='Local'});
  f.db.power_custom_workouts[0]={...row({...initial,name:'Cloud'}),updated_at:'2026-12-02T00:00:00Z'};
  await f.sync();const j=f.persisted().definitionJournal.workouts.w1;
  assert.equal(j.conflict.remote.name,'Cloud');assert.equal(f.persisted().workouts[0].name,'Local');assert.equal(f.writes.length,0);
});
test('pending plan change is guarded by the cloud revision',async()=>{
  const plan={id:'p1',name:'Plan',version:1,weeks:[]};const f=fixture({plans:[plan],remotePlans:[{id:'p1',owner_id:user,title:'Plan',definition:plan,version:1,updated_at:stamp}]});
  await f.sync();f.mutate(d=>{d.plans[0].name='Offline plan'});await f.sync();
  assert.equal(f.db.power_custom_plans[0].title,'Offline plan');
});
test('definition pull paginates beyond the first 500 rows',async()=>{
  const remote=Array.from({length:501},(_,i)=>row({...initial,id:'w'+i}));
  const f=fixture({workouts:[],remote});await f.sync();
  assert.equal(f.persisted().workouts.length,501);assert.equal(f.writes.length,0);
});
test('a local edit arriving during acknowledgement is retained and retried',async()=>{
  let edited=false;
  const f=fixture({afterWrite:({ctx,table})=>{if(table==='power_custom_workouts'&&!edited){edited=true;ctx.data.workouts[0].name='Second edit';vm.runInContext('save()',ctx)}}});
  await f.sync();f.mutate(d=>{d.workouts[0].name='First edit'});await f.sync();
  assert.equal(f.persisted().workouts[0].name,'Second edit');assert.ok(f.persisted().definitionJournal.workouts.w1.dirty);
  await f.sync();assert.equal(f.db.power_custom_workouts[0].definition.name,'Second edit');
});
test('newer explicit remote uncompletion is not resurrected by an older local completed flag',async()=>{
  const workout={...initial,exercises:[{name:'Curl',sets:1}]};
  const active={id:'draft',workout,workoutID:workout.id,sets:[{completed:true,load:10}],status:'paused',startedAt:stamp,updatedAt:stamp};
  const remote={id:'draft',user_id:user,workout_snapshot:workout,results:[{exercise:'Curl',sets:[{completed:false,load:10}]}],status:'paused',started_at:stamp,updated_at:'2026-12-02T00:00:00Z'};
  const f=fixture({remoteSessions:[remote],active});await f.sync();
  assert.equal(f.persisted().activeSession.sets[0].completed,false);
});
test('backup excludes other members, original history, auth and invitations; JSON round-trip preserves owned data',()=>{
 const f=fixture();
 const state={workouts:[initial],plans:[],sessions:[{id:'own',userID:user,notes:'own only'},{id:'other',userID:'other',notes:'private other'},{id:'legacy',notes:'unattributed'}], activeSession:{id:'draft',userID:user,sets:[{load:'12.5'}]},originalHistory:[{id:'original'}],pendingInvitations:['private@example.test'],token:'secret',pendingAssignments:[{id:'self',assigned_to:user,assigned_by:user},{id:'otherassignment',assigned_to:'other',assigned_by:user}],definitionJournal:{workouts:{w1:{dirty:'x'}},plans:{}}};
 const backup=f.ctx.customBackup(state,user,[]);
 const restored=JSON.parse(JSON.stringify(backup));
 assert.equal(restored.sessions.length,1);assert.equal(restored.sessions[0].id,'own');assert.equal(restored.activeSession.sets[0].load,'12.5');
 assert.equal(restored.pendingAssignments.length,1);assert.equal(restored.definitionJournal.workouts.w1.dirty,'x');assert.equal(restored.excludedLegacySessionCount,1);
 for(const excluded of ['originalHistory','pendingInvitations','token'])assert.equal(restored[excluded],undefined);
 assert.ok(!JSON.stringify(restored).includes('private other'));
});
test('actual validation preserves zero, decimal loads and distances, blank no-load fields, rejects impossible values',()=>{
 const f=fixture();
 for(const valid of [{load:'0',reps:'10',distance:'12.5',rpe:'7.5',durationSeconds:'30.5'},{load:'',rpe:''},{}])assert.equal(f.ctx.actualSetError(valid),null);
 for(const bad of [{load:'-1'},{reps:'1.5'},{rpe:'0'},{rpe:'11'},{distance:'Infinity'},{duration:'1e3'},{load:'NaN'}])assert.ok(f.ctx.actualSetError(bad));
});
test('invalid local draft is retained but not sent to cloud',async()=>{
 const workout={...initial,exercises:[{name:'Curl',sets:1}]};
 const active={id:'draft',userID:user,workout,workoutID:workout.id,sets:[{load:'-1',completed:false}],status:'paused',startedAt:stamp,updatedAt:stamp};
 const f=fixture({active});await f.sync();
 assert.equal(f.persisted().activeSession.sets[0].load,'-1');assert.equal(f.db.power_custom_sessions.length,0);
});
