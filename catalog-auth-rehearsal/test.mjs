import assert from 'node:assert/strict';
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
const root='http://127.0.0.1:19002';
const secret=process.env.PB_JWT_SECRET;
assert.ok(secret?.length===64);
const {createClient}=createRequire(pathToFileURL(process.env.PB_SDK_PACKAGE))('@supabase/supabase-js');
const original=await import(pathToFileURL(process.env.PB_ORIGINAL_ADAPTER));
const custom=await import(pathToFileURL(process.env.PB_CUSTOM_ADAPTER));
const en=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const data=en({alg:'HS256',typ:'JWT'})+'.'+en({role:'anon',iss:'fixture',exp:Math.floor(Date.now()/1000)+7200});
const key=data+'.'+createHmac('sha256',secret).update(data).digest('base64url');
const makeClient=()=>createClient(root,key,{
 auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
 global:{fetch:(input,init)=>{
  const u=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  assert.equal(u.origin,root,'Loopback only');
  assert.ok(/^\/(auth|rest)\/v1\//.test(u.pathname),'Unexpected path');
  return fetch(input,init);
 }}
});
function db(sql){
 const guard="DO $$ BEGIN IF current_database()<>'pb_auth_fixture' THEN RAISE EXCEPTION 'Synthetic only'; END IF; END $$;\n";
 execFileSync('docker',['compose','-p',process.env.PB_FIXTURE_PROJECT,'-f',process.env.PB_COMPOSE_FILE,'exec','-T','db','psql','-X','-U','postgres','-d','pb_auth_fixture','-v','ON_ERROR_STOP=1','-q'],{input:guard+sql,stdio:['pipe','pipe','inherit']});
}
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
const pwd=randomBytes(24).toString('hex');
const emails=['original-fixture@example.com','custom-fixture@example.com','nonmember-fixture@example.com'];
const clients=emails.map(makeClient);
const ids=[];
for(let i=0;i<clients.length;i++){
 const c=clients[i];
 const signup=await c.auth.signUp({email:emails[i],password:pwd});
 assert.equal(signup.error,null,'Synthetic signup failed');
 const wrong=await c.auth.signInWithPassword({email:emails[i],password:pwd+'wrong'});
 assert.ok(wrong.error,'Bad password accepted');
 const login=await c.auth.signInWithPassword({email:emails[i],password:pwd});
 assert.equal(login.error,null,'Actual Supabase password login failed');
 assert.ok(login.data.session?.access_token);
 ids.push(login.data.user.id);
 assert.equal((await c.auth.getUser()).data.user.id,ids[i]);
}
console.log('PASS real GoTrue signup, bad-password denial, password sign-in and getUser');
db("INSERT INTO public.members VALUES ("+q(ids[0])+"); INSERT INTO public.power_custom_memberships VALUES ("+q(ids[1])+");");
const rid='synthetic-auth-v1';
const exercises=Array.from({length:505},(_,i)=>({id:'test-'+String(i).padStart(4,'0'),name:'Synthetic exercise '+i,family:'fixture',category:'strength',equipment:i%2?'Dumbbell':'Barbell',primary:['Chest'],secondary:[],tracking:'load_reps',load_basis:'total',distance_unit:null,status:'ready',reason:'Synthetic only'}));
const aliases=exercises.map((x,i)=>({key:'syntheticexercise'+String(i).padStart(4,'0'),catalog_id:x.id}));
const legacy_map=[{product:'original',source_type:'fixture',external_key:'old-key',context:'',catalog_id:exercises[0].id}];
const edges=[{from_id:exercises[0].id,to_id:exercises[2].id,decision:'suggested',reason:'Synthetic only',requires_prescription:true}];
const bundle={release_id:rid,contract_version:1,exercises,aliases,legacy_map,edges};
const counts={exercises:exercises.length,aliases:aliases.length,legacy_map:legacy_map.length,edges:edges.length};
const digest=createHash('sha256').update(custom.stableJSON(bundle)).digest('hex');
const row=(t,items)=>"INSERT INTO public.pb_catalog_"+t+" SELECT * FROM jsonb_populate_recordset(NULL::public.pb_catalog_"+t+","+q(JSON.stringify(items.map(x=>({release_id:rid,...x}))))+"::jsonb);\n";
db("INSERT INTO public.pb_catalog_releases VALUES ("+q(rid)+",1,"+q(digest)+","+q(JSON.stringify(counts))+"::jsonb,'staged');\n"+
 row('exercises',exercises.map(({id,primary,secondary,...x})=>({catalog_id:id,primary_muscles:primary,secondary_muscles:secondary,...x})))+
 row('aliases',aliases.map(({key,...x})=>({normalized_alias:key,...x})))+row('legacy_map',legacy_map)+row('edges',edges));
for(let i=0;i<3;i++){
 const c=clients[i], member=await c.from('members').select('user_id'), customMember=await c.from('power_custom_memberships').select('user_id');
 assert.equal(member.error,null);assert.equal(customMember.error,null);
 assert.deepEqual(member.data.map(x=>x.user_id),i===0?[ids[0]]:[]);
 assert.deepEqual(customMember.data.map(x=>x.user_id),i===1?[ids[1]]:[]);
 const staged=await c.from('pb_catalog_exercises').select('catalog_id').limit(1);
 assert.equal(staged.error,null);assert.equal(staged.data.length,0);
}
const anon=makeClient();assert.ok((await anon.from('pb_catalog_exercises').select('catalog_id')).error);
console.log('PASS membership isolation, staged visibility and anonymous denial');
db("UPDATE public.pb_catalog_releases SET state='published'; UPDATE public.pb_catalog_channels SET enabled=true,active_release="+q(rid)+";");
for(const [adapter,product,i] of [[original,'original',0],[custom,'custom',1]]){
 // Explicitly exercise real token refresh before paging.
 const refreshed=await clients[i].auth.refreshSession();
 assert.equal(refreshed.error,null);assert.equal(refreshed.data.user.id,ids[i]);
 for(const platform of ['web','ios']){
  const result=await adapter.fetchCatalog(clients[i],product,platform);
  assert.equal(result.enabled,true);assert.deepEqual(result.manifest.counts,counts);
  assert.equal(result.manifest.snapshot_sha256,digest);
  assert.equal(result.bundle.exercises.length,505);
 }
 const denied=await clients[i].from('pb_catalog_exercises').insert({});
 assert.ok(denied.error);
}
assert.deepEqual(await custom.fetchCatalog(clients[2],'custom','web'),{enabled:false});
const cacheMap=new Map();
const cache={get:k=>cacheMap.get(k),set:(k,v)=>cacheMap.set(k,v)};
const opts={client:clients[1],product:'custom',platform:'web',accountId:ids[1],cache,capabilities:['load_reps'],localEnabled:true};
const provider=await custom.loadCatalog(opts);
assert.ok(provider?.equipmentOptions.includes('Barbell'));
assert.equal(provider.alternatives(exercises[0].id).length,1);
assert.ok(await custom.loadCatalog({...opts,online:false}));
assert.equal(await custom.loadCatalog({...opts,accountId:ids[2],online:false}),null);
console.log('PASS refreshed real Auth sessions, four channel paths, 505-row pagination, checksums, filters, substitutions, cache isolation and write denial');
// Native harness may run against the same fixture before it is disabled.
if(process.env.PB_NATIVE_RUN==='1'){
 const path=process.env.PB_NATIVE_CONFIG;
 writeFileSync(path,JSON.stringify({url:root,key,password:pwd,emails,ids,digest}),{mode:0o600});
 execFileSync('bash',[process.env.PB_NATIVE_SCRIPT,path],{stdio:'inherit'});
}
db("UPDATE public.pb_catalog_channels SET enabled=false,active_release=NULL;");
assert.equal(await custom.loadCatalog(opts),null);
assert.equal(await custom.loadCatalog({...opts,online:false}),null);
for(const [adapter,product,i] of [[original,'original',0],[custom,'custom',1]]){
 assert.deepEqual(await adapter.fetchCatalog(clients[i],product,'web'),{enabled:false});
 const out=await clients[i].auth.signOut({scope:'local'}); assert.equal(out.error,null);
 assert.equal((await clients[i].auth.getSession()).data.session,null);
 assert.ok((await clients[i].from('pb_catalog_exercises').select('catalog_id')).error);
}
console.log('PASS disable/rollback, sign-out and subsequent anonymous denial');
