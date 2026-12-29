// Shared read-only reference contract. No session IDs, mutations, or load-transfer logic.
export const normalize = s => String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const blocked = new Set(['verify','resistance_reps','assisted_reps']);
const compare=(a,b)=>a<b?-1:a>b?1:0;
export function stableJSON(x) {
 if(Array.isArray(x))return '['+x.map(stableJSON).join(',')+']';
 if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort(compare).map(k=>JSON.stringify(k)+':'+stableJSON(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stableJSON(x))))).map(b=>b.toString(16).padStart(2,'0')).join('');
const fields={
 exercises:'catalog_id,name,family,category,equipment,primary_muscles,secondary_muscles,tracking,load_basis,distance_unit,status,reason',
 aliases:'normalized_alias,catalog_id',
 legacy_map:'product,source_type,external_key,context,catalog_id',
 edges:'from_id,to_id,decision,reason,requires_prescription'
};
const order={exercises:['catalog_id'],aliases:['normalized_alias'],legacy_map:['product','source_type','external_key','context'],edges:['from_id','to_id']};
const cmpRows=(keys)=>(a,b)=>{for(const k of keys){const n=compare(a[k],b[k]);if(n)return n}return 0;};
function project(kind,x){
 if(kind==='exercises'){const {catalog_id:id,primary_muscles:primary,secondary_muscles:secondary,...rest}=x;return {id,primary,secondary,...rest};}
 if(kind==='aliases'){const {normalized_alias:key,...rest}=x;return {key,...rest};}
 return x;
}
export async function verifyBundle(b,m){
 if(b.contract_version!==1||m.contract_version!==1||b.release_id!==m.release_id)throw Error('Unsupported contract');
 for(const k of Object.keys(fields))if(b[k].length!==m.counts[k])throw Error('Count mismatch: '+k);
 if(await digest(b)!==m.snapshot_sha256)throw Error('Checksum mismatch');
 const ids=new Map(b.exercises.map(e=>[e.id,e]));
 if(ids.size!==b.exercises.length)throw Error('Duplicate exercise ID');
 if(new Set(b.aliases.map(a=>a.key)).size!==b.aliases.length||b.aliases.some(a=>!ids.has(a.catalog_id)))throw Error('Alias integrity');
 if(new Set(b.legacy_map.map(a=>JSON.stringify([a.product,a.source_type,a.external_key,a.context]))).size!==b.legacy_map.length||b.legacy_map.some(a=>!ids.has(a.catalog_id)))throw Error('Legacy map integrity');
 if(new Set(b.edges.map(e=>JSON.stringify([e.from_id,e.to_id]))).size!==b.edges.length||b.edges.some(e=>!ids.has(e.from_id)||!ids.has(e.to_id)||e.from_id===e.to_id||ids.get(e.from_id).status==='held'||ids.get(e.to_id).status==='held'||e.requires_prescription!==true||!['suggested','conditional'].includes(e.decision)||(e.decision==='suggested'&&ids.get(e.to_id).status!=='ready')))throw Error('Invalid edge');
 return b;
}
// Supabase JS v2 adapter. Fetch only immutable release rows; paginate using stable keys.
export async function fetchCatalog(client,product,platform){
 const channel=await client.from('pb_catalog_channels').select('enabled,active_release,min_contract').eq('product',product).eq('platform',platform).maybeSingle();
 if(channel.error)throw Error('Catalog channel unavailable');
 // A successful disabled response is authoritative; do not fall back to enabled cache.
 if(!channel.data?.enabled||!channel.data.active_release)return {enabled:false};
 if(channel.data.min_contract>1)throw Error('Unsupported minimum contract');
 const rid=channel.data.active_release;
 const release=await client.from('pb_catalog_releases').select('release_id,contract_version,snapshot_sha256,counts,state').eq('release_id',rid).eq('state','published').single();
 if(release.error||!release.data)throw Error('Catalog release unavailable');
 const m=release.data,b={release_id:rid,contract_version:m.contract_version};
 for(const kind of Object.keys(fields)){
  const rows=[];
  const count=m.counts[kind];
  if(!Number.isSafeInteger(count)||count<0||count>100000)throw Error('Invalid manifest count');
  for(let start=0;start<count;start+=500){
   let q=client.from('pb_catalog_'+kind).select(fields[kind]).eq('release_id',rid);
   for(const key of order[kind])q=q.order(key,{ascending:true});
   const result=await q.range(start,Math.min(start+499,count-1));
   if(result.error||!Array.isArray(result.data)||result.data.length!==Math.min(500,count-start))throw Error('Incomplete catalog page');
   rows.push(...result.data);
  }
  // Literal codepoint order, rather than server collation, reproduces source serializer.
  b[kind]=rows.sort(cmpRows(order[kind])).map(x=>project(kind,x));
 }
 await verifyBundle(b,m);
 return {enabled:true,bundle:b,manifest:m};
}
export function createCatalog(bundle,{capabilities=[],product='custom',programIds}={}){
 const ids=new Map(bundle.exercises.map(x=>[x.id,x])), aliases=new Map(bundle.aliases.map(x=>[x.key,x.catalog_id])), allowed=new Set(capabilities);
 const aliasById=new Map;for(const a of bundle.aliases){if(!aliasById.has(a.catalog_id))aliasById.set(a.catalog_id,[]);aliasById.get(a.catalog_id).push(a.key);}
 const legacy=new Map(bundle.legacy_map.map(x=>[JSON.stringify([x.product,x.source_type,x.external_key,x.context]),x.catalog_id]));
 const valid=e=>!!e&&e.status!=='held'&&!blocked.has(e.tracking)&&allowed.has(e.tracking)&&(product!=='original'||programIds instanceof Set&&programIds.has(e.id));
 const resolve=name=>ids.get(name)??ids.get(aliases.get(normalize(name)));
 const resolveLegacy=(type,key,context='')=>ids.get(legacy.get(JSON.stringify([product,type,key,context])));
 const search=q=>{const n=normalize(q);return bundle.exercises.filter(e=>valid(e)&&(normalize(e.name).includes(n)||(aliasById.get(e.id)||[]).some(x=>x.includes(n))))};
 const alternatives=(id,explicit=false)=>valid(ids.get(id))?bundle.edges.filter(x=>x.from_id===id&&valid(ids.get(x.to_id))&&x.decision===(explicit?'conditional':'suggested')).map(x=>({...x,exercise:ids.get(x.to_id)})):[];
 const available=bundle.exercises.filter(valid);
 const equipmentOptions=[...new Set(available.map(e=>e.equipment))].sort(compare);
 const muscleOptions=[...new Set(available.flatMap(e=>e.primary))].sort(compare);
 const browse=(query='',equipment='',muscle='')=>search(query).filter(e=>(!equipment||e.equipment===equipment)&&(!muscle||e.primary.includes(muscle))).sort((a,b)=>compare(a.name,b.name)||compare(a.id,b.id));
 return {releaseId:bundle.release_id,resolve,resolveLegacy,search,alternatives,valid,browse,equipmentOptions,muscleOptions};
}
// Cache injected by product; keyed by verified account and channel. Explicit live disable
// clears eligibility, never returns an active cached provider. Failed fetch may use verified cache.
export async function loadCatalog({client,product,platform,accountId,cache,online=true,capabilities,programIds,localEnabled=false}){
 if(!localEnabled||!accountId)return null;
 const key='pb-catalog:v1:'+JSON.stringify([accountId,product,platform]);
 // Cache failure is never a workout failure.
 const read=async()=>{try{return await cache?.get(key)}catch{return null}};
 const write=async v=>{try{await cache?.set(key,v)}catch{}};
 let state;
 if(online){
  try {state=await fetchCatalog(client,product,platform);await write(state);if(!state.enabled)return null;}
  catch {state=await read();}
 }else state=await read();
 if(!state?.enabled)return null;
 try{await verifyBundle(state.bundle,state.manifest);return createCatalog(state.bundle,{capabilities,product,programIds});}catch{return null;}
}
