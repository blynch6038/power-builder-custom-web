const STORE = 'pb-custom-local-v1:';
const SUPABASE_URL = 'https://qfrkiymocabzwwdmomnq.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_rifW_O3CX_xlF7uF48obQQ_bUP-qPC7';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
let sessionUser = null;
let authMode = 'signin';
let authMessage = '';
let authBusy = false;
let authEmail = '';
let accountRole = 'member';
let membershipMessage = '';
let memberRoster = [];
let sharedAssignments = [];
let syncTimer = null;
let syncBusy = false;
let assignmentSyncRequested = false;
let lastSyncAt = null;
const seed = [
  { id:'golf', name:'Golf Workout', category:'Golf', source:'Preloaded', description:'Strength and rotation for the course.', exercises:[
    {name:'Farmer’s Walk',sets:3,load:50,loadUnit:'lb / hand',distance:50,distanceUnit:'yd',notes:'50 yards total: 25 yards down and back.'},
    {name:'Kettlebell Halo',sets:3,reps:10,load:45,loadUnit:'lb'},
    {name:'Kettlebell Around the World',sets:3,reps:10,load:50,loadUnit:'lb'},
    {name:'Alternating Single Arm Kettlebell Swing',sets:3,reps:10,load:50,loadUnit:'lb',side:'each'},
    {name:'Single Leg Kettlebell Deadlift',sets:3,reps:10,load:45,loadUnit:'lb',side:'each'},
    {name:'Gorilla Rows',sets:3,reps:10,load:50,loadUnit:'lb'},
    {name:'Plank With Dumbbell Pull Through',sets:3,reps:10,load:50,loadUnit:'lb'}]},
  { id:'abs', name:'AB Workout', category:'Abs', source:'Preloaded', description:'Core strength with mobility and movement blocks.', exercises:[
    {name:'Farmer’s Walk',sets:3,load:75,loadUnit:'lb / hand',distance:50,distanceUnit:'yd',notes:'50 yards total: 25 yards down and back.'},
    {name:'Kettlebell Halo',sets:3,reps:10,load:45,loadUnit:'lb',group:'Superset A'},
    {name:'Kettlebell Around the World',sets:3,reps:10,load:50,loadUnit:'lb',group:'Superset A'},
    {name:'Crunches',sets:3,reps:10,group:'Superset B'},
    {name:'Alternating Heel Touch',sets:3,reps:10,side:'each',group:'Superset B'},
    {name:'Scissor Kick',sets:3,reps:10,group:'Superset C'},
    {name:'Scissor Crossover Kick',sets:3,reps:10,group:'Superset C'},
    {name:'Up Dog',rounds:3,durationSeconds:15,group:'Mobility Circuit'},
    {name:'Downward Dog',rounds:3,durationSeconds:15,group:'Mobility Circuit'},
    {name:'Child’s Pose',rounds:3,durationSeconds:15,group:'Mobility Circuit'},
    {name:'Pigeon Pose',rounds:3,durationSeconds:15,group:'Mobility Circuit'},
    {name:'Bird Dog',sets:3,reps:10,group:'Superset D'},
    {name:'Cat Cow',sets:3,reps:10,group:'Superset D'},
    {name:'Thoracic Spine Rotation',sets:3,reps:10,group:'Superset E'},
    {name:'Thread The Needle',sets:3,durationSeconds:15,group:'Superset E'}]}
];
let data = {workouts:structuredClone(seed),sessions:[],plans:[]}; let view='today'; let activeWorkout=null; let activeAssignmentID=null;
function load(){try{const saved=JSON.parse(localStorage.getItem(STORE+sessionUser.id));return saved||{workouts:structuredClone(seed),sessions:[],plans:[],pendingAssignments:[]}}catch{return {workouts:structuredClone(seed),sessions:[],plans:[],pendingAssignments:[]}}}
// Definition revisions are account-scoped and persisted atomically with their local data.
// Dirty records are never discarded just because a cloud record has the same ID.
// Existing account cache only. Export named, whitelisted data and never credentials,
// member roster, original-app records, invitation emails or other members' sessions.
function ownsCustomRecord(record,account){return typeof record?.userID==='string'&&record.userID.toLowerCase()===account.toLowerCase()}
function customBackup(state,account,assignments=[]){
  if(!account)throw new Error('Sign in to export your data');
  const ownAssignment=a=>String(a.assigned_to||'').toLowerCase()===account.toLowerCase()&&String(a.assigned_by||'').toLowerCase()===account.toLowerCase();
  const owned=a=>(a||[]).filter(v=>ownsCustomRecord(v,account));
  return structuredClone({format:'power-builder-custom-backup',version:1,platform:'web',exportedAt:new Date().toISOString(),accountID:account,
    workouts:state.workouts||[],plans:state.plans||[],definitionJournal:state.definitionJournal||{workouts:{},plans:{}},
    sessions:owned(state.sessions),activeSession:ownsCustomRecord(state.activeSession,account)?state.activeSession:null,
    assignments:assignments.filter(ownAssignment),pendingAssignments:(state.pendingAssignments||[]).filter(ownAssignment),
    excludedLegacySessionCount:(state.sessions||[]).filter(v=>!v.userID).length});
}
function actualSetError(set){
  for(const key of ['reps','load','distance','durationSeconds','duration','rpe']){
    const raw=set[key];if(raw===undefined||raw===null||String(raw).trim()==='')continue;
    const value=String(raw).trim();if(!/^\d+(?:\.\d+)?$/.test(value)||!Number.isFinite(Number(value)))return key+' must be a non-negative number';
    const n=Number(value);if(key==='reps'&&!Number.isInteger(n))return 'Reps must be a whole number';
    if(key==='rpe'&&(n<1||n>10))return 'RPE must be between 1 and 10';
  }
  return null;
}
function resultsError(results){for(const [i,log] of (results||[]).entries())for(const [j,set] of (log.sets||[]).entries()){const error=actualSetError(set);if(error)return 'Exercise '+(i+1)+', set '+(j+1)+': '+error}return null}
function definitionKey(id){return String(id).toLowerCase()}
function definitionJournal(state){return state.definitionJournal??=( {workouts:{},plans:{}} )}
function isSeedWorkout(w){return ['golf','abs'].includes(w.id)}
function sortedJSON(value){if(Array.isArray(value))return '['+value.map(sortedJSON).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).filter(k=>value[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+sortedJSON(value[k])).join(',')+'}';return JSON.stringify(value)}
function canonicalDefinition(kind,value){
  const v={...value,id:definitionKey(value.id)};
  if(kind==='workouts'){v.source=v.source||'My workout';v.archived=!!v.archived;v.version=v.version||1}
  else{v.version=v.version||1;delete v.status}
  return sortedJSON(v)
}
function sameDefinition(kind,a,b){return !!a&&!!b&&canonicalDefinition(kind,a)===canonicalDefinition(kind,b)}
function noteDefinitionEdits(previous,current){
  const j=definitionJournal(current);
  for(const kind of ['workouts','plans']){
    const old=new Map((previous[kind]||[]).map(v=>[definitionKey(v.id),v]));
    for(const v of current[kind]||[]){
      if(kind==='workouts'&&isSeedWorkout(v))continue;
      const id=definitionKey(v.id);
      if(!sameDefinition(kind,old.get(id),v)){
        const entry=j[kind][id]??={base:null};
        entry.dirty=crypto.randomUUID();
      }
    }
  }
}
function cloudDefinition(kind,row){
  return kind==='workouts'?{...row.definition,id:row.id,source:row.definition.source||'My workout',archived:row.archived??!!row.definition.archived}:{...row.definition,id:row.id,name:row.title,version:row.version,status:'private'};
}
function reconcileDefinitions(kind,local,rows,journal){
  const locals=new Map((local||[]).filter(v=>kind!=='workouts'||!isSeedWorkout(v)).map(v=>[definitionKey(v.id),v]));
  const cloud=new Map(rows.map(row=>[definitionKey(row.id),row]));
  const merged=kind==='workouts'?(local||[]).filter(isSeedWorkout):[];
  for(const [id,row] of cloud){
    const remote=cloudDefinition(kind,row),v=locals.get(id),entry=journal[id];
    if(v&&sameDefinition(kind,v,remote)){
      // Also acknowledges an earlier write whose response was lost.
      journal[id]={base:row.updated_at};merged.push(remote);
    }else if(v&&(!entry||entry.dirty)){
      const pending=journal[id]??={base:null,dirty:crypto.randomUUID()};
      if(pending.base!==row.updated_at)pending.conflict={remote,revision:row.updated_at};
      else delete pending.conflict;
      merged.push(v);
    }else{
      journal[id]={base:row.updated_at};merged.push(remote);
    }
    locals.delete(id);
  }
  for(const [id,v] of locals){
    const entry=journal[id]??={base:null,dirty:crypto.randomUUID()};
    if(entry.base){entry.conflict={remote:null,revision:null};entry.dirty??=crypto.randomUUID()}
    else{entry.dirty??=crypto.randomUUID()}
    merged.push(v);
  }
  return merged
}
function definitionConflicts(state=data){const j=definitionJournal(state);return ['workouts','plans'].flatMap(kind=>Object.entries(j[kind]).filter(([,v])=>v.conflict).map(([id,v])=>({kind,id,...v,local:(state[kind]||[]).find(d=>definitionKey(d.id)===id)})))}
function persistAccountData(account){if(sessionUser?.id===account)localStorage.setItem(STORE+account,JSON.stringify(data))}
async function uploadDefinitions(account){
  for(const kind of ['workouts','plans']){
    const table=kind==='workouts'?'power_custom_workouts':'power_custom_plans';
    const journal=definitionJournal(data)[kind];
    for(const [id,entry] of Object.entries(journal)){
      if(sessionUser?.id!==account)return;
      if(!entry.dirty||entry.conflict)continue;
      const value=(data[kind]||[]).find(v=>definitionKey(v.id)===id);
      if(!value)continue;
      const dirty=entry.dirty,base=entry.base;
      const updatedAt=new Date(Math.max(Date.now(),Date.parse(base||'')+1||0)).toISOString();
      const row={id:value.id,owner_id:account,definition:structuredClone(value),archived:kind==='workouts'?!!value.archived:false,updated_at:updatedAt,...(kind==='plans'?{title:value.name,version:value.version||1}:{})};
      const result=base
        ?await supabaseClient.from(table).update(row).eq('id',value.id).eq('owner_id',account).eq('updated_at',base).select('id,updated_at')
        :await supabaseClient.from(table).insert(row).select('id,updated_at');
      if(sessionUser?.id!==account)return;
      if(result.error){
        // Duplicate insert means a remote record may have appeared since the pull.
        if(result.error.code==='23505'){assignmentSyncRequested=true;continue}
        throw result.error;
      }
      if(!result.data?.length){assignmentSyncRequested=true;continue}
      const current=definitionJournal(data)[kind][id];
      if(current){
        current.base=result.data[0].updated_at??updatedAt;
        if(current.dirty===dirty){delete current.dirty;delete current.conflict}
        else assignmentSyncRequested=true; // newer local edit survives the acknowledgement
      }
      persistAccountData(account);
    }
  }
}
function save(){if(!sessionUser)return;noteDefinitionEdits(load(),data);persistAccountData(sessionUser.id);const el=document.getElementById('syncText');if(el)el.textContent=navigator.onLine?'Saved · syncing…':'Offline · changes queued';if(navigator.onLine){if(syncBusy)assignmentSyncRequested=true;clearTimeout(syncTimer);syncTimer=setTimeout(syncCloud,500)}}
async function readAllCloudRows(makeQuery,orderBy='id'){
  const rows=[];const pageSize=500;
  for(let offset=0;;offset+=pageSize){
    const result=await makeQuery().order(orderBy).range(offset,offset+pageSize-1);
    if(result.error)return result;
    const page=result.data||[];rows.push(...page);
    if(page.length<pageSize)return {data:rows,error:null};
  }
}
async function syncCloud(){if(!sessionUser||!navigator.onLine||syncBusy)return;const syncAccount=sessionUser.id;syncBusy=true;try{
  const [workoutResult,planResult,sessionResult,assignmentResult,membershipResult]=await Promise.all([
    readAllCloudRows(()=>supabaseClient.from('power_custom_workouts').select('id,owner_id,definition,archived,updated_at').eq('owner_id',syncAccount)),
    readAllCloudRows(()=>supabaseClient.from('power_custom_plans').select('id,owner_id,title,version,definition,archived,updated_at').eq('owner_id',syncAccount)),
    readAllCloudRows(()=>supabaseClient.from('power_custom_sessions').select('*').or(`user_id.eq.${syncAccount},assignment_id.not.is.null`)),
    readAllCloudRows(()=>supabaseClient.from('power_custom_assignments').select('*')),
    supabaseClient.from('power_custom_memberships').select('user_id,email,role').eq('user_id',sessionUser.id).maybeSingle()
  ]);
  if(sessionUser?.id!==syncAccount)return;
  for(const result of [workoutResult,planResult,sessionResult,assignmentResult,membershipResult])if(result.error)throw result.error;
  if(!membershipResult.data){accountRole='unapproved';membershipMessage='This Power Builder account has not been invited to Power Builder Custom. Ask Brandon for access.';renderAuth();throw new Error(membershipMessage)}membershipMessage='';
  accountRole=membershipResult.data.role;localStorage.setItem(STORE+sessionUser.id+':role',accountRole);
  if(accountRole==='owner'){const roster=await readAllCloudRows(()=>supabaseClient.from('power_custom_memberships').select('user_id,email,role'),'user_id');if(sessionUser?.id!==syncAccount)return;if(!roster.error){memberRoster=roster.data||[];if(!memberRoster.some(m=>m.user_id===membershipResult.data.user_id))memberRoster.unshift(membershipResult.data);localStorage.setItem(STORE+sessionUser.id+':roster',JSON.stringify(memberRoster))}} else {memberRoster=JSON.parse(localStorage.getItem(STORE+sessionUser.id+':roster')||'[]')}
  let local=load();
  const historyAccount=sessionUser.id;
  try {
    const originalHistory=await readOriginalHistory(historyAccount);
    if(sessionUser?.id!==historyAccount)return;
    data.originalHistory=originalHistory;
  } catch (error) {
    if(sessionUser?.id!==historyAccount)return;
    data.originalHistory=local.originalHistory||[];
    console.warn('Original Power Builder history refresh unavailable');
  }
  local=load(); // capture any finish/cancellation queued during the history request
  data.definitionJournal=definitionJournal(local);
  data.workouts=reconcileDefinitions('workouts',local.workouts,workoutResult.data||[],data.definitionJournal.workouts);
  data.plans=reconcileDefinitions('plans',local.plans,planResult.data||[],data.definitionJournal.plans);
  sharedAssignments=assignmentResult.data||[];localStorage.setItem(STORE+sessionUser.id+':assignments',JSON.stringify(sharedAssignments));
  const cloudSessionIDs=new Set((sessionResult.data||[]).map(s=>s.id));
  const terminalIDs=new Set(local.sessions.filter(s=>!isActiveStatus(s.status)).map(s=>s.id));
  const remoteDrafts=(sessionResult.data||[]).filter(s=>s.user_id===sessionUser.id&&isActiveStatus(s.status)&&!terminalIDs.has(s.id));
  const remoteDraft=remoteDrafts.sort((a,b)=>Date.parse(b.updated_at||b.started_at)-Date.parse(a.updated_at||a.started_at))[0];
  const localDraft=local.activeSession;
  const timestamp=s=>{const value=s?.updated_at||s?.updatedAt||s?.started_at||s?.startedAt;return value?Date.parse(value)||0:0};
  const restoreCloudDraft=(s,localDraft=null)=>{
    const logs=s.results||[],remoteSets=logs.flatMap(r=>r.sets||[]),localSets=localDraft?.sets||[];
    const localWins=!!localDraft&&(!localDraft.updatedAt||timestamp(localDraft)>=timestamp(s));
    const sets=Array.from({length:Math.max(remoteSets.length,localSets.length)},(_,i)=>{
      const remoteSet=remoteSets[i]||{},localSet=localSets[i]||{},merged={...remoteSet};
      for(const key of new Set([...Object.keys(remoteSet),...Object.keys(localSet)])){
        if(key==='completed'){merged.completed=localWins&&typeof localSet.completed==='boolean'?localSet.completed:typeof remoteSet.completed==='boolean'?remoteSet.completed:!!localSet.completed;continue}
        const value=localSet[key],remoteValue=remoteSet[key];
        if(value!==undefined&&value!==null&&value!==''&&(remoteValue===undefined||remoteValue===null||remoteValue===''||localWins))merged[key]=value;
      }
      return merged;
    });
    const remoteNotes=logs.map(r=>r.notes||''),localNotes=localDraft?.exerciseNotes||[];
    const exerciseNotes=Array.from({length:Math.max(remoteNotes.length,localNotes.length)},(_,i)=>localNotes[i]&&(localWins||!remoteNotes[i])?localNotes[i]:remoteNotes[i]||'');
    const localWorkoutNotes=localDraft?.notes||'';
    data.activeSession={id:s.id,workoutID:s.workout_snapshot.id,userID:s.user_id,assignmentID:s.assignment_id,workout:s.workout_snapshot,sets,exerciseNotes,notes:localWorkoutNotes&&(localWins||!s.notes)?localWorkoutNotes:s.notes||'',startedAt:s.started_at,status:s.status,updatedAt:s.updated_at};
  };
  const remoteForLocal=localDraft&&(sessionResult.data||[]).find(s=>s.id===localDraft.id);
  if(localDraft&&terminalIDs.has(localDraft.id)){data.activeSession=null;}
  else if(remoteForLocal&&!isActiveStatus(remoteForLocal.status)){data.activeSession=null;if(document.getElementById('sessionForm')){document.getElementById('modal').close();toast('Workout was ended on another device')}}
  else if(remoteForLocal&&timestamp(remoteForLocal)>timestamp(localDraft)){restoreCloudDraft(remoteForLocal,localDraft);}
  if(!data.activeSession&&remoteDraft){restoreCloudDraft(remoteDraft);}
  const cloudSessions=(sessionResult.data||[]).filter(s=>s.user_id!==sessionUser.id||!isActiveStatus(s.status)).map(s=>({id:s.id,userID:s.user_id,assignmentID:s.assignment_id,workout:s.workout_snapshot,results:s.results||[],notes:s.notes,startedAt:s.started_at,completedAt:s.completed_at||s.updated_at,status:s.status,updatedAt:s.updated_at}));
  const merged=new Map(cloudSessions.map(s=>[s.id,s]));
  for(const s of local.sessions){
    const existing=merged.get(s.id);
    if(!existing||(!isActiveStatus(s.status)&&isActiveStatus(existing.status))||isActiveStatus(s.status)===isActiveStatus(existing.status)&&timestamp(s)>timestamp(existing))merged.set(s.id,s);
  }
  data.sessions=[...merged.values()].filter(s=>s.userID!==sessionUser.id||!isActiveStatus(s.status));
  lastSyncAt=new Date();localStorage.setItem(STORE+sessionUser.id,JSON.stringify(data));
  // Only dirty definitions are uploaded. The previous cloud revision is the update precondition.
  await uploadDefinitions(syncAccount);
  if(sessionUser?.id!==syncAccount)return;
  const sessionRows=data.sessions.filter(s=>!s.userID||s.userID===sessionUser.id).map(s=>({session:s,status:s.status||'completed'}));if(data.activeSession)sessionRows.push({session:data.activeSession,status:data.activeSession.status||'paused'});const pendingSessions=sessionRows.map(({session:s,status})=>{const workout=s.workout||local.activeSession?.workout;let results=s.results||[];if(isActiveStatus(status)&&workout){let cursor=0;results=(workout.exercises||[]).map((exercise,i)=>{const count=Math.max(1,+exercise.sets||+exercise.rounds||1),sets=(s.sets||[]).slice(cursor,cursor+count);cursor+=count;return {exercise:exercise.name,target:fmtTarget(exercise),sets,notes:s.exerciseNotes?.[i]||''}})}return {id:s.id,user_id:sessionUser.id,assignment_id:s.assignmentID||null,workout_snapshot:workout,results,notes:s.notes||'',status,started_at:s.startedAt||s.completedAt||new Date().toISOString(),completed_at:status==='completed'?(s.completedAt||new Date().toISOString()):null,updated_at:s.updatedAt||s.completedAt||new Date().toISOString()}});
  const queued=[...(data.pendingAssignments||[])];
  const accepted=[...sharedAssignments];
  for(const a of queued){
    const hasLogs=data.sessions.some(s=>s.assignmentID===a.id)||data.activeSession?.assignmentID===a.id;
    if(!hasLogs&&accepted.some(b=>b.id!==a.id&&sameActiveAssignment(a,b)))continue;
    const result=await supabaseClient.from('power_custom_assignments').upsert(a,{onConflict:'id',ignoreDuplicates:true});if(sessionUser?.id!==syncAccount)return;if(result.error)throw result.error;
    if(!accepted.some(b=>b.id===a.id))accepted.push(a);
  }
  sharedAssignments=accepted;
  data.pendingAssignments=(data.pendingAssignments||[]).filter(a=>!queued.some(b=>a.id===b.id));
  localStorage.setItem(STORE+sessionUser.id+':assignments',JSON.stringify(sharedAssignments));
  localStorage.setItem(STORE+sessionUser.id,JSON.stringify(data));
  let invalidPending=0;
  for(const row of pendingSessions){
    if(resultsError(row.results)){invalidPending++;continue}
    const remote=(sessionResult.data||[]).find(s=>s.id===row.id);
    if(!remote){const result=await supabaseClient.from('power_custom_sessions').upsert(row,{onConflict:'id',ignoreDuplicates:true});if(sessionUser?.id!==syncAccount)return;if(result.error)throw result.error;continue;}
    if(isActiveStatus(row.status)&&!isActiveStatus(remote.status))continue;
    if(row.status===remote.status&&timestamp(row)<=timestamp(remote))continue;
    let query=supabaseClient.from('power_custom_sessions').update(row).eq('id',row.id).eq('user_id',syncAccount).eq('updated_at',remote.updated_at);
    if(isActiveStatus(row.status))query=query.in('status',['paused','in_progress']);
    const result=await query.select('id');if(sessionUser?.id!==syncAccount)return;if(result.error)throw result.error;if(!result.data?.length)assignmentSyncRequested=true;
  }
  for(const email of data.pendingInvitations||[]){const result=await supabaseClient.functions.invoke('power-custom-invite',{body:{email}});if(sessionUser?.id!==syncAccount)return;if(result.error)throw result.error}
  if(data.pendingInvitations?.length)data.pendingInvitations=[];
  localStorage.setItem(STORE+sessionUser.id,JSON.stringify(data));render();const syncText=document.getElementById('syncText');const conflicts=definitionConflicts().length;if(syncText)syncText.textContent=invalidPending?'Review invalid workout entries · saved locally':conflicts?conflicts+' definition conflict(s) · review in Account':'Synced · '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
 }catch(error){if(sessionUser?.id!==syncAccount)return;const el=document.getElementById('syncText');if(el)el.textContent=navigator.onLine?'Sync pending · '+(error.message||'retrying'):'Offline · changes queued';}finally{syncBusy=false;if(assignmentSyncRequested){assignmentSyncRequested=false;setTimeout(syncCloud,0)}}}
