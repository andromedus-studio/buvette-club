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
 // Clôture avec fond initial et ventes, confirmée sur deux postes.
 const chef=await client('chef','responsable');
 await waitFor(()=>chef.c.etat.mouvements.length===22,'chef à jour');
 vm.runInContext(`cloturerCaisse();document.getElementById('compte').value='61';document.getElementById('observation').value='';document.getElementById('caisse-valider').onclick();`,chef.c);
 await waitFor(()=>{let failed=chef.c.fileOperations.find(x=>x.statut==='erreur');if(failed)throw Error('Clôture refusée : '+failed.erreur);return !chef.c.fileOperations.length && chef.c.etat.bilans.length===1;},'clôture confirmée');
 await waitFor(()=>b.c.etat.session===chef.c.etat.session && b.c.etat.mouvements.length===0,'clôture reçue');
 const meta=(await chef.db.doc('buvette_caisses/test/donnees/meta').get()).data();
 assert.equal(meta.value.caisseCentimes,0);assert.equal(meta.value.fondCentimes,0);
 assert.equal(b.c.etat.caisse,0);assert.equal(b.c.etat.fond,0);
 assert.equal(chef.c.etat.bilans[0].resume.caisseFin,61);
 console.log('OK clôture : fond et caisse remis à zéro ; montant archivé.');
 await env.withSecurityRulesDisabled(async ctx=>{const {doc,setDoc}=require('firebase/firestore');await setDoc(doc(ctx.firestore(),'buvette_caisses/test/donnees/meta'),{type:'meta',value:{caisseCentimes:1100,fondCentimes:5000,session:'jour1'},revision:23});});
 await waitFor(()=>b.c.etat.mouvements.length===22&&restored.c.etat.mouvements.length===22,'réinitialisation du scénario fictif');
 // Deux postes demandent la dernière unité : une seule confirmation, pas de stock négatif.
 const admin=await client('admin','admin');
 const ordreRef=admin.db.doc('buvette_caisses/test/donnees/p_cafe');
 await ordreRef.update('ordre',7);
 await assertFails(b.db.doc('buvette_caisses/test/donnees/p_cafe').update('ordre',0));
 vm.runInContext('flashInitial=function(m){lastMessage=m;}',admin.c);
 await admin.c.renumeroterCatalogue();
 assert.equal((await ordreRef.get({source:'server'})).data().ordre,0);
 assert.match(admin.c.lastMessage,/corrigé/);
 console.log('OK ordre Firestore : correction administrateur et refus vendeur.');
 await admin.db.doc('buvette_caisses/test/donnees/p_cafe').update('value.stock',1);
 await waitFor(()=>restored.c.etat.produits[0].stock===1&&b.c.etat.produits[0].stock===1,'dernier stock');
 vm.runInContext('enregistrerVente(etat.produits[0],true)',restored.c);vm.runInContext('enregistrerVente(etat.produits[0],true)',b.c);
 await waitFor(()=>restored.c.fileOperations.concat(b.c.fileOperations).filter(x=>x.statut==='erreur').length===1,'stock épuisé visible');
 await waitFor(()=>restored.c.etat.mouvements.length===23&&b.c.etat.mouvements.length===23,'dernier article confirmé');
 assert.equal((await admin.db.doc('buvette_caisses/test/donnees/p_cafe').get()).data().value.stock,0);
 const derniere=restored.c.etat.mouvements.find(m=>m.stockAvant===1&&m.stockApres===0);assert.ok(derniere,'La dernière vente conserve le stock confirmé avant et après rupture');
 console.log('OK concurrence sur la dernière unité : une seule vente confirmée, échec visible et conservé.');
 // Droits serveur : un vendeur ne peut changer ni un prix ni les accès.
 await assertFails(b.db.doc('buvette_caisses/test/donnees/p_cafe').update('value.prix',99));
 await assertFails(b.db.doc('acces/bob@example.org').set({role:'admin'}));
 await assertFails(b.db.doc('buvette_config/principale').update({caisseId:'autre'}));
 const noAuth=env.unauthenticatedContext().firestore();const {getDoc,doc}=require('firebase/firestore');await assertFails(getDoc(doc(noAuth,'buvette_caisses/test/donnees/meta')));
 await assertSucceeds(admin.db.doc('buvette_caisses/test/donnees/p_cafe').update('value.prix',1));
 console.log('OK règles : lectures privées, prix et accès protégés, administration autorisée.');
 // Le module tournoi est chargé comme dans l'application publiée.
 vm.runInContext(fs.readFileSync('tournoi.js','utf8'),admin.c);
 vm.runInContext('rendre=function(){};flashInitial=function(m){lastMessage=m;}',admin.c);
 await waitFor(()=>admin.c.etat.mouvements.length===23,'état avant achat');
 const cashBefore=admin.c.etat.caisse;
 vm.runInContext('achatSel="cafe";enregistrerAchat(etat.produits[0],3,6)',admin.c);
 await waitFor(()=>!admin.c.fileOperations.length&&admin.c.etat.mouvements.some(m=>m.type==='achat'),'achat CB confirmé');
 assert.equal(admin.c.etat.caisse,cashBefore);assert.equal(admin.c.etat.mouvements.find(m=>m.type==='achat').cb,true);
 vm.runInContext('annulerMouvement(etat.mouvements.find(m=>m.type==="achat").id)',admin.c);
 await waitFor(()=>!admin.c.fileOperations.length&&!admin.c.etat.mouvements.some(m=>m.type==='achat'),'annulation achat CB');
 assert.equal(admin.c.etat.caisse,cashBefore);
 vm.runInContext('enregistrerSortie("Frais CB",4)',admin.c);
 await waitFor(()=>!admin.c.fileOperations.length&&admin.c.etat.mouvements.some(m=>m.produitNom==='Frais CB'),'dépense CB confirmée');
 assert.equal(admin.c.etat.caisse,cashBefore);
 vm.runInContext('annulerMouvement(etat.mouvements.find(m=>m.produitNom==="Frais CB").id)',admin.c);
 await waitFor(()=>!admin.c.fileOperations.length&&!admin.c.etat.mouvements.some(m=>m.produitNom==='Frais CB'),'annulation dépense CB');
 assert.equal(admin.c.etat.caisse,cashBefore);
 console.log('OK Firestore : achats et dépenses CB sans impact caisse, annulations cohérentes.');
 // Vérification des règles à l'aide d'une écriture isolée sur la caisse de test.
 const metaRef=b.db.doc('buvette_caisses/test/donnees/meta');const metaAvant=(await metaRef.get()).data();
 await metaRef.update('value.caisseCentimes',metaAvant.value.caisseCentimes+100000,'revision',metaAvant.revision+1);
 console.log('CONSTAT SÉCURITÉ : un vendeur peut augmenter directement la caisse sans mouvement.');

 }finally{for(const c of contexts)vm.runInContext('arreterSync()',c);for(const app of clients)await app.delete();await env.cleanup();}
})().catch(err=>{console.error(err);process.exitCode=1;});
