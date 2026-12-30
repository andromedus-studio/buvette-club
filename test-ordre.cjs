const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const S=require('./sync-core.js');
const state=process.env.BUVETTE_SAUVEGARDE_TEST ? JSON.parse(fs.readFileSync(process.env.BUVETTE_SAUVEGARDE_TEST,'utf8')) : {caisse:0,fond:0,session:'test',produits:[{id:'p',nom:'P',stock:1,variantes:[{id:'a',nom:'A',stock:1},{id:'b',nom:'B',stock:2}]}],mouvements:[],bilans:[]};
const base=S.encode(state.etat||state);
const cible=Object.keys(base).find(id=>base[id].type==='variante');
assert.ok(cible,'Une variante est nécessaire');
base[cible].ordre+=100;
const attendu=S.decode(base);
const plan=S.planOrdre(base);
assert.ok(plan.length);
const corrige=S.clone(base); for(const c of plan)corrige[c.id].ordre=c.ordre;
assert.deepEqual(S.decode(corrige),attendu);
assert.equal(S.planOrdre(corrige).length,0);
const sans=S.clone(attendu); const parent=sans.produits.find(p=>p.variantes.some(v=>v.id===base[cible].value.id));
parent.variantes=parent.variantes.filter(v=>v.id!==base[cible].value.id);
const op=S.operation(attendu,sans,{id:'suppression-test',uid:'test',date:'2026-01-01'});
assert.doesNotThrow(()=>S.applyOperation(base,op,false));
const modifie=S.clone(base);modifie[cible].value.stock=(modifie[cible].value.stock||0)+1;
assert.throws(()=>S.applyOperation(modifie,op,false),/a changé/);
async function scenario(concurrent) {
  let docs=S.clone(base),writes=[],message='';
  const ref=id=>({id});
  const collection={doc:ref,get:async()=>({forEach:f=>Object.keys(docs).forEach(id=>f({id,data:()=>S.clone(docs[id])}))})};
  const c={BuvetteSync:S,firebaseConfig:{projectId:'demo-test'},fb:{local:false,user:{uid:'test'},role:'admin',fs:{runTransaction:async fn=>{if(concurrent)docs.meta.revision++;await fn({get:async r=>({exists:!!docs[r.id],data:()=>S.clone(docs[r.id])}),update:(r,k,v)=>writes.push([r.id,k,v])});}}},uidSync:'test',caissePartagee:'test',syncPrete:true,navigator:{onLine:true},localStorage:{length:0},rendre:()=>{},majStatutSync:()=>{},flashInitial:m=>{message=m},window:{addEventListener:()=>{}},console,setTimeout,clearTimeout};
  vm.createContext(c);vm.runInContext(fs.readFileSync('sync-caisse.js','utf8'),c);c.caissePartagee='test';c.uidSync='test';c.docsRef=()=>collection;
  await c.renumeroterCatalogue();
  if(concurrent){assert.equal(writes.length,0);assert.match(message,/changé/);} else {assert.equal(writes.length,plan.length+1);assert.match(message,/corrigé/);}
}
(async()=>{await scenario(false);await scenario(true);console.log('OK ordre : sauvegarde, suppression, stock modifié et concurrence.');})().catch(err=>{console.error(err);process.exitCode=1;});