function assignmentParticipants(){return memberRoster.filter(m=>m.role==='member'||(m.role==='owner'&&m.user_id===sessionUser?.id)).sort((a,b)=>Number(b.user_id===sessionUser?.id)-Number(a.user_id===sessionUser?.id)||a.email.localeCompare(b.email))}
function sameActiveAssignment(a,b){return a.status==='active'&&b.status==='active'&&a.plan_id===b.plan_id&&a.plan_version===b.plan_version&&a.assigned_to===b.assigned_to&&a.starts_on===b.starts_on}
function queuePlanAssignment(planID,memberID,startDate){const plan=data.plans.find(p=>p.id===planID);if(!plan||accountRole!=='owner'||!assignmentParticipants().some(m=>m.user_id===memberID)||!startDate)return false;const assignment={id:crypto.randomUUID(),plan_id:plan.id,plan_version:plan.version||1,assigned_by:sessionUser.id,assigned_to:memberID,starts_on:startDate,status:'active',plan_snapshot:structuredClone(plan),created_at:new Date().toISOString()};if([...sharedAssignments,...(data.pendingAssignments||[])].some(a=>sameActiveAssignment(a,assignment))){toast('This assignment already exists or is queued');syncCloud();return false}(data.pendingAssignments||=[]).push(assignment);if(syncBusy)assignmentSyncRequested=true;save();toast(navigator.onLine?'Plan assignment queued for sync':'Assignment saved offline; it will sync when you reconnect');return true}
function queueInvitation(email){if(accountRole!=='owner')return;(data.pendingInvitations||=[]).push(email.trim().toLowerCase());save();toast(navigator.onLine?'Invitation queued for delivery':'Invitation saved offline; it will send when you reconnect')}
function resolveDefinitionConflict(kind,id,choice){
  const journal=definitionJournal(data)[kind],entry=journal[id];
  if(!entry?.conflict)return;
  const {remote,revision}=entry.conflict;
  if(choice==='local')journal[id]={base:revision,dirty:crypto.randomUUID()};
  else if(choice==='cloud'){
    data[kind]=data[kind].filter(v=>definitionKey(v.id)!==id);
    if(remote){data[kind].push(remote);journal[id]={base:revision}}
    else delete journal[id];
  }else return;
  persistAccountData(sessionUser.id);
  if(syncBusy)assignmentSyncRequested=true;else if(navigator.onLine)syncCloud();
}
function exportDefinitionConflicts(){
  const file=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),conflicts:definitionConflicts()},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download='power-builder-custom-conflicts.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function reviewDefinitionConflicts(){
  const conflicts=definitionConflicts();
  showModal('Definition conflicts','Local and cloud copies are preserved until you choose which to keep.',
    conflicts.map((c,i)=>`<section class="log-exercise"><h3>${esc(c.local?.name||c.id)}</h3><p>Cloud copy: ${esc(c.conflict.remote?.name||'Missing')}</p><details><summary>Compare copies</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(JSON.stringify({local:c.local,cloud:c.conflict.remote},null,2))}</pre></details><div class="form-actions"><button class="button secondary" data-definition-index="${i}" data-choice="cloud">Use cloud</button><button class="button" data-definition-index="${i}" data-choice="local">Keep local</button></div></section>`).join('')+'<div class="form-actions"><button class="button secondary" id="exportConflicts">Export both copies</button><button class="button secondary" data-close>Close</button></div>');
  document.getElementById('exportConflicts').onclick=exportDefinitionConflicts;
  document.querySelectorAll('[data-definition-index]').forEach(b=>b.onclick=()=>{const c=conflicts[Number(b.dataset.definitionIndex)];if(!confirm('Replace the other copy with this choice? Export both copies first if needed.'))return;resolveDefinitionConflict(c.kind,c.id,b.dataset.choice);reviewDefinitionConflicts();render()});
}
function downloadCustomBackup(){
  try{const payload=customBackup(data,sessionUser?.id,sharedAssignments);const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='power-builder-custom-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast('Backup downloaded. Keep it private.');}catch(error){toast(error.message)}
}
// Manual calculator for a symmetrically loaded bar; no exercise/history inference.
function calculatePlates(target,bar,inventory){
  const scaled=x=>Number.isFinite(x)&&x>=0&&Math.abs(x*100-Math.round(x*100))<1e-6?Math.round(x*100):null;
  const t=scaled(target),b=scaled(bar);
  if(t===null||b===null||t<b||t>200000||!Array.isArray(inventory)||inventory.length>20)throw new Error('Enter valid total and bar weights (up to 2,000; two decimals max)');
  const cap=Math.floor((t-b)/2);const reachable=new Map([[0,[]]]);let seen=new Set();
  for(const item of [...inventory].sort((x,y)=>y.weight-x.weight)){
    const weight=scaled(item.weight),pairs=item.pairs;
    if(!weight||!Number.isInteger(pairs)||pairs<0||pairs>50||seen.has(weight))throw new Error('Use distinct positive plate weights and 0–50 pairs');
    seen.add(weight);
    for(let i=0;i<pairs;i++){for(const [sum,plates] of [...reachable]){const next=sum+weight;if(next<=cap&&!reachable.has(next)){if(reachable.size>=20000)throw new Error('Inventory is too complex; reduce available plate types or pairs');reachable.set(next,[...plates,item.weight])}}}
  }
  let best=0;for(const value of reachable.keys())if(value>best)best=value;return {total:(b+2*best)/100,plates:reachable.get(best),exact:b+2*best===t};
}
function showPlateCalculator(){
  showModal('Plate calculator','Use one unit throughout. Enter the bar weight, target total and the number of available plate pairs.',`<form id="plateForm"><label>Unit<select name="unit"><option>lb</option><option>kg</option></select></label><label>Bar weight<input name="bar" type="number" min="0" step=".01" required></label><label>Target total<input name="target" type="number" min="0" step=".01" required></label><label>Inventory (weight:pairs, comma-separated)<input name="inventory" placeholder="45:2, 25:1, 10:1, 5:1, 2.5:1" required></label><p id="plateResult" role="status"></p><div class="form-actions"><button type="button" class="button secondary" data-close>Close</button><button class="button">Calculate</button></div></form>`);
  document.getElementById('plateForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),out=document.getElementById('plateResult');try{const inventory=String(f.get('inventory')).split(',').map(value=>{const [weight,pairs,...extra]=value.trim().split(':');if(extra.length||!weight?.trim()||!pairs?.trim())throw new Error('Use weight:pairs, e.g. 45:2');return {weight:Number(weight),pairs:Number(pairs)}});const result=calculatePlates(Number(f.get('target')),Number(f.get('bar')),inventory);out.textContent=(result.exact?'Exact total: ':'Closest achievable total at or below target: ')+result.total+' '+f.get('unit')+' · Each side: '+(result.plates.join(', ')||'bar only')}catch(error){out.textContent=error.message}}
}
function showAccount(){showModal('Account','Your app data syncs across your devices when online.',`<p>${esc(sessionUser?.email||'')} · ${esc(accountRole==='owner'?'Owner':'Member')}</p>${accountRole==='owner'?'<form id="inviteForm"><label>Invite a user<input name="email" type="email" placeholder="name@example.com" required></label><div class="form-actions"><button class="button">Invite user</button></div></form>':''}<p class="hint">Export your own definitions, workout history and pending edits. Other users’ data, invitations and credentials are excluded. Recovery is manual.</p><div class="form-actions"><button class="button secondary" id="backupButton">Export my backup</button><button class="button secondary" id="platesButton">Plate calculator</button><button class="button secondary" data-close>Close</button><button class="button" id="signOutButton">Sign out</button>${definitionConflicts().length?'<button class="button secondary" id="reviewConflicts">Review conflicts</button>':''}</div>`);if(accountRole==='owner')document.getElementById('inviteForm').onsubmit=e=>{e.preventDefault();const email=new FormData(e.target).get('email');queueInvitation(email);document.getElementById('modal').close()};document.getElementById('backupButton').onclick=downloadCustomBackup;document.getElementById('platesButton').onclick=showPlateCalculator;document.getElementById('signOutButton').onclick=()=>supabaseClient.auth.signOut();const review=document.getElementById('reviewConflicts');if(review)review.onclick=reviewDefinitionConflicts}
function assignPlanForm(planID){const plan=data.plans.find(p=>p.id===planID);if(!plan)return;if(!assignmentParticipants().length){toast('Participant list is not synced yet');return}showModal('Assign plan',`Assign ${esc(plan.name)} and pin this version for the participant.`, `<form id="assignForm"><label>Participant<select name="member" required>${assignmentParticipants().map(m=>`<option value="${esc(m.user_id)}">${esc(m.user_id===sessionUser?.id?'Myself · '+m.email:m.email)}</option>`).join('')}</select></label><label>Start date<input type="date" name="start" value="${new Date().toISOString().slice(0,10)}" required></label><p class="hint">The participant stays on version ${plan.version||1}; later edits to your plan will not change this assignment.</p><div class="form-actions"><button class="button secondary" type="button" data-close>Cancel</button><button class="button">Assign plan</button></div></form>`);document.getElementById('assignForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);if(queuePlanAssignment(planID,f.get('member'),f.get('start'))){document.getElementById('modal').close();render()}}}

function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function fmtTarget(e){let a=[];if(e.sets)a.push(`${e.sets} sets`);if(e.rounds)a.push(`${e.rounds} rounds`);if(e.reps)a.push(`${e.reps} reps${e.side==='each'&&!String(e.reps).includes('each')?' each':''}`);if(e.load>0)a.push(`${e.load} ${e.loadUnit||'lb'}`);if(e.distance!==undefined)a.push(`${e.distance} ${e.distanceUnit||'yd'}`);if(e.durationSeconds!==undefined)a.push(`${e.durationSeconds}s`);if(e.tempo)a.push(`tempo ${e.tempo}`);if(e.restSeconds!==undefined)a.push(`${e.restSeconds}s rest`);if(e.rpe!==undefined)a.push(`RPE ${e.rpe}`);return a.join(' · ')||'Prescription needs review'}
function duration(w){const n=w.exercises.length;return n<=7?'20–30 min':n<=11?'30–40 min':'35–45 min'}
function card(w){const controls=w.source==='Preloaded'?'':`<button class="button secondary small" data-edit-workout="${esc(w.id)}">Edit</button><button class="button secondary small" data-duplicate-workout="${esc(w.id)}">Copy</button>${w.archived?'':`<button class="button secondary small" data-archive-workout="${esc(w.id)}">Archive</button>`}`;return `<article class="workout-card"><div class="card-top"><span class="tag">${esc(w.category||w.type||'CUSTOM')}</span><span class="tag">${esc(w.archived?'ARCHIVED':w.source||'MY WORKOUT')}</span></div><h3>${esc(w.name)}</h3><p>${esc(w.description||'Custom workout')}</p><div class="card-meta"><span>◈ ${w.exercises.length} exercises</span><span>◷ ${duration(w)}</span></div><div class="card-bottom"><small class="hint">${esc(w.exercises.slice(0,2).map(x=>x.name).join(' · '))}</small>${w.archived?'':`<button class="button small" data-start="${esc(w.id)}">Start</button>`}</div><div class="section-actions">${controls}</div></article>`}
function render(){document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));const names={today:'Today',workouts:'Workouts',plans:'Plans',progress:'Progress'};document.getElementById('pageTitle').textContent=names[view];document.getElementById('eyebrow').textContent=view==='today'?'YOUR TRAINING':view.toUpperCase();document.getElementById('syncText').textContent=(data.activeSession&&resultsError(draftResults(data.activeSession)))?'Check workout entries · saved locally':definitionConflicts().length?definitionConflicts().length+' definition conflict(s) · review in Account':!navigator.onLine?'Offline · changes queued':lastSyncAt?'Synced · '+lastSyncAt.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):'Saved on this device';const c=document.getElementById('content');if(view==='today')c.innerHTML=today();if(view==='workouts')c.innerHTML=workouts();if(view==='plans')c.innerHTML=plans();if(view==='progress')c.innerHTML=progress();}
// A plan starts on the assigned local calendar date, not on a UTC instant.
function scheduledForDate(assignments,account,localDate){
  const dayNames=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const parse=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null;const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?d:null};
  const today=parse(localDate);if(!today||!account)return [];
  return assignments.filter(a=>a.status==='active'&&String(a.assigned_to).toLowerCase()===account.toLowerCase()).flatMap(a=>{
    const start=parse(a.starts_on);if(!start||start>today)return [];
    const weekNumber=Math.floor((today-start)/86400000/7)+1;
    const week=(a.plan_snapshot?.weeks||[]).find(w=>Number(w.week)===weekNumber);
    return (week?.workouts||[]).filter(w=>String(w.day||'').toLowerCase()===dayNames[today.getUTCDay()].toLowerCase()).map(workout=>({assignmentID:a.id,workout,week:weekNumber}));
  })
}
function todayScheduledHTML(){
  const date=new Date(),key=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  const schedule=scheduledForDate(sharedAssignments,sessionUser?.id,key);
  return schedule.length?'<section class="history-card"><h2>Scheduled for today</h2>'+schedule.map(row=>`<div class="progress-row"><div><b>${esc(row.workout.name)}</b><br><small>Week ${row.week} · ${row.workout.exercises?.length||0} exercises</small></div><button class="button small" data-start-assigned="${esc(JSON.stringify(row))}">Start</button></div>`).join('')+'</section>':'';
}
function copyAssignedPlan(id){
  const assignment=sharedAssignments.find(a=>a.id===id&&a.assigned_to===sessionUser?.id);
  if(!assignment?.plan_snapshot)return;
  const copy=structuredClone(assignment.plan_snapshot);copy.id=crypto.randomUUID();copy.name=(copy.name||'Assigned plan')+' Copy';copy.version=1;copy.status='private';
  data.plans.push(copy);save();render();toast('Private plan copy saved; original assignment unchanged');
}
function today(){const last=data.sessions.filter(s=>(!s.userID||ownsCustomRecord(s,sessionUser?.id||''))&&(!s.status||s.status==='completed')&&s.workout).sort((a,b)=>Date.parse(a.completedAt)-Date.parse(b.completedAt)).at(-1);const assigned=sharedAssignments.find(a=>a.assigned_to===sessionUser?.id&&a.status==='active');const assignedPlan=assigned?.plan_snapshot;return `${data.activeSession?`<section class="hero"><div class="hero-copy"><span class="pill">WORKOUT IN PROGRESS</span><h2>Pick up where you paused.</h2><p>${esc(data.activeSession.workout?.name||'Your saved workout')} · unfinished sets are still here.</p><button class="button" data-resume>Resume workout</button><button class="button secondary" data-manage-draft>Finish or cancel workout</button></div></section>`:''}${assigned&&assignedPlan?`<section class="hero"><div class="hero-copy"><span class="pill">ASSIGNED PLAN</span><h2>${esc(assignedPlan.name||'Your training plan')}</h2><p>Version ${assigned.plan_version} · began ${esc(assigned.starts_on)} · ${assignedPlan.weeks?.length||0} weeks</p><button class="button" data-view="plans">View schedule&nbsp; →</button></div></section>`:''}${todayScheduledHTML()}<section class="hero"><div class="hero-copy"><span class="pill">● READY WHEN YOU ARE</span><h2>Build strength for what you love.</h2><p>Your workouts, your schedule. Start with the Golf or AB routine, or build a workout around your own goals.</p><button class="button" data-view="workouts">Browse workouts&nbsp; →</button></div></section><div class="section-head"><div><h2>Pick up a workout</h2><p>Your preloaded routines are ready to go.</p></div><div class="section-actions"><button class="button secondary" data-action="create">＋ Create</button><button class="button secondary" data-action="import">⇧ Import</button></div></div><div class="workout-grid">${data.workouts.slice(0,2).map(card).join('')}</div>${last?`<div class="section-head"><div><h2>Recently completed</h2><p>${new Date(last.completedAt).toLocaleDateString()}</p></div></div>${card({...last.workout,source:'COMPLETED'})}`:''}`}
function workouts(){return `<div class="section-head"><div><h2>Your workout library</h2><p>Preloaded and personal workouts, saved on this device.</p></div><div class="section-actions"><button class="button secondary" data-action="create">＋ Create workout</button><button class="button secondary" data-action="import">⇧ Import</button></div></div><div class="workout-grid">${data.workouts.map(card).join('')||'<div class="empty-state">No workouts yet. Create one or import a ChatGPT workout.</div>'}</div>`}
function assignedPlanCard(a){const p=a.plan_snapshot||{};const done=data.sessions.filter(s=>s.assignmentID===a.id&&s.status==='completed').length;let rows='';(p.weeks||[]).forEach((week,wi)=>(week.workouts||[]).forEach(w=>{const payload=esc(JSON.stringify({assignmentID:a.id,workout:w}));rows+='<div class="progress-row"><div><b>Week '+(week.week||wi+1)+' · '+esc(w.day||'Unscheduled')+' · '+esc(w.name)+'</b><br><small>'+(w.exercises?.length||0)+' exercises · '+esc(fmtTarget(w.exercises?.[0]||{}))+'</small></div><button class="button small" data-start-assigned="'+payload+'">Start</button></div>'}));return '<article class="history-card"><div class="progress-row"><div><b>'+esc(p.name||p.title||'Assigned plan')+'</b><br><small>Starts '+esc(a.starts_on)+' · pinned version '+a.plan_version+'</small></div><span class="tag">'+done+' COMPLETED</span></div><button class="button secondary small" data-copy-assigned-plan="'+esc(a.id)+'">Copy to my plans</button>'+rows+'</article>'}
function ownerAssignmentCard(a){const m=memberRoster.find(x=>x.user_id===a.assigned_to);const p=a.plan_snapshot||{};const sessions=data.sessions.filter(s=>s.assignmentID===a.id);let sessionHTML='';sessions.forEach(s=>{let logHTML='';(s.results||[]).forEach(r=>{let setHTML='';(r.sets||[]).forEach((x,i)=>{setHTML+='<span class="history-set">'+(x.completed?'✓':'○')+' Set '+(i+1)+(x.reps?' · '+esc(x.reps)+' reps':'')+(x.load?' · '+esc(x.load):'')+(x.rpe?' · RPE '+esc(x.rpe):'')+'</span>'});logHTML+='<section><b>'+esc(r.exercise)+'</b><small>'+setHTML+'</small></section>'});sessionHTML+='<div class="history-detail"><b>'+esc(s.workout?.name||'Workout')+'</b><small>'+new Date(s.completedAt||s.startedAt).toLocaleString()+' · '+(s.results||[]).reduce((n,r)=>n+(r.sets||[]).filter(x=>x.completed).length,0)+' sets completed</small>'+logHTML+'</div>'});return '<details class="history-card"><summary><div><b>'+esc(m?.email||'Participant')+' · '+esc(p.name||'Plan')+'</b><small>Started '+esc(a.starts_on)+' · version '+a.plan_version+'</small></div><span class="tag">'+sessions.filter(s=>s.status==='completed').length+' DONE</span></summary>'+(sessionHTML||'<p class="hint">No sessions logged yet.</p>')+'</details>'}

