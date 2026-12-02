/* Browser-local service stand-in. The production client is replaced before it runs; all remote traffic aborts. */
import { readFileSync, readdirSync } from 'node:fs';
const dir=new URL('../content/',import.meta.url);
export async function mockTeam(context,role='owner') {
  const content=Object.fromEntries(readdirSync(dir).filter(f=>f.endsWith('.json')).map(f=>[f.slice(0,-5),JSON.parse(readFileSync(new URL(f,dir)))]));
  await context.route('https://**',r=>r.abort());
  await context.route('**/workroom/config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.WORKROOM={supabaseUrl:"http://127.0.0.1:4174/__local_mock",supabaseKey:"local-test",domain:"example.test"};'}));
  await context.route('**/workroom/vendor/supabase-2.120.0.js',r=>r.fulfill({contentType:'text/javascript',body:`(${install.toString()})(${JSON.stringify(content)},${JSON.stringify(role)});`}));
}
function install(content,role) {
  const copy=x=>JSON.parse(JSON.stringify(x));
  const rows={editors:[{email:'editor@example.test',name:'Local test',role,active:true}],documents:Object.entries(content).filter(([id])=>!['figures','media','downloads'].includes(id)).map(([id,draft])=>({id,type:id.split('-')[0],title:({landing:'Landing and Floor',essays:'Field Notes',faq:'Questions',sheets:'Floor drawer: What you get, Field books',research:'Research','legal-privacy':'Privacy','legal-terms':'Terms',settings:'Settings'})[id]||draft.title,draft:copy(draft),draft_version:1,status:'draft'})),figures:copy(content.figures.figures),downloads:[],media:[],activity:[],events:[]};
  window.__mock={calls:[],uploads:[],rows,published:false,oauth:[],providerToken:null};
  const realFetch=window.fetch;
  window.fetch=(input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href),id=url.pathname.match(/\/content\/([^/]+)\.json$/)?.[1];
    if(window.__mock.published&&id&&content[id])return Promise.resolve(new Response(JSON.stringify(content[id]),{headers:{'Content-Type':'application/json'}}));
    if(window.__mock.published&&url.pathname.endsWith('/build.json'))return Promise.resolve(new Response(JSON.stringify({documents:Object.fromEntries(Object.keys(content).map(id=>[id,'mock-hash']))}),{headers:{'Content-Type':'application/json'}}));
    return realFetch(input,init);
  };
  class Query {
    constructor(table){this.table=table;this.filters=[];this.op='select';}
    select(){return this;} eq(k,v){this.filters.push(x=>x[k]===v);return this;} order(){return this;} limit(){return this;} gte(){return this;}
    update(value){this.op='update';this.value=value;return this;} insert(value){this.op='insert';this.value=value;return this;} upsert(value){this.op='upsert';this.value=value;return this;}
    single(){this.one=true;return this;} maybeSingle(){this.one=true;return this;}
    then(resolve,reject){try{let selected=(rows[this.table]||[]).filter(x=>this.filters.every(f=>f(x)));
      if(this.op==='update')selected.forEach(x=>Object.assign(x,copy(this.value)));
      if(['insert','upsert'].includes(this.op)){const added=Array.isArray(this.value)?this.value:[this.value];selected=added.map(v=>{const key=v.id?'id':v.slug?'slug':'key';let old=this.op==='upsert'?(rows[this.table]||[]).find(x=>x[key]===v[key]):null;if(old)Object.assign(old,copy(v));else{old={draft_version:1,...copy(v)};(rows[this.table]??=[]).push(old);}return old;});}
      return Promise.resolve({data:copy(this.one?selected[0]||null:selected),error:null}).then(resolve,reject);
    }catch(e){return Promise.reject(e).then(resolve,reject);}}
  }
  const client={from:table=>new Query(table),rpc:async(name,body)=>({data:null,error:null}),auth:{getSession:async()=>({data:{session:{user:{email:'editor@example.test'},provider_token:window.__mock.providerToken}}}),onAuthStateChange:()=>{},signOut:async()=>{},signInWithOAuth:async options=>{window.__mock.oauth.push(options);return {error:window.__mock.oauthError||null};}},storage:{from:bucket=>({upload:async(path,file)=>{window.__mock.uploads.push({bucket,path,size:file.size});return {error:null};}})},functions:{invoke:async(name,{body})=>{
    window.__mock.calls.push({name,body});
    if(name==='publish'){for(const id of body.document_ids){const doc=rows.documents.find(d=>d.id===id);content[id]=copy(doc.draft);doc.published_at=new Date().toISOString();doc.published_by='editor@example.test';}content.downloads={items:copy(rows.downloads.filter(d=>!d.archived))};content.figures={figures:copy(rows.figures)};window.__mock.published=true;return {data:{job_id:'local-only-job'},error:null};}
    if(name==='publish-status')return {data:{status:'live'},error:null};return {data:{},error:null};
  }}};
  window.supabase={createClient:()=>client};
}
