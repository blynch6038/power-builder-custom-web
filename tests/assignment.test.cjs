const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const ctx=vm.createContext({
  sessionUser:{id:'owner'},
  accountRole:'owner',
  memberRoster:[{user_id:'cole',email:'cole@example.test',role:'member'},{user_id:'owner',email:'owner@example.test',role:'owner'},{user_id:'other-owner',email:'other@example.test',role:'owner'}],
  data:{plans:[{id:'plan',version:1}],pendingAssignments:[]},
  sharedAssignments:[],crypto:{randomUUID:()=> 'assignment-id'},structuredClone, navigator:{onLine:true},
  syncBusy:false,assignmentSyncRequested:false,save:()=>{},toast:()=>{},syncCloud:()=>{}
});
vm.runInContext(source.slice(source.indexOf('function assignmentParticipants()'),source.indexOf('function queueInvitation(')),ctx);
assert.deepEqual(Array.from(vm.runInContext('assignmentParticipants().map(m=>m.user_id)',ctx)),['owner','cole']);
assert.equal(vm.runInContext('queuePlanAssignment("plan","owner","2026-12-28")',ctx),true);
assert.equal(ctx.data.pendingAssignments.length,1);
assert.equal(ctx.data.pendingAssignments[0].assigned_to,'owner');
assert.equal(vm.runInContext('queuePlanAssignment("plan","owner","2026-12-28")',ctx),false);
assert.equal(vm.runInContext('queuePlanAssignment("plan","other-owner","2026-12-28")',ctx),false);
assert.equal(vm.runInContext('queuePlanAssignment("plan","cole","2026-12-28")',ctx),true);
assert.equal(ctx.data.pendingAssignments.length,2);
ctx.accountRole='member';
assert.equal(vm.runInContext('queuePlanAssignment("plan","cole","2026-12-29")',ctx),false);
assert.match(source,/upsert\(a,\{onConflict:'id',ignoreDuplicates:true\}\)/);
console.log('Assignment participant, owner, duplicate protection and insert-only retry tests passed.');