function plans(){
 const own=data.plans||[];
 const assigned=sharedAssignments.filter(a=>a.assigned_to===sessionUser?.id);
 const ownerAssignments=accountRole==='owner'?sharedAssignments.filter(a=>a.assigned_by===sessionUser?.id):[];
 const planCards=own.map(p=>`<article class="history-card"><div class="progress-row"><div><b>${esc(p.name)}</b><br><small>${p.weeks?.length||0} weeks · version ${p.version||1}</small></div><span class="tag">PRIVATE</span></div>${accountRole==='owner'?`<div class="section-actions"><button class="button secondary small" data-assign-plan="${p.id}">Assign</button></div>`:''}<details><summary>View workouts</summary>${(p.weeks||[]).map((week,i)=>`<details><summary>Week ${esc(week.week||i+1)}</summary>${(week.workouts||[]).map(w=>`<div class="progress-row"><div><b>${esc(w.day||'')} · ${esc(w.name)}</b></div><button class="button small" data-start-assigned="${esc(JSON.stringify({assignmentID:null,workout:w}))}">Start</button></div>`).join('')}</details>`).join('')}</details></article>`).join('');
 const assignedCards=assigned.map(a=>assignedPlanCard(a)).join('');
 const ownerProgress=ownerAssignments.map(a=>ownerAssignmentCard(a)).join('');
 return `<section class="hero"><div class="hero-copy"><span class="pill">PLAN BUILDER</span><h2>Build a schedule from your workouts.</h2><p>Create a multiweek plan, assign a pinned copy, and review participant progress. Plan and session changes save offline and sync when connected.</p><div class="section-actions"><button class="button" data-action="create-plan">＋ Build a plan</button><button class="button secondary" data-action="import">Import plan</button></div></div></section><div class="section-head"><div><h2>My plans</h2><p>Plans stay private until you assign them.</p></div></div>${planCards||'<div class="empty-state">No plans yet. Build one from your workout library or import a JSON plan.</div>'}${assigned.length?`<div class="section-head"><div><h2>Assigned to me</h2><p>Your assigned plan versions remain fixed until the owner updates the assignment.</p></div></div>${assignedCards}`:''}${accountRole==='owner'?`<div class="section-head"><div><h2>Participant progress</h2><p>Completion and set results for plans you assigned.</p></div></div>${ownerProgress||'<div class="empty-state">No plan assignments yet.</div>'}`:''}`;
}
function planBuilder(){const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];const choices=data.workouts.filter(w=>!w.archived).map((w,i)=>`<div class="check-row"><label><input type="checkbox" name="workout" value="${esc(w.id)}"><span><b>${esc(w.name)}</b><small>${w.exercises.length} exercises</small></span></label><select name="day-${esc(w.id)}" aria-label="Schedule day for ${esc(w.name)}">${days.map((day,n)=>`<option ${n===Math.min(i*2,6)?'selected':''}>${day}</option>`).join('')}</select></div>`).join('');showModal('Build a multiweek plan','Choose workouts to repeat each week. The schedule can be adjusted later.',`<form id="builderForm"><label>Plan name<input name="name" required placeholder="e.g. Golf conditioning"></label><label>Weeks<input name="weeks" type="number" min="1" max="52" value="4" required></label><div class="divider"></div><p class="hint">Select one or more workout templates. They will be placed across each week in the selected order.</p>${choices}<div class="form-actions"><button class="button secondary" type="button" data-close>Cancel</button><button class="button">Save plan</button></div></form>`);document.getElementById('builderForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);const selected=f.getAll('workout').map(id=>{const workout=data.workouts.find(w=>w.id===id);return workout?{...structuredClone(workout),day:f.get(`day-${id}`)}:null}).filter(Boolean);if(!selected.length){toast('Select at least one workout');return}const count=Math.max(1,Number(f.get('weeks'))||1);const p={id:crypto.randomUUID(),name:f.get('name').trim(),version:1,status:'private',weeks:Array.from({length:count},(_,i)=>({week:i+1,workouts:structuredClone(selected)}))};data.plans.push(p);save();document.getElementById('modal').close();render();toast('Plan saved')};}
function progress(){
  const mine=data.sessions.filter(s=>!s.userID||s.userID===sessionUser?.id);
  const completedMine=mine.filter(s=>!s.status||s.status==='completed');
  const n=completedMine.length;
  const allSets=completedMine.reduce((sum,s)=>sum+(s.results||[]).reduce((n,r)=>n+(r.sets||[]).filter(x=>x.completed).length,0),0);
  const allExercises=completedMine.reduce((sum,s)=>sum+(s.results||[]).filter(r=>(r.sets||[]).some(x=>x.completed)).length,0);
  return `<div class="stats"><div class="stat-card"><span>Workouts completed</span><strong>${n}</strong></div><div class="stat-card"><span>Sets completed</span><strong>${allSets}</strong></div><div class="stat-card"><span>Exercises logged</span><strong>${allExercises}</strong></div></div><div class="section-head"><div><h2>Workout history</h2><p>Review actual sets, effort, and notes for each session.</p></div></div>${mine.length?`<div class="history-list">${[...mine].reverse().map(s=>{const completed=(s.results||[]).reduce((sum,r)=>sum+(r.sets||[]).filter(x=>x.completed).length,0);const planned=(s.results||[]).reduce((sum,r)=>sum+(r.sets||[]).length,0);return `<details class="history-card"><summary><div><b>${esc(s.workout.name)}</b><small>${s.status==='abandoned'?'Cancelled · excluded from progression · ':''}${new Date(s.completedAt).toLocaleString()}</small></div><span class="tag">${completed}/${planned} SETS</span></summary><div class="section-actions"><button class="button secondary small" data-edit-session="${esc(s.id)}">Correct logged results</button></div><div class="history-detail">${(s.results||[]).map(r=>`<section><b>${esc(r.exercise||r.exerciseName)}</b><small>${(r.sets||[]).map((set,i)=>`<span class="history-set">${set.completed?'✓':'○'} Set ${i+1}${set.reps?` · ${esc(set.reps)} reps`:''}${set.load?` · ${esc(set.load)} ${esc(r.loadUnit||'')}`:''}${set.distance?` · ${esc(set.distance)} ${esc(r.distanceUnit||'')}`:''}${(set.durationSeconds||set.duration)?` · ${esc(set.durationSeconds||set.duration)} sec`:''}${set.rpe?` · RPE ${esc(set.rpe)}`:''}</span>`).join('')}</small>${r.notes?`<small class="history-note">${esc(r.notes)}</small>`:''}</section>`).join('')}${s.notes?`<p class="history-note"><b>Workout note:</b> ${esc(s.notes)}</p>`:''}</div></details>`}).join('')}</div>`:'<div class="empty-state">Finish a workout and your history will appear here.</div>'}`
}
function editSession(id){const session=data.sessions.find(s=>s.id===id);if(!session||(!ownsCustomRecord(session,sessionUser.id)&&session.userID))return;showModal('Correct logged results','Changes update only this workout record; the original workout prescription stays saved.',`<form id="editSessionForm">${(session.results||[]).map((result,ri)=>`<section class="log-exercise"><h3>${esc(result.exercise||result.exerciseName||`Exercise ${ri+1}`)}</h3>${(result.sets||[]).map((set,si)=>`<div class="set-log-card"><strong>Set ${si+1}</strong><label class="done-toggle"><input type="checkbox" data-ri="${ri}" data-si="${si}" data-field="completed" ${set.completed?'checked':''}> Completed</label><div class="set-log-fields">${['reps','load','distance','durationSeconds','rpe'].map(key=>`<label>${({durationSeconds:'Duration (seconds)',rpe:'RPE'})[key]||key}<input data-ri="${ri}" data-si="${si}" data-field="${key}" value="${esc(set[key]??set[key==='durationSeconds'?'duration':'']??'')}"></label>`).join('')}</div></div>`).join('')}<label>Exercise notes<input data-note-ri="${ri}" value="${esc(result.notes||'')}"></label></section>`).join('')}<label>Workout notes<textarea name="notes">${esc(session.notes||'')}</textarea></label><div class="form-actions"><button type="button" class="button secondary" data-close>Cancel</button><button class="button">Save correction</button></div></form>`);document.getElementById('editSessionForm').onsubmit=e=>{e.preventDefault();const revised=structuredClone(session);revised.results.forEach((result,ri)=>{result.sets.forEach((set,si)=>{document.querySelectorAll(`[data-ri="${ri}"][data-si="${si}"]`).forEach(input=>{if(input.dataset.field==='completed')set.completed=input.checked;else {const key=input.dataset.field;if(input.value.trim())set[key]=input.value.trim();else delete set[key]}})});result.notes=document.querySelector(`[data-note-ri="${ri}"]`)?.value||''});const error=resultsError(revised.results);if(error){toast(error);return}revised.notes=new FormData(e.target).get('notes');revised.updatedAt=new Date().toISOString();Object.assign(session,revised);if(syncBusy)assignmentSyncRequested=true;save();document.getElementById('modal').close();render();toast('Workout history corrected')}}
function showModal(title,subtitle,body){const m=document.getElementById('modal');m.innerHTML=`<div class="modal-head"><div><h2>${title}</h2><p>${subtitle||''}</p></div><button class="close" data-close aria-label="Close">×</button></div><div class="modal-body">${body}</div>`;if(!m.open)m.showModal()}
let editingWorkoutID=null;
function addForm(existing=null){editingWorkoutID=existing?.id||null;const old=existing?.exercises||[];showModal(existing?'Edit workout':'Create a workout','Edit prescriptions, movement groups, and units. Saved sessions keep their original workout snapshot.',`<form id="createForm"><div class="form-grid"><label class="field-full">Workout name<input name="name" required value="${esc(existing?.name||'')}" placeholder="e.g. Upper body strength"></label><label class="field-full">Description<textarea name="description">${esc(existing?.description||'')}</textarea></label></div><div class="divider"></div><h3 style="font:700 14px Manrope">Exercises</h3><datalist id="exerciseSuggestions">${[...new Set(data.workouts.flatMap(w=>w.exercises.map(x=>x.name)))].map(n=>`<option value="${esc(n)}">`).join('')}</datalist><div id="exerciseRows"></div><button class="button secondary small" type="button" id="addExercise">＋ Add exercise</button><div class="form-actions"><button class="button" type="submit">${existing?'Save new version':'Save workout'}</button></div></form>`);if(old.length)old.forEach(ex=>addExerciseRow(ex));else addExerciseRow();document.getElementById('addExercise').onclick=()=>addExerciseRow();document.getElementById('exerciseRows').onclick=e=>{const btn=e.target.closest('[data-move]');if(!btn)return;const row=btn.closest('.exercise-row');const sibling=btn.dataset.move==='up'?row.previousElementSibling:row.nextElementSibling;if(sibling)btn.dataset.move==='up'?row.parentElement.insertBefore(row,sibling):row.parentElement.insertBefore(sibling,row)};document.getElementById('createForm').onsubmit=saveWorkout;}
function addExerciseRow(ex={}){const box=document.getElementById('exerciseRows');const row=document.createElement('div');row.className='exercise-row';row.innerHTML=`<div class="exercise-controls"><button type="button" data-move="up" aria-label="Move up">↑</button><button type="button" data-move="down" aria-label="Move down">↓</button></div><label>Exercise<input class="ex-name" list="exerciseSuggestions" required value="${esc(ex.name||'')}" placeholder="Exercise name"></label><label>Sets<input class="ex-sets" type="number" min="1" value="${esc(ex.sets||'')}" placeholder="—"></label><label>Rounds<input class="ex-rounds" type="number" min="1" value="${esc(ex.rounds||'')}" placeholder="—"></label><label>Reps<input class="ex-reps" value="${esc(ex.reps||'')}" placeholder="10 or 10 each"></label><label>Load<input class="ex-load" type="number" min="0" value="${esc(ex.load??'')}" placeholder="—"></label><label>Load unit<select class="ex-load-unit"><option>lb</option><option ${ex.loadUnit==='kg'?'selected':''}>kg</option><option ${ex.loadUnit==='lb / hand'?'selected':''}>lb / hand</option></select></label><label>Distance<input class="ex-distance" type="number" min="0" value="${esc(ex.distance??'')}" placeholder="—"></label><label>Distance unit<select class="ex-distance-unit">${['yd','ft','m','mi','km'].map(u=>`<option ${ex.distanceUnit===u?'selected':''}>${u}</option>`).join('')}</select></label><label>Seconds<input class="ex-duration" type="number" min="0" value="${esc(ex.durationSeconds??'')}" placeholder="—"></label><label>Side<input class="ex-side" value="${esc(ex.side||'')}" placeholder="each / left / right"></label><label>Group<input class="ex-group" value="${esc(ex.group||'')}" placeholder="Superset A / Circuit"></label><label>Tempo<input class="ex-tempo" value="${esc(ex.tempo||'')}" placeholder="3-1-2"></label><label>Rest sec<input class="ex-rest" type="number" min="0" value="${esc(ex.restSeconds??'')}" placeholder="—"></label><label>RPE<input class="ex-rpe" type="number" min="1" max="10" value="${esc(ex.rpe??'')}" placeholder="—"></label><label class="field-full">Exercise notes<input class="ex-notes" value="${esc(ex.notes||'')}" placeholder="Cues or modifications"></label>`;box.appendChild(row)}
function saveWorkout(ev){ev.preventDefault();const f=new FormData(ev.target);const exercises=[...document.querySelectorAll('.exercise-row')].map(r=>{const e={name:r.querySelector('.ex-name').value.trim()};const values={sets:['.ex-sets',Number],rounds:['.ex-rounds',Number],load:['.ex-load',Number],distance:['.ex-distance',Number],durationSeconds:['.ex-duration',Number],restSeconds:['.ex-rest',Number],rpe:['.ex-rpe',Number]};for(const [key,[selector,convert]] of Object.entries(values)){const v=r.querySelector(selector).value;if(v!=='')e[key]=convert(v)}for(const [key,selector] of Object.entries({reps:'.ex-reps',side:'.ex-side',group:'.ex-group',tempo:'.ex-tempo',notes:'.ex-notes'})){const v=r.querySelector(selector).value.trim();if(v)e[key]=v}if(e.load!==undefined)e.loadUnit=r.querySelector('.ex-load-unit').value;if(e.distance!==undefined)e.distanceUnit=r.querySelector('.ex-distance-unit').value;return e});if(!exercises.length||exercises.some(e=>!e.name)){toast('Add at least one named exercise');return}const old=data.workouts.find(w=>w.id===editingWorkoutID);const w={...(old||{}),id:old?.id||crypto.randomUUID(),name:f.get('name').trim(),description:f.get('description').trim(),category:old?.category||'Custom',source:old?.source||'My workout',version:(old?.version||1)+(old?1:0),versions:old?[...(old.versions||[]),{version:old.version||1,definition:structuredClone(old),savedAt:new Date().toISOString()}]:[],exercises};if(old)data.workouts=data.workouts.map(x=>x.id===old.id?w:x);else data.workouts.push(w);save();document.getElementById('modal').close();view='workouts';render();toast(old?'Workout version saved':'Workout saved')}
function duplicateWorkout(id){const original=data.workouts.find(w=>w.id===id);if(!original)return;const copy=structuredClone(original);copy.id=crypto.randomUUID();copy.name=original.name+' Copy';copy.source='My workout';copy.version=1;copy.versions=[];data.workouts.push(copy);save();render();toast('Workout copied')}
function archiveWorkout(id){const w=data.workouts.find(x=>x.id===id);if(!w)return;w.archived=true;save();render();toast('Workout archived')}
function importForm(){showModal('Import a workout','Paste ChatGPT workout text or load an app-format JSON file. Nothing saves until you review it.',`<div class="form-grid"><label class="field-full">JSON file<input id="jsonFile" type="file" accept="application/json,.json"></label><label class="field-full">Paste workout text or JSON<textarea id="importText" placeholder="Paste JSON or an exercise list here…"></textarea></label></div><p class="hint">Example: Goblet squat — 3 sets x 10 reps at 35 lb. Ambiguous fields stay blank for you to review.</p><div class="form-actions"><button class="button secondary" data-close>Cancel</button><button class="button" id="parseImport">Review import</button></div>`);document.getElementById('jsonFile').onchange=async e=>{if(e.target.files[0])document.getElementById('importText').value=await e.target.files[0].text()};document.getElementById('parseImport').onclick=parseImport;}
function parseText(text){const lines=text.split(/\n|\r/).map(s=>s.replace(/^\s*(?:[-*•]|\d+\.)\s*/, '').trim()).filter(Boolean);const exercises=[];for(const line of lines){const m=line.match(/^(.+?)(?:\s*[—–-]\s*|:\s*)(?:(\d+)\s*(?:sets?|x)\s*)?(?:(\d+)\s*(?:reps?|x))?(?:\s*(?:at|@)\s*([\d.]+)\s*(lb|lbs|kg))?/i);if(!m)continue;const e={name:m[1].replace(/[:—–-]$/,'').trim()};if(m[2])e.sets=+m[2];if(m[3])e.reps=+m[3];if(m[4])e.load=+m[4],e.loadUnit=/kg/i.test(m[5])?'kg':'lb';exercises.push(e)}return {type:'workout',name:'Imported workout',exercises}}
function parseImport(){const raw=document.getElementById('importText').value.trim();if(!raw){toast('Paste workout content first');return}let obj;try{obj=JSON.parse(raw)}catch{obj=parseText(raw)}if(obj.workout)obj=obj.workout;if(!obj.exercises&&!obj.weeks){toast('Could not find exercises or plan weeks. Check the import format.');return}if(obj.weeks){showPlanReview(obj);return}if(!Array.isArray(obj.exercises)||!obj.exercises.length){toast('No exercises found to review');return}showImportReview(obj)}
function showPlanReview(obj){const weeks=Array.isArray(obj.weeks)?obj.weeks:[];showModal('Review imported plan','Check the plan structure and each week before saving.',`<form id="planReviewForm"><label>Plan name<input name="name" value="${esc(obj.name||'Imported plan')}" required></label><div class="divider"></div><div class="progress-list">${weeks.map((week,i)=>`<div class="progress-row"><div><b>Week ${esc(week.week||i+1)}</b><br><small>${(week.workouts||[]).map(w=>`${esc(w.name||'Untitled')}: ${esc((w.exercises||[]).map(ex=>`${ex.name} (${fmtTarget(ex)})`).join(' · '))}`).join('<br>')}</small></div><span class="tag">${(week.workouts||[]).reduce((n,w)=>n+(w.exercises||[]).length,0)} EXERCISES</span></div>`).join('')}</div><p class="hint" style="margin-top:13px">Saved plans remain private until assigned. Workouts with missing targets stay visibly flagged for your follow-up.</p><div class="form-actions"><button class="button secondary" type="button" data-back-import>Back</button><button class="button" type="submit">Save private plan</button></div></form>`);document.querySelector('[data-back-import]').onclick=importForm;document.getElementById('planReviewForm').onsubmit=e=>{e.preventDefault();const plan={...obj,id:crypto.randomUUID(),name:new FormData(e.target).get('name'),status:'private'};data.plans.push(plan);save();document.getElementById('modal').close();view='plans';render();toast('Plan saved as a private draft')}}
function showImportReview(obj){const fields=[['sets','Sets'],['rounds','Rounds'],['reps','Reps'],['load','Load'],['loadUnit','Load unit'],['distance','Distance'],['distanceUnit','Distance unit'],['durationSeconds','Seconds'],['side','Side'],['rpe','RPE'],['tempo','Tempo'],['restSeconds','Rest sec'],['group','Group'],['notes','Notes']];showModal('Review imported workout','Edit any exercise or prescription before saving.',`<form id="reviewForm"><label>Workout name<input name="name" value="${esc(obj.name||'Imported workout')}" required></label><div class="divider"></div>${obj.exercises.map((e,i)=>`<section class="log-exercise import-exercise"><h3>Exercise ${i+1}</h3><label>Name<input data-exercise="${i}" data-key="name" value="${esc(e.name||'')}" required></label><div class="import-fields">${fields.map(([key,label])=>`<label>${label}<input data-exercise="${i}" data-key="${key}" value="${esc(e[key]??'')}" ${key==='rpe'?'type="number" min="1" max="10"':''}></label>`).join('')}</div><p class="hint">${esc(fmtTarget(e))}</p></section>`).join('')}<p class="hint">Missing values remain blank. Fill in the targets you want to preserve before saving.</p><div class="form-actions"><button class="button secondary" type="button" data-back-import>Back</button><button class="button" type="submit">Save to My workouts</button></div></form>`);document.querySelector('[data-back-import]').onclick=importForm;document.getElementById('reviewForm').onsubmit=e=>{e.preventDefault();const exercises=obj.exercises.map((original,i)=>{const updated={...original};document.querySelectorAll(`[data-exercise="${i}"]`).forEach(input=>{const key=input.dataset.key;const value=input.value.trim();if(!value){delete updated[key];return}updated[key]=['sets','rounds','load','distance','durationSeconds','rpe','restSeconds'].includes(key)?Number(value):key==='reps'&&/^\d+$/.test(value)?Number(value):value});return updated});const w={...obj,exercises,id:crypto.randomUUID(),name:new FormData(e.target).get('name'),category:'Imported',source:'My workout'};data.workouts.push(w);save();document.getElementById('modal').close();view='workouts';render();toast('Imported workout saved')}}

// Keep the selected movement and its actual loading convention in the session snapshot.
const movementKey=name=>String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const alternativeGroups=[
  [['High-Rep Dumbbell Curl','12-15','lb / hand'],['EZ Bar Curl','10-12','lb']],
  [['Single-Arm Reverse-Grip Cable Pushdown','12-15','lb','each'],['Rope Triceps Pushdown','12-15','lb']],
  [['Landmine Rotational Press','10-12','lb','each'],['Seated Dumbbell Shoulder Press','8-12','lb / hand']],
  [['Incline Dumbbell Triceps Extension','12-15','lb / hand'],['Overhead Cable Triceps Extension','12-15','lb']],
  [['Chest Supported Row','10-12','lb'],['Chest-Supported Dumbbell Row','10-12','lb / hand']],
  [['Suitcase Carry',null,'lb / hand','each'],["Farmer's Carry",null,'lb / hand']]
];
function exerciseOptions(e){
  const key=movementKey(e.name);
  let group=alternativeGroups.find(g=>g.some(a=>movementKey(a[0])===key));
  if(key.startsWith('wristcurl')||key.startsWith('reversewristcurl')||/^(cable|dumbbell|plate|ezbar)(reverse)?wristcurl$/.test(key)){
    const movement=key.includes('reverse')?'Reverse Wrist Curl':'Wrist Curl';
    group=['Cable','Dumbbell','Plate','EZ-Bar'].map(x=>[x+' '+movement,e.reps||'15-20',x==='Dumbbell'?'lb / hand':'lb',x==='Dumbbell'?'each':undefined]);
  }
  if(!group)return [e];
  const options=group.map(([name,reps,loadUnit,side])=>{
    if(movementKey(name)===key)return e;
    const rpeNote=e.notes?.match(/RPE [0-9]+(?:-[0-9]+)?/)?.[0]||'';
    const variant={...e,name,load:0,loadUnit,notes:[rpeNote, /deload/i.test(e.notes||'')?'Deload: do not use for normal load progression.':'', key.includes('wristcurl')?'Use supported forearms, light resistance, and controlled reps; increase only after both sets reach 20 reps at target RPE.':'', side==='each'?'Complete both sides before rest.':'', e.distance!=null?'50 yards '+(side==='each'?'per side (100 total)':'total')+'; record load per hand.':''].filter(Boolean).join(' ')};
    delete variant.side;
    if(side)variant.side=side;
    if(reps)variant.reps=reps;else delete variant.reps;
    if(e.distance!=null){variant.distance=50;variant.distanceUnit='yd'}
    return variant;
  });
  return options;
}
const isDeload=w=>!!w&&/deload/i.test([w.name,w.description,...(w.exercises||[]).map(e=>e.notes)].join(' '));
const loadUnitKey=e=>String(e.loadUnit||'lb').toLowerCase().replace(/[^a-z]/g,'');

// Read-only history from the original tracker. Only verified movement/unit aliases are eligible.
const originalMovements={
 'barbell-bench-press':['barbellbenchpress','lb',5], 'barbell-bench-press-volume':['barbellbenchpress','lb',5],
 'barbell-back-squat':['barbellbacksquat','lb',5], 'seated-cable-row':['seatedcablerow','lb',0],
 'incline-dumbbell-press':['inclinedumbbellpress','lbhand',5], 'lat-pulldown':['latpulldown','lb',0],
 'leg-press':['legpress','lb',0], 'leg-extension':['legextension','lb',0], 'seated-leg-curl':['seatedlegcurl','lb',0],
 'hack-squat-machine':['hacksquat','lb',0], 'hack-squat':['hacksquat','lb',0], 'trap-bar-deadlift':['trapbardeadlift','lb',5],
 'machine-seated-calf-raise':['machineseatedcalfraise','lb',0], 'rope-triceps-pushdown':['ropetricepspushdown','lb',0],
 'flat-dumbbell-press':['dumbbellchestpress','lbhand',5], 'dumbbell-chest-press':['dumbbellchestpress','lbhand',5],
 'dumbbell-floor-press--sub--dumbbell-press':['dumbbellchestpress','lbhand',5],
 'ez-bar-curl':['ezbarcurl','lb',5], 'cable-chest-fly':['cablechestfly','lb',0],
 'seated-dumbbell-shoulder-press':['seateddumbbellshoulderpress','lbhand',5],
 'chest-supported-row':['chestsupporteddumbbellrow','lbhand',5], 'chest-supported-dumbbell-row':['chestsupporteddumbbellrow','lbhand',5],
 'cable-overhead-triceps-extension':['overheadcabletricepsextension','lb',0], 'overhead-cable-triceps-extension':['overheadcabletricepsextension','lb',0],
 'cable-crunch':['cablecrunch','lb',0], 'pallof-press':['pallofpress','lb',0],
 'farmer-carry':['farmerscarry','lbhand',5], 'farmers-carry':['farmerscarry','lbhand',5],
 'dumbbell-romanian-deadlift':['dumbbellromaniandeadlift','lbhand',5]
};
const originalDays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
function originalRecommendation(e,w,rows,userID){
  if(!userID||e.load==null||isDeload(w))return null;
  const key=movementKey(e.name),unit=loadUnitKey(e);
  const candidates=(rows||[]).filter(x=>{
    if(x.user_id?.toLowerCase()!==userID.toLowerCase()||x.done!==true||x.skipped||x.deleted_at||x.week<1||x.week>=10)return false;
    const actual=x.exercise_id.split('--sub--').at(-1);
    const mapping=originalMovements[x.exercise_id]||originalMovements[actual];
    return mapping?.[0]===key&&mapping[1]===unit;
  });
  candidates.sort((a,b)=>b.week-a.week||originalDays.indexOf(b.day)-originalDays.indexOf(a.day)||b.set_number-a.set_number||String(b.completed_at||b.updated_at||'').localeCompare(String(a.completed_at||a.updated_at||'')));
  const last=candidates[0];if(!last)return null;
  const load=Number(last.weight),reps=Number(last.reps),rpe=Number(last.rpe);
  if(!(load>0&&reps>0))return null;
  const mapping=originalMovements[last.exercise_id]||originalMovements[last.exercise_id.split('--sub--').at(-1)];
  const source='Original Power Builder · Week '+last.week+' '+last.day+' · '+load+' lb × '+reps+(e.distance?' yd':' reps')+(rpe>=1&&rpe<=10?' · RPE '+rpe:'');
  if(e.distance){
    if(key!=='farmerscarry'||e.distanceUnit!=='yd'||e.side==='each'||reps!==Number(e.distance))return null;
    return {amount:load,reason:source+' · Confirm starting load for this distance',manual:true};
  }
  const min=Number(String(e.reps||'').match(/^\d+/)?.[0]);if(!min)return null;
  if(!(rpe>=1&&rpe<=10))return {amount:load,reason:source+' · No recorded RPE; choose a conservative starting load',manual:true};
  // Adjust for the new higher-repetition range, with capped RIR and no first-session increase.
  const targetEffort=Math.min(8,Math.max(6,Number(e.rpe)||7));
  const reserve=Math.min(3,10-rpe),targetReserve=10-targetEffort;
  const estimate=Math.min(load,load*(30+reps+reserve)/(30+min+targetReserve));
  const step=mapping[2],amount=step?Math.floor(estimate/step)*step:Math.floor(estimate);
  if(!(amount>0))return null;
  return {amount,reason:source+' · '+(step?'Conservative starting estimate for the new rep range':'Starting estimate; round down to an available machine setting'),manual:!step};
}
async function readOriginalHistory(userID){
  const rows=[];
  for(let offset=0;;offset+=500){
    const result=await supabaseClient.from('set_logs').select('id,user_id,week,day,exercise_id,set_number,weight,reps,rpe,done,skipped,deleted_at,completed_at,updated_at').eq('user_id',userID).eq('done',true).is('deleted_at',null).lt('week',10).order('id').range(offset,offset+499);
    if(result.error)throw result.error;
    const page=result.data||[];rows.push(...page.filter(x=>x.user_id?.toLowerCase()===userID.toLowerCase()));
    if(page.length<500)return rows;
  }
}

function weightRecommendation(e,w,sessions,userID,originalHistory=[]){
  if(e.load==null||isDeload(w))return null;
  const target=String(e.reps||'').match(/\d+/g)?.map(Number)||[];
  if(!target.length&&!e.distance)return null;
  const key=movementKey(e.name),unit=loadUnitKey(e);
  const history=sessions.filter(s=>(!s.userID||s.userID.toLowerCase()===userID?.toLowerCase())&&(!s.status||s.status==='completed')&&!isDeload(s.workout)).sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt));
  for(const s of history){
    const previous=s.workout?.exercises?.find(x=>movementKey(x.name)===key&&loadUnitKey(x)===unit&&(!e.distance||x.distance===e.distance&&x.distanceUnit===e.distanceUnit&&x.side===e.side));
    if(!previous)continue;
    const result=(s.results||[]).find(r=>movementKey(r.exercise||r.exerciseName)===key);
    const done=(result?.sets||[]).filter(x=>x.completed);
    if(!done.length)continue;
    const last=done.at(-1),load=Number(last.load),rpe=Number(last.rpe),performance=Number(e.distance?last.distance:last.reps);
    if(!(load>0&&rpe>=1&&rpe<=10&&performance>0))return null;
    const min=e.distance||target[0],max=e.distance||target.at(-1);
    const wrist=key.includes('wristcurl'),limit=Math.min(8,wrist?Number(e.notes?.match(/RPE [0-9]+-([0-9]+)/)?.[1]||e.rpe||8):8),step=(['lb','lbhand'].includes(unit)&&!wrist&&!/cable|machine|landmine|plate|pulldown|legpress|legextension|legcurl|facepull|chestsupportedrow|calfraise/.test(key)&&/barbell|trapbar|dumbbell|carry|ezbar/.test(key))?5:null;
    const reduce=rpe===10||performance<min;
    const increase=!reduce&&performance>=max&&rpe<=limit&&(!wrist||(done.length>=(e.sets||1)&&done.every(x=>Number(x.reps)>=max&&Number(x.rpe)>=1&&Number(x.rpe)<=limit)));
    const amount=step?(reduce?Math.max(0,load-step):increase?load+step:load):load;
    const reason=reduce?(step?'Consider reducing':'Consider reducing by the smallest available increment'):increase?(step?'Increase':'Increase by the smallest available increment'):'Maintain and build reps';
    return {amount,reason,base:load,manual:!step&&(reduce||increase)};
  }
  return originalRecommendation(e,w,originalHistory,userID);
}
function isActiveStatus(status){return status==='paused'||status==='in_progress'}
function draftResults(draft){
  let cursor=0;
  return (draft.workout?.exercises||[]).map((exercise,i)=>{
    const count=Math.max(1,+exercise.sets||+exercise.rounds||1);
    const sets=structuredClone((draft.sets||[]).slice(cursor,cursor+count));cursor+=count;
    return {exercise:exercise.name,loadUnit:exercise.loadUnit||'lb',distanceUnit:exercise.distanceUnit||'yd',sets,notes:draft.exerciseNotes?.[i]||'',completed:sets.some(x=>x.completed)};
  });
}
function concludeDraft(cancelled){
  const draft=data.activeSession;if(!draft)return false;
  const error=resultsError(draftResults(draft));if(!cancelled&&error){toast(error);return false}
  const now=new Date().toISOString();
  const session={id:draft.id,userID:sessionUser.id,assignmentID:draft.assignmentID||null,workout:structuredClone(draft.workout),results:draftResults(draft),notes:draft.notes||'',startedAt:draft.startedAt||now,completedAt:now,status:cancelled?'abandoned':'completed',updatedAt:now};
  data.sessions=[...data.sessions.filter(s=>s.id!==draft.id),session];data.activeSession=null;if(typeof localStorage!=='undefined')localStorage.removeItem(STORE+sessionUser.id+':rest:'+draft.id);
  if(syncBusy)assignmentSyncRequested=true;
  save();document.getElementById('modal').close();render();toast(cancelled?'Workout cancelled; logs retained':'Partial workout saved');
  return true;
}
function manageDraft(next=null){
  if(!data.activeSession)return;
  showModal('End unfinished workout',esc(data.activeSession.workout?.name||'Workout')+' has unfinished sets. Choose how to close it.',`<p class="hint">Finishing retains completed sets in progression. Cancelling retains logs but excludes this workout from progression.</p><div class="form-actions"><button type="button" class="button secondary" data-close>Keep paused</button><button type="button" class="button secondary" id="cancelDraft">Cancel workout</button><button type="button" class="button" id="finishDraft">Finish partial workout</button></div>`);
  document.getElementById('cancelDraft').onclick=()=>{if(concludeDraft(true)&&next)next()};
  document.getElementById('finishDraft').onclick=()=>{if(concludeDraft(false)&&next)next()};
}
function prepareWorkout(id,assignmentID=null,workout=null){
  const w=workout||data.workouts.find(x=>x.id===id);if(!w)return;
  if(data.activeSession){
    const d=data.activeSession;
    if(d.workoutID===id&&(d.assignmentID||null)===assignmentID){startWorkout(id,assignmentID,d.workout);return}
    manageDraft(()=>prepareWorkout(id,assignmentID,w));return;
  }
  const groups=w.exercises.map(exerciseOptions);
  showModal(esc(w.name),'Choose an exercise variation for this session. The plan stays unchanged.',`<form id="prepareForm">${groups.map((g,i)=>`<section class="log-exercise"><label>${esc(w.exercises[i].name)}${g.length>1?`<select name="variant-${i}">${g.map((x,j)=>`<option value="${j}" ${movementKey(x.name)===movementKey(w.exercises[i].name)?'selected':''}>${esc(x.name)} · ${esc(fmtTarget(x))}</option>`).join('')}</select>`:`<small>${esc(fmtTarget(g[0]))}</small>`}</label></section>`).join('')}<div class="form-actions"><button type="button" class="button secondary" data-close>Cancel</button><button class="button">Start workout</button></div></form>`);
  document.getElementById('prepareForm').onsubmit=event=>{event.preventDefault();const f=new FormData(event.target);const selected={...w,exercises:groups.map((g,i)=>g[Number(f.get('variant-'+i)||0)])};startWorkout(id,assignmentID,selected)};
}

