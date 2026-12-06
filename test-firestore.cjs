const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const firebase=require('firebase/compat/app');require('firebase/compat/firestore');
const {environment}=require('./test-caisse.cjs');
const S=require('./sync-core.js');
const projectId='demo-buvette',port=8085,clients=[],contexts=[];
const initial={produits:[{id:'cafe',nom:'Café',prix:0.5,stock:100,actif:true,variantes:[]}],mouvements:[],bilans:[],caisse:0,fond:50,session:'jour1',_revision:0};
async function waitFor(fn,label,timeout=45000){const start=Date.now();while(!fn()){if(Date.now()-start>timeout)throw Error('Délai : '+label);await new Promise(r=>setTimeout(r,25));}}
async function client(uid,role='vendeur',storage) {
 const app=firebase.initializeApp({projectId},uid+'-'+Math.random());clients.push(app);
 const db=app.firestore();db.useEmulator('127.0.0.1',port,{mockUserToken:{sub:uid,email:uid+'@example.org',email_verified:true}});
 const {context:c,shared}=environment(storage);
 c.SYNC=S;contexts.push(c);c.setTimeout=setTimeout;c.clearTimeout=clearTimeout;c.firebase=firebase;c.fsClient=db;c.fb.local=false;c.fb.user={uid,email:uid+'@example.org'};c.fb.role=role;c.fb.fs=db;c.navigator.onLine=true;
 // Le test du navigateur simplifié conserve les timers ; le traitement est lancé explicitement.
 vm.runInContext('demarrerSync()',c);
 await waitFor(()=>c.syncPrete,'connexion '+uid);
 return {c,db,shared};
}
(async()=>{
 const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port,rules:fs.readFileSync('firestore.rules','utf8')}});
 try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>{
   const {doc,setDoc}=require('firebase/firestore'),db=ctx.firestore();
   for(const [id,value] of Object.entries(S.encode(initial)))await setDoc(doc(db,'buvette_caisses/test/donnees/'+id),value);
   await setDoc(doc(db,'buvette_config/principale'),{schema:2,caisseId:'test'});
   for(const [uid,role] of [['alice','vendeur'],['bob','vendeur'],['chef','responsable'],['admin','admin']])await setDoc(doc(db,'acces/'+uid+'@example.org'),{role});
 });
 const a=await client('alice'),b=await client('bob');
 for(let i=0;i<10;i++) {
   vm.runInContext('enregistrerVente(etat.produits[0],true)',a.c);
   vm.runInContext('enregistrerVente(etat.produits[0],true)',b.c);
 }
 await waitFor(()=>{if(a.c.stockageErreur||b.c.stockageErreur)throw Error(a.c.messageSync+' / '+b.c.messageSync);var failed=a.c.fileOperations.concat(b.c.fileOperations).find(x=>x.statut==='erreur');if(failed)throw Error(failed.erreur);return !a.c.fileOperations.length&&!b.c.fileOperations.length;},'20 ventes simultanées');
 await waitFor(()=>a.c.etat.mouvements.length===20&&b.c.etat.mouvements.length===20,'réception sur tous les postes');
 assert.equal(a.c.etat.caisse,10);assert.equal(b.c.etat.caisse,10);assert.equal(a.c.etat.produits[0].stock,80);
 console.log('OK Firestore réel émulé : 20 ventes, 2 appareils, 20 mouvements et vues temps réel identiques.');
 // Rejouer le même identifiant deux fois reste sans effet supplémentaire.
 const before=(await a.db.doc('buvette_caisses/test/donnees/meta').get()).data().value.caisseCentimes;
 const receipt=(await a.db.collection('buvette_caisses/test/donnees').where('type','==','operation').get()).docs[0];
 const op={id:decodeURIComponent(receipt.id.slice(2)),uid:'alice',email:'alice@example.org',session:'jour1',changes:[]};
 await Promise.all([a.c.envoyerOperation(op,a.c.docsRef()),a.c.envoyerOperation(op,a.c.docsRef())]);
 assert.equal((await a.db.doc('buvette_caisses/test/donnees/meta').get()).data().value.caisseCentimes,before);
 // Hors connexion puis rechargement : la file reste présente, et est envoyée une fois.
 a.c.navigator.onLine=false;
 vm.runInContext('enregistrerVente(etat.produits[0],true);enregistrerVente(etat.produits[0],true);arreterSync()',a.c);
 const restored=await client('alice','vendeur',a.shared);
 await waitFor(()=>!restored.c.fileOperations.length,'file restaurée');
 await waitFor(()=>restored.c.etat.mouvements.length===22&&b.c.etat.mouvements.length===22,'propagation de la reprise');
 assert.equal(restored.c.etat.caisse,11);
 console.log('OK file persistante : 2 ventes hors connexion, rechargement, reprise automatique sans doublon.');
 // Deux postes demandent la dernière unité : une seule confirmation, pas de stock négatif.
 const admin=await client('admin','admin');
 await admin.db.doc('buvette_caisses/test/donnees/p_cafe').update('value.stock',1);
 await waitFor(()=>restored.c.etat.produits[0].stock===1&&b.c.etat.produits[0].stock===1,'dernier stock');
 vm.runInContext('enregistrerVente(etat.produits[0],true)',restored.c);vm.runInContext('enregistrerVente(etat.produits[0],true)',b.c);
 await waitFor(()=>restored.c.fileOperations.concat(b.c.fileOperations).filter(x=>x.statut==='erreur').length===1,'stock épuisé visible');
 await waitFor(()=>restored.c.etat.mouvements.length===23&&b.c.etat.mouvements.length===23,'dernier article confirmé');
 assert.equal((await admin.db.doc('buvette_caisses/test/donnees/p_cafe').get()).data().value.stock,0);
 console.log('OK concurrence sur la dernière unité : une seule vente confirmée, échec visible et conservé.');
 // Droits serveur : un vendeur ne peut changer ni un prix ni les accès.
 await assertFails(b.db.doc('buvette_caisses/test/donnees/p_cafe').update('value.prix',99));
 await assertFails(b.db.doc('acces/bob@example.org').set({role:'admin'}));
 await assertFails(b.db.doc('buvette_config/principale').update({caisseId:'autre'}));
 const noAuth=env.unauthenticatedContext().firestore();const {getDoc,doc}=require('firebase/firestore');await assertFails(getDoc(doc(noAuth,'buvette_caisses/test/donnees/meta')));
 await assertSucceeds(admin.db.doc('buvette_caisses/test/donnees/p_cafe').update('value.prix',1));
 console.log('OK règles : lectures privées, prix et accès protégés, administration autorisée.');
 }finally{for(const c of contexts)vm.runInContext('arreterSync()',c);for(const app of clients)await app.delete();await env.cleanup();}
})().catch(err=>{console.error(err);process.exitCode=1;});
