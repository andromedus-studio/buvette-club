const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function environment(shared=new Map(), options={}) {
 const elements=new Map();const el=()=>({style:{},listeners:{},classList:{add(){},remove(){},toggle(){}},addEventListener(type,fn){this.listeners[type]=fn},setAttribute(){},appendChild(){},prepend(){},remove(){},click(){},focus(){},querySelectorAll(){return []},value:'',innerHTML:'',textContent:'',src:''});
 const document={getElementById(id){if(!elements.has(id))elements.set(id,el());return elements.get(id)},querySelector(s){return s==='.marque .logo'?null:el()},querySelectorAll(){return []},createElement:el,body:el()};
 const localStorage={get length(){return shared.size},key(i){return [...shared.keys()][i]},getItem(k){return shared.get(k)||null},setItem(k,v){if(this.fail)throw Error('quota');shared.set(k,v)},removeItem(k){shared.delete(k)}};
 const context=vm.createContext({document,console,localStorage,setTimeout(){},clearTimeout(){},navigator:{onLine:false},window:{scrollTo(){},addEventListener(){}},URL,Blob,Set,Date,JSON,Math,Number,Error});
 const html=fs.readFileSync('index.html','utf8');const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];vm.runInContext(scripts[0][1],context);
 for(const f of ['caisse.js','sync-core.js','sync-caisse.js'])vm.runInContext(fs.readFileSync(f,'utf8'),context);
 vm.runInContext((options.render ? '' : 'rendreInitial=function(){};')+'flashInitial=function(m){lastMessage=m;};fb.local=true;fb.role="admin";',context);
 return {context,shared,localStorage};
}
if(require.main===module) {
const direct=environment().context;
vm.runInContext('rendre=function(){};var p=etat.produits.find(x=>x.id==="cafe");var stockInitial=p.stock;selection=p;modalVariante=null;encaisser=function(){throw Error("Un dialogue de monnaie a été ouvert")};document.getElementById("m-payant").listeners.click();',direct);
assert.equal(direct.etat.mouvements[0].type,'vente');assert.equal(direct.etat.caisse,direct.p.prix);assert.equal(direct.p.stock,direct.stockInitial-1);
vm.runInContext('selection=p;document.getElementById("m-gratuit").listeners.click()',direct);
assert.equal(direct.etat.mouvements[0].type,'gratuit');assert.equal(direct.etat.caisse,direct.p.prix);assert.equal(direct.p.stock,direct.stockInitial-2);
vm.runInContext('commande=[{produitId:"cafe",varianteId:null,qte:2}];document.getElementById("main").listeners.click({target:{closest(){return {dataset:{act:"cmd-paye"}}}}});',direct);
assert.equal(direct.commande.length,0);assert.equal(direct.etat.mouvements[0].quantite,2);assert.equal(direct.etat.mouvements[0].type,'vente');assert.equal(direct.etat.caisse,direct.p.prix*3);assert.equal(direct.p.stock,direct.stockInitial-4);
const {context:c,shared,localStorage}=environment();
vm.runInContext('achatSel="soda|so2";var soda=etat.produits.find(p=>p.id==="soda");enregistrerAchat(soda,5,4,undefined,false);',c);
assert.equal(vm.runInContext('soda.variantes[1].stock',c),15);assert.equal(c.etat.caisse,-4);assert.equal(c.etat.mouvements[0].varianteId,'so2');
vm.runInContext('commande=[{produitId:"soda",varianteId:"so2",qte:99}];enregistrerCommande(true);',c);assert.equal(c.etat.caisse,-4);
assert.throws(()=>vm.runInContext('verifierImport({})',c));
vm.runInContext('document.getElementById("remis").value="10.123"',c);assert.throws(()=>vm.runInContext('argent("remis")',c));
vm.runInContext('var sauvegardeTest=null;telecharger=function(nom,contenu,type){sauvegardeTest={nom,contenu,type}};etat.fond=50;etat.caisse=0.5;var etatAvantCloture=JSON.stringify(etat);cloturerCaisse();document.getElementById("compte").value="50";document.getElementById("observation").value="";document.getElementById("caisse-valider").onclick();',c);
assert.match(c.document.getElementById('erreur-caisse').textContent,/Explique/);
assert.equal(c.sauvegardeTest,null);
vm.runInContext('document.getElementById("observation").value="Écart constaté";document.getElementById("caisse-valider").onclick();',c);
const r=c.etat.bilans.at(-1);assert.equal(r.controleCaisse.ecart,-0.5);assert.equal(r.resume.caisseFin,50.5);assert.equal(c.etat.fond,0);
assert.match(c.sauvegardeTest.nom,/^buvette-avant-cloture-.*\.json$/);assert.deepEqual(JSON.parse(c.sauvegardeTest.contenu),JSON.parse(c.etatAvantCloture));assert.doesNotThrow(()=>vm.runInContext('verifierImport(JSON.parse(sauvegardeTest.contenu))',c));
vm.runInContext('var avantRestauration=JSON.parse(sauvegardeTest.contenu);var ancienId=avantRestauration.mouvements[0].id;fb.local=false;var restauration=preparerRestauration(avantRestauration);fb.local=true;',c);
assert.notEqual(c.restauration.mouvements[0].id,c.ancienId);assert.notEqual(c.restauration.session,JSON.parse(c.sauvegardeTest.contenu).session);
const sync=require('./sync-core.js'),before=JSON.parse(c.sauvegardeTest.contenu),closed=JSON.parse(JSON.stringify(c.etat));before._revision=0;
let docs=sync.encode(before);docs=sync.applyOperation(docs,sync.operation(before,closed,{id:'cloture-test',uid:'test',date:'2026-01-01'}));
const closedState=sync.decode(docs),restored=JSON.parse(JSON.stringify(c.restauration));
docs=sync.applyOperation(docs,sync.operation(closedState,restored,{id:'restauration-test',uid:'test',date:'2026-01-01'}));
assert.equal(sync.decode(docs).mouvements[0].id,restored.mouvements[0].id);assert.ok(docs[sync.key('m_',c.ancienId)]);
// Deux ventes hors connexion sont conservées avant tout retour à l'interface.
vm.runInContext('fb.local=false;fb.user={uid:"alice",email:"alice@example.org"};uidSync="alice";caissePartagee="essai";syncPrete=true;donneesConfirmees=SYNC.encode(etat);baseSynchro=copie(etat);var cafe=etat.produits.find(p=>p.id==="cafe");selection=cafe;document.getElementById("m-payant").listeners.click();selection=etat.produits.find(p=>p.id==="cafe");document.getElementById("m-payant").listeners.click();',c);
assert.equal(c.fileOperations.length,2);assert.equal(c.etat.caisse,1);assert.ok(c.fileOperations[1].op.sequence>c.fileOperations[0].op.sequence);
assert.ok(c.fileOperations.every(i=>i.statut==='attente'));assert.match(c.document.getElementById('statut-sync').textContent,/2 en attente/);
const confirmed=JSON.stringify(c.donneesConfirmees);
// Un rechargement retrouve la file de la même personne ; un autre compte ne la prend pas.
const reload=environment(shared).context;reload.seed=confirmed;
vm.runInContext('fb.local=false;fb.user={uid:"alice",email:"alice@example.org"};uidSync="alice";caissePartagee="essai";syncPrete=true;donneesConfirmees=JSON.parse(seed);rechargerFile();projeterFile();',reload);
assert.equal(reload.fileOperations.length,2);assert.equal(reload.etat.caisse,1);
vm.runInContext('uidSync="bob";rechargerFile()',reload);assert.equal(reload.fileOperations.length,0);
// Saturation du stockage : pas de faux accusé de réception ni de vente perdue silencieusement.
localStorage.fail=true;vm.runInContext('enregistrerVente(etat.produits.find(p=>p.id==="cafe"),true)',c);assert.equal(c.etat.caisse,1);assert.equal(c.fileOperations.length,2);
assert.match(c.lastMessage,/Non enregistré/);
console.log('OK caisse et file : monnaie, variantes, clôture, écart, file hors ligne, FIFO, rechargement, isolation des comptes et stockage saturé.');
}
module.exports={environment};