// Rest timer is local to this device and session. A deadline, rather than a
// decrementing counter, survives a suspended browser or a reopened workout.
function restTimerSeconds(timer,now=Date.now()){return timer.deadline?Math.max(0,Math.ceil((timer.deadline-now)/1000)):Math.max(0,timer.remaining||0)}
function setupRestTimer(form){
  const account=sessionUser?.id,id=data.activeSession?.id;if(!account||!id)return;
  const key=STORE+account+':rest:'+id;let timer={duration:90,remaining:90,deadline:null};
  try{const saved=JSON.parse(localStorage.getItem(key));if(saved&&Number.isFinite(saved.duration)&&saved.duration>=15&&saved.duration<=600)timer=saved}catch{}
  const box=form.querySelector('[data-rest-timer]');if(!box)return;
  const duration=box.querySelector('[data-rest-duration]'),display=box.querySelector('[data-rest-display]'),toggle=box.querySelector('[data-rest-toggle]');
  duration.value=timer.duration;
  const persist=()=>localStorage.setItem(key,JSON.stringify(timer));
  const draw=()=>{const seconds=restTimerSeconds(timer);if(timer.deadline&&seconds===0){timer.deadline=null;timer.remaining=0;persist()}display.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');toggle.textContent=timer.deadline?'Pause':seconds?'Start / resume':'Start again';duration.disabled=!!timer.deadline};
  duration.onchange=()=>{const seconds=Number(duration.value);if(!Number.isInteger(seconds)||seconds<15||seconds>600){duration.value=timer.duration;return}timer={duration:seconds,remaining:seconds,deadline:null};persist();draw()};
  toggle.onclick=()=>{if(timer.deadline){timer.remaining=restTimerSeconds(timer);timer.deadline=null}else{timer.remaining=timer.remaining||timer.duration;timer.deadline=Date.now()+timer.remaining*1000}persist();draw()};
  box.querySelector('[data-rest-reset]').onclick=()=>{timer.remaining=timer.duration;timer.deadline=null;persist();draw()};
  draw();const ticker=setInterval(()=>{if(!form.isConnected||!document.getElementById('modal').open||sessionUser?.id!==account){clearInterval(ticker);return}draw()},250);
}
function startWorkout(id,assignmentID=null,assignedWorkout=null){
  const draft=data.activeSession?.workoutID===id&&(data.activeSession?.assignmentID||null)===assignmentID?data.activeSession:null;const w=draft?.workout||assignedWorkout||data.workouts.find(x=>x.id===id);if(!w)return;activeWorkout=structuredClone(w);activeAssignmentID=assignmentID;
  const planned=w.exercises.reduce((sum,e)=>sum+Math.max(1,+e.sets||+e.rounds||1),0);
  const exercises=w.exercises.map((e,i)=>{const rec=weightRecommendation(e,w,data.sessions,sessionUser?.id,data.originalHistory||[]);return `<section class="log-exercise" data-log-exercise="${i}"><div class="log-exercise-head"><div><span class="eyebrow">${esc(e.group||`EXERCISE ${String(i+1).padStart(2,'0')}`)}</span><h3>${esc(e.name)}</h3></div><span class="tag">${esc(e.sets||e.rounds||1)} ${e.rounds?'ROUNDS':'SETS'}</span></div><p class="planned-target"><b>Planned</b><span>${esc(fmtTarget(e))}</span></p>${rec?`<p class="hint"><b>${rec.manual?'Reference load':'Suggested load'}: ${rec.amount} ${esc(e.loadUnit||'lb')}</b> · ${esc(rec.reason)}</p>`:e.load===0?'<p class="hint">Choose a starting load; no recommendation yet.</p>':''}${e.notes?`<p class="hint">${esc(e.notes)}</p>`:''}${Array.from({length:Math.max(1,+e.sets||+e.rounds||1)},(_,n)=>`<div class="set-log-card" data-set-row><div class="set-log-head"><strong>${e.rounds?'Round':'Set'} ${n+1}</strong><label class="done-toggle"><input type="checkbox" data-completed><span>Complete</span></label></div><div class="set-log-fields">${e.reps!==undefined?`<label>Reps<input inputmode="numeric" placeholder="Target ${esc(e.reps)}" data-field="reps"></label>`:''}${e.load!==undefined?`<label>Load · ${esc(e.loadUnit||'lb')}<input inputmode="decimal" placeholder="${rec&&!rec.manual?'Suggested '+rec.amount:e.load>0?'Target '+esc(e.load):'Actual load'}" data-field="load">${rec&&!rec.manual?`<button type="button" class="button secondary small" data-use-load="${rec.amount}">Use ${rec.amount}</button>`:''}</label>`:''}${e.distance!==undefined?`<label>Distance · ${esc(e.distanceUnit||'yd')}<input inputmode="decimal" placeholder="Target ${esc(e.distance)}" data-field="distance"></label>`:''}${e.durationSeconds!==undefined?`<label>Time · sec<input inputmode="numeric" placeholder="Target ${esc(e.durationSeconds)}" data-field="durationSeconds"></label>`:''}<div class="rpe-control"><label>RPE · 1–10<input inputmode="decimal" data-field="rpe" placeholder="Not set"></label><div class="rpe-grid" role="group" aria-label="Select RPE">${Array.from({length:10},(_,n)=>`<button type="button" class="button secondary small" data-rpe-value="${n+1}" aria-pressed="false">${n+1}</button>`).join('')}</div><button type="button" class="button secondary small" data-rpe-value="">Clear</button></div></div></div>`).join('')}<label class="session-note-label">Exercise notes<input placeholder="Add a note for this exercise" data-note></label></section>`}).join('');
  showModal(esc(w.name),'Record your actual work set by set. Planned targets stay unchanged.',`<div class="session-summary"><div><b>${planned} planned sets</b><small>${w.exercises.length} exercises · check off each set as you finish</small></div><strong id="sessionProgressCount">0 / ${planned}</strong><div class="bar"><i id="sessionProgressBar" style="width:0%"></i></div></div><form id="sessionForm"><section class="log-exercise" data-rest-timer><div class="progress-row"><div><strong>Rest timer</strong><p class="hint">On this device only</p></div><strong data-rest-display role="timer">1:30</strong></div><label>Seconds (15–600)<input type="number" min="15" max="600" step="1" value="90" data-rest-duration></label><div class="form-actions"><button type="button" class="button" data-rest-toggle>Start / resume</button><button type="button" class="button secondary" data-rest-reset>Reset</button></div></section><div class="session-exercises">${exercises}</div><label class="session-note-label">Workout notes<textarea name="notes" placeholder="How did the workout feel? Any details to remember?"></textarea></label><div class="form-actions"><button class="button secondary" type="button" id="pauseSession">Pause & save</button><button class="button secondary" type="button" id="cancelSession">Cancel workout</button><button class="button" type="submit">Finish workout</button></div></form>`);
  const form=document.getElementById('sessionForm');
  if(draft){form.querySelectorAll('[data-set-row]').forEach((row,i)=>{const state=draft.sets?.[i];if(!state)return;row.dataset.setId=state.id||crypto.randomUUID();row.querySelector('[data-completed]').checked=!!state.completed;row.querySelectorAll('[data-field]').forEach(input=>input.value=state[input.dataset.field]||'')});form.querySelectorAll('[data-note]').forEach((el,i)=>el.value=draft.exerciseNotes?.[i]||'');form.elements.notes.value=draft.notes||'';updateSessionProgress()}
  form.addEventListener('click',event=>{const rpe=event.target.closest('[data-rpe-value]');if(rpe){const row=rpe.closest('[data-set-row]');row.querySelector('[data-field="rpe"]').value=rpe.dataset.rpeValue;persistSessionDraft(id);validateWorkoutForm(form);return}const button=event.target.closest('[data-use-load]');if(!button)return;const row=button.closest('[data-set-row]');if(row.querySelector('[data-completed]').checked)return;row.querySelector('[data-field="load"]').value=button.dataset.useLoad;persistSessionDraft(id)});
  form.oninput=event=>{if(event.target.closest("[data-rest-timer]"))return;updateSessionProgress();persistSessionDraft(id);validateWorkoutForm(form)};form.onchange=event=>{if(event.target.closest("[data-rest-timer]"))return;updateSessionProgress();persistSessionDraft(id);validateWorkoutForm(form)};form.onsubmit=finishWorkout;if(!draft)persistSessionDraft(id);validateWorkoutForm(form);setupRestTimer(form);
  document.getElementById('pauseSession').onclick=()=>{persistSessionDraft(id);document.getElementById('modal').close();render();toast('Workout paused and saved on this device')};
  document.getElementById('cancelSession').onclick=()=>{persistSessionDraft(id);if(confirm('Cancel this workout? Logged sets will be kept but excluded from progression.'))concludeDraft(true)};
}
function persistSessionDraft(workoutID){const form=document.getElementById('sessionForm');if(!form)return;const sets=[...form.querySelectorAll('[data-set-row]')].map(row=>{const x={id:row.dataset.setId||(row.dataset.setId=crypto.randomUUID()),completed:row.querySelector('[data-completed]').checked};row.querySelectorAll('[data-field]').forEach(input=>{if(input.value)x[input.dataset.field]=input.value});return x});data.activeSession={id:data.activeSession?.workoutID===workoutID?data.activeSession.id:crypto.randomUUID(),workoutID,userID:sessionUser.id,assignmentID:activeAssignmentID,workout:structuredClone(activeWorkout),sets,exerciseNotes:[...form.querySelectorAll('[data-note]')].map(x=>x.value),notes:form.elements.notes.value,startedAt:data.activeSession?.startedAt||new Date().toISOString(),status:'paused',updatedAt:new Date().toISOString()};save()}
function validateWorkoutForm(form){
  let first=null;
  form.querySelectorAll('[data-set-row]').forEach(row=>{
    const values={};row.querySelectorAll('[data-field]').forEach(el=>values[el.dataset.field]=el.value);
    row.querySelectorAll('[data-rpe-value]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.rpeValue!==''&&values.rpe===button.dataset.rpeValue)));const error=actualSetError(values);let message=row.querySelector('[data-set-error]');
    if(error&&!message){message=document.createElement('p');message.dataset.setError='';message.setAttribute('role','status');message.className='hint';row.appendChild(message)}
    if(message){message.textContent=error||'';message.hidden=!error}
    if(error&&!first)first=error;
  });
  return first;
}
function updateSessionProgress(){const rows=[...document.querySelectorAll('[data-set-row]')];const done=rows.filter(r=>r.querySelector('[data-completed]').checked).length;const count=document.getElementById('sessionProgressCount');const bar=document.getElementById('sessionProgressBar');if(count)count.textContent=`${done} / ${rows.length}`;if(bar)bar.style.width=`${rows.length?done/rows.length*100:0}%`}
function finishWorkout(e){e.preventDefault();persistSessionDraft(activeWorkout.id);const error=resultsError(draftResults(data.activeSession));if(error){toast(error);return}if(concludeDraft(false)){view='progress';render()}}
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),2300)}
function authRedirect(){return new URL('./',window.location.href).toString()}
function renderAuth(){
  const gate=document.getElementById('authGate'),shell=document.querySelector('.app-shell'),host=document.getElementById('authContent');
  if(sessionUser&&membershipMessage){shell.hidden=true;gate.hidden=false;host.innerHTML=`<h1>Access needed</h1><p class="auth-copy">${esc(membershipMessage)}</p><button class="button" id="accessSignOut">Sign out</button>`;document.getElementById('accessSignOut').onclick=()=>supabaseClient.auth.signOut();return}
  if(sessionUser&&authMode!=='set-password'){gate.hidden=true;shell.hidden=false;return}
  shell.hidden=true;gate.hidden=false;
  if(authMode==='set-password'){
    host.innerHTML=`<h1>Set your password</h1><p class="auth-copy">Choose a password for your invited Power Builder Custom account.</p><form id="setPasswordForm"><label>New password<input name="password" type="password" minlength="12" autocomplete="new-password" required></label><label>Confirm password<input name="confirm" type="password" minlength="12" autocomplete="new-password" required></label>${authMessage?`<p class="auth-message" role="status">${esc(authMessage)}</p>`:''}<button class="button" ${authBusy?'disabled':''}>${authBusy?'Saving…':'Save password'}</button></form>`;
    document.getElementById('setPasswordForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),password=f.get('password');authMessage='';if(password.length<12){authMessage='Use at least 12 characters.';renderAuth();return}if(password!==f.get('confirm')){authMessage='Passwords do not match.';renderAuth();return}authBusy=true;renderAuth();const {error}=await supabaseClient.auth.updateUser({password});authBusy=false;if(error){authMessage=error.message;renderAuth();return}authMode='signin';authMessage='Password saved. You can now sign in.';history.replaceState({},'',location.pathname+location.search);renderAuth()};return;
  }
  const reset=authMode==='reset';
  host.innerHTML=`<h1>${reset?'Reset your password':'Welcome back'}</h1><p class="auth-copy">${reset?'We’ll email a secure password link if this invited account exists.':'Sign in with the email and password for your invitation.'}</p><form id="authForm"><label>Email<input name="email" type="email" autocomplete="email" value="${esc(authEmail)}" required></label>${reset?'': '<label>Password<input name="password" type="password" autocomplete="current-password" required></label>'}${authMessage?`<p class="auth-message" role="status">${esc(authMessage)}</p>`:''}<button class="button" ${authBusy?'disabled':''}>${authBusy?(reset?'Sending…':'Signing in…'):(reset?'Email me a password link':'Sign in')}</button></form><button class="auth-link" id="toggleAuth">${reset?'Back to sign in':'Forgot or need to set your password?'}</button><small class="auth-foot">Invitation-only access. Ask the app owner to invite you.</small>`;
  document.getElementById('authForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),email=f.get('email').trim(),password=f.get('password');authEmail=email;authMessage='';authBusy=true;renderAuth();try{if(reset){const {error}=await supabaseClient.auth.resetPasswordForEmail(email,{redirectTo:authRedirect()});if(error)throw error;authMessage='If the invited account exists, a password link is on its way.'}else{const {error}=await supabaseClient.auth.signInWithPassword({email,password});if(error)throw error}}catch(err){authMessage=err instanceof Error?err.message:'Could not complete sign in.'}finally{authBusy=false;renderAuth()}};
  document.getElementById('toggleAuth').onclick=()=>{authMode=reset?'signin':'reset';authMessage='';renderAuth()};
}
function activateSession(session){
  if(!session){membershipMessage='';sessionUser=null;data={workouts:structuredClone(seed),sessions:[],plans:[],pendingAssignments:[]};authMode='signin';renderAuth();return}
  sessionUser=session.user;if(syncBusy)assignmentSyncRequested=true;membershipMessage='';data=load();accountRole=localStorage.getItem(STORE+sessionUser.id+':role')||'member';memberRoster=JSON.parse(localStorage.getItem(STORE+sessionUser.id+':roster')||'[]');sharedAssignments=JSON.parse(localStorage.getItem(STORE+sessionUser.id+':assignments')||'[]');view='today';render();renderAuth();syncCloud();
}
document.getElementById('profileButton').onclick=showAccount;
supabaseClient.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY'||(event==='SIGNED_IN'&&location.hash.includes('type=invite'))){authMode='set-password';renderAuth()}setTimeout(()=>activateSession(session),0)});
supabaseClient.auth.getSession().then(({data:{session}})=>{if(location.hash.includes('type=recovery')||location.hash.includes('type=invite'))authMode='set-password';activateSession(session)});
renderAuth();
document.addEventListener('click',e=>{const copy=e.target.closest('[data-copy-assigned-plan]');if(copy){copyAssignedPlan(copy.dataset.copyAssignedPlan);return}const corrected=e.target.closest('[data-edit-session]');if(corrected){editSession(corrected.dataset.editSession);return}const assign=e.target.closest('[data-assign-plan]');if(assign){assignPlanForm(assign.dataset.assignPlan);return}const assigned=e.target.closest('[data-start-assigned]');if(assigned){const payload=JSON.parse(assigned.dataset.startAssigned);prepareWorkout(payload.workout.id,payload.assignmentID,payload.workout);return}if(e.target.closest('[data-manage-draft]')){manageDraft();return}if(e.target.closest('[data-resume]')){const draft=data.activeSession;startWorkout(draft.workoutID,draft.assignmentID||null,draft.workout);return}const action=e.target.closest('[data-action]')?.dataset.action;if(action==='create-plan'){planBuilder();return}const v=e.target.closest('[data-view]');if(v){view=v.dataset.view;render();return}const edit=e.target.closest('[data-edit-workout]');if(edit){const workout=data.workouts.find(w=>w.id===edit.dataset.editWorkout);if(workout)addForm(workout);return}const duplicate=e.target.closest('[data-duplicate-workout]');if(duplicate){duplicateWorkout(duplicate.dataset.duplicateWorkout);return}const archive=e.target.closest('[data-archive-workout]');if(archive){archiveWorkout(archive.dataset.archiveWorkout);return}const start=e.target.closest('[data-start]');if(start){prepareWorkout(start.dataset.start);return}const oldAction=e.target.closest('[data-action]')?.dataset.action;if(oldAction==='create')addForm();if(oldAction==='import')importForm();if(e.target.closest('[data-close]'))document.getElementById('modal').close()});
window.addEventListener('online',()=>{render();syncCloud()});window.addEventListener('offline',render);if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});render();

