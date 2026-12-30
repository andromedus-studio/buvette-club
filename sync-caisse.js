/* File persistante par utilisateur, transactions Firestore ciblées et écoute temps réel. */
'use strict';
var SYNC = BuvetteSync;
var donneesConfirmees=null, caissePartagee=null, fileOperations=[], stopEcoute=null, stopConfig=null;
var generationSync=0, traitementPromesse=null, minuteurReprise=null, tentativeReprise=0;
var sequenceFile=0;
var messageSync='', attenteActivation=false, uidSync=null, stockageErreur=false;
var renduCaisse=rendre, statutInitial=majStatutSync;
var idOperation=()=>globalThis.crypto && crypto.randomUUID?crypto.randomUUID():nouvelId()+'-'+nouvelId();
function prefixeFile() {return 'buvette-file-v2|'+firebaseConfig.projectId+'|'+uidSync+'|'+caissePartagee+'|';}
function lireFile() {
  var prefix=prefixeFile(), result=[];
  for(var i=0;i<localStorage.length;i++) {
    var k=localStorage.key(i);
    if(k && k.startsWith(prefix)) {
      var item=JSON.parse(localStorage.getItem(k));
      if(!item || !item.op || k!==prefix+item.op.id || item.op.uid!==uidSync)throw Error('File locale endommagée : conserver les données du navigateur et contacter un responsable.');
      result.push(item);
    }
  }
  return result.sort((a,b)=>(a.op.sequence||Date.parse(a.op.date)*1000)-(b.op.sequence||Date.parse(b.op.date)*1000)||a.op.id.localeCompare(b.op.id));
}
function persisterItem(item) {
  var k=prefixeFile()+item.op.id, raw=JSON.stringify(item);
  localStorage.setItem(k,raw);
  if(localStorage.getItem(k)!==raw)throw Error('La file d’attente n’a pas pu être sauvegardée sur cet appareil.');
}
function cacheCaisse() {return 'buvette-confirmee-v2|'+firebaseConfig.projectId+'|'+uidSync+'|'+caissePartagee;}
function rechargerFile() {
  try {fileOperations=lireFile();stockageErreur=false;return true;}
  catch(err) {stockageErreur=true;messageSync=err.message;majStatutSync();return false;}
}
function projeterFile() {
  if(!donneesConfirmees)return;
  var docs=copie(donneesConfirmees);
  fileOperations.forEach(function(item) {
    if(docs[SYNC.key('o_',item.op.id)] || item.statut==='erreur')return;
    try {docs=SYNC.applyOperation(docs,item.op,true);}
    catch(err) { /* Un conflit métier reste affiché dans la file et sera confirmé par le serveur. */ }
  });
  etat=normaliserCaisse(SYNC.decode(docs));baseSynchro=copie(etat);
  sauverLocal();
}
function enregistrerCache() {
  try {localStorage.setItem(cacheCaisse(),JSON.stringify(donneesConfirmees));}
  catch(err) {messageSync='Cache non sauvegardé : exporter les données avant de quitter.';}
}
function docsRef() {return fb.fs.collection('buvette_caisses').doc(caissePartagee).collection('donnees');}
async function renumeroterCatalogue() {
  if(fb.local || !fb.user || fb.role!=='admin' || !syncPrete || !caissePartagee || !navigator.onLine || !rechargerFile() || fileOperations.length) {
    flashInitial('Connexion administrateur et file locale vide nécessaires.');return;
  }
  var epoch=generationSync, collection=docsRef();
  try {
    var snap=await collection.get({source:'server'}), docs={};
    snap.forEach(d=>{docs[d.id]=d.data();});
    if(!docs.meta || !Number.isSafeInteger(docs.meta.revision))throw Error('Révision de caisse invalide.');
    var changements=SYNC.planOrdre(docs);
    if(!changements.length){flashInitial('L’ordre du catalogue est déjà régulier.');return;}
    if(changements.length>440)throw Error('Catalogue trop volumineux pour une correction atomique.');
    var ids=Object.keys(docs).filter(id=>docs[id].type==='produit'||docs[id].type==='variante');
    await fb.fs.runTransaction(async function(tx) {
      if(epoch!==generationSync || !fb.user || fb.user.uid!==uidSync || fb.role!=='admin' || !rechargerFile() || fileOperations.length)throw Error('Session ou file locale modifiée ; recommencer.');
      var refs=['meta'].concat(ids).map(id=>collection.doc(id));
      var actuels=await Promise.all(refs.map(ref=>tx.get(ref)));
      if(actuels.some((s,i)=>!s.exists || !SYNC.equal(s.data(),docs[refs[i].id])))throw Error('La caisse ou le catalogue a changé ; recommencer.');
      changements.forEach(c=>tx.update(collection.doc(c.id),'ordre',c.ordre));
      tx.update(collection.doc('meta'),'revision',docs.meta.revision+1);
    });
    flashInitial('Ordre du catalogue corrigé.');
  } catch(err) {flashInitial('Ordre non corrigé : '+(err.message||'erreur de connexion ou de droits.'));}
}
function connecterCaisse(id,epoch) {
  if(epoch!==generationSync)return;
  if(caissePartagee===id && stopEcoute)return;
  if(stopEcoute)stopEcoute();
  caissePartagee=id;attenteActivation=false;
  localStorage.setItem('buvette-caisse-v2|'+firebaseConfig.projectId+'|'+uidSync,id);
  if(!rechargerFile())return;
  try {var cache=JSON.parse(localStorage.getItem(cacheCaisse())||'null');if(cache && cache.meta){donneesConfirmees=cache;syncPrete=true;projeterFile();rendre();}}catch(ignore){}
  stopEcoute=docsRef().onSnapshot({includeMetadataChanges:true},function(snap) {
    if(epoch!==generationSync)return;
    if(snap.metadata.hasPendingWrites)return; // seule une confirmation serveur peut acquitter la file
    var docs={};snap.forEach(d=>{docs[d.id]=d.data();});
    if(!docs.meta)return;
    donneesConfirmees=docs;syncPrete=true;messageSync='';
    if(!rechargerFile())return;
    fileOperations.forEach(function(item) {
      if(docs[SYNC.key('o_',item.op.id)])localStorage.removeItem(prefixeFile()+item.op.id);
    });
    rechargerFile();enregistrerCache();projeterFile();rendre();pomperFile();
  },function(err){
    if(epoch!==generationSync)return;
    messageSync='Synchronisation indisponible : '+err.code;
    if(err.code==='permission-denied')syncPrete=false;
    majStatutSync();rendre();
  });
  pomperFile();
}
demarrerSync=function() {
  arreterSync();
  if(!fb.user || !fb.role || fb.local)return;
  fb.syncOn=true;uidSync=fb.user.uid;var epoch=generationSync;
  var cached=localStorage.getItem('buvette-caisse-v2|'+firebaseConfig.projectId+'|'+uidSync);
  if(cached)connecterCaisse(cached,epoch);
  stopConfig=fb.fs.collection('buvette_config').doc('principale').onSnapshot(function(snap) {
    if(epoch!==generationSync)return;
    if(snap.exists)connecterCaisse(snap.data().caisseId,epoch);
    else {attenteActivation=true;syncPrete=false;messageSync='La caisse partagée doit être activée par un administrateur.';rendre();}
  },function(err){if(epoch!==generationSync)return;messageSync='Accès à la caisse : '+err.code;majStatutSync();rendre();});
};
arreterSync=function() {
  generationSync++;if(stopEcoute)stopEcoute();if(stopConfig)stopConfig();
  stopEcoute=null;stopConfig=null;if(minuteurReprise)clearTimeout(minuteurReprise);
  minuteurReprise=null;fb.syncOn=false;syncPrete=false;donneesConfirmees=null;caissePartagee=null;
  fileOperations=[];uidSync=null;traitementPromesse=null;attenteActivation=false;messageSync='';
};
async function envoyerOperation(op,collection,repriseDroits) {
  try {return await fb.fs.runTransaction(async function(tx) {
    var receipt=collection.doc(SYNC.key('o_',op.id));
    var rec=await tx.get(receipt);
    if(rec.exists)return {deja:true};
    var ids=Array.from(new Set(['meta'].concat(op.changes.map(c=>c.id))));
    var snaps=await Promise.all(ids.map(id=>tx.get(collection.doc(id))));
    var current={};snaps.forEach((snap,i)=>{if(snap.exists)current[ids[i]]=snap.data();});
    var next=SYNC.applyOperation(current,op,false);
    op.changes.forEach(function(change) {
      var ref=collection.doc(change.id),value=next[change.id];
      if(!value)tx.delete(ref);
      else if(change.create)tx.set(ref,value);
      else {
        var args=[];
        change.patches.forEach(function(p) {
          args.push(new firebase.firestore.FieldPath(...p.path));
          args.push(p.delta!==undefined?firebase.firestore.FieldValue.increment(p.delta):p.afterExists?SYNC.lookup(value,p.path):firebase.firestore.FieldValue.delete());
        });
        if(change.id==='meta')args.push('revision',firebase.firestore.FieldValue.increment(1));
        if(args.length)tx.update(ref,...args);
      }
    });
    tx.set(receipt,next[SYNC.key('o_',op.id)]);
    return {deja:false};
  });}catch(err){
    // Une règle peut refuser un stock devenu insuffisant avant le contrôle des préconditions.
    // Relire une fois dans une nouvelle transaction pour distinguer ce cas d'un accès retiré.
    if(err.code==='permission-denied' && !repriseDroits)return envoyerOperation(op,collection,true);
    throw err;
  }
}
function reprendrePlusTard(epoch) {
  if(minuteurReprise || epoch!==generationSync)return;
  var delay=Math.min(30000,1000*Math.pow(2,Math.min(tentativeReprise++,5)));
  minuteurReprise=setTimeout(function(){minuteurReprise=null;if(epoch===generationSync)pomperFile();},delay);
}
function pomperFile() {
  if(traitementPromesse || !syncPrete || stockageErreur || fb.local || !fb.user || fb.user.uid!==uidSync || !navigator.onLine || !caissePartagee)return traitementPromesse;
  var epoch=generationSync,collection=docsRef();
  traitementPromesse=(async function() {
    while(epoch===generationSync && navigator.onLine && rechargerFile()) {
      var item=fileOperations.find(x=>x.statut==='attente');
      if(!item)break;
      try {
        await envoyerOperation(item.op,collection);
        if(epoch!==generationSync)return;
        // L'écoute peut avoir déjà acquitté l'opération pendant la réponse réseau.
        if(localStorage.getItem(prefixeFile()+item.op.id)) {
          item.statut='confirmee';persisterItem(item);
        }
        tentativeReprise=0;messageSync='';flashInitial('Opération confirmée');
      } catch(err) {
        if(epoch!==generationSync)return;
        if(err.business || ['permission-denied','unauthenticated','invalid-argument'].includes(err.code)) {
          item.statut='erreur';item.erreur=err.message;persisterItem(item);
          messageSync='Une opération nécessite une vérification.';
          flashInitial('Opération non confirmée : '+err.message);
        } else {
          messageSync='Connexion interrompue : les opérations restent dans la file.';
          reprendrePlusTard(epoch);break;
        }
      }
      rechargerFile();projeterFile();rendre();
    }
  })().catch(function(err){stockageErreur=true;messageSync='File locale : '+err.message;majStatutSync();})
    .finally(function(){if(epoch===generationSync){traitementPromesse=null;majStatutSync();}});
  return traitementPromesse;
}
sauver=function() {
  normaliserCaisse(etat);etat.caisse=centimes(etat.caisse)/100;
  if(fb.local){sauverLocal();baseSynchro=copie(etat);flashInitial('Enregistré sur cet appareil uniquement');return true;}
  if(!fb.user || fb.user.uid!==uidSync || !syncPrete || !donneesConfirmees || stockageErreur) {
    etat=copie(baseSynchro);rendre();flashInitial('Caisse non prête : opération non enregistrée.');return false;
  }
  var oldIds=new Set(baseSynchro.mouvements.map(m=>m.id)), opId=idOperation();
  etat.mouvements.forEach(function(m){m.montant=centimes(m.montant)/100;if(!oldIds.has(m.id)){m.vendeur=fb.user.email;m.operationId=opId;if(paiement && m.type==='vente')m.paiement=copie(paiement);}});
  try {
    var op=SYNC.operation(baseSynchro,etat,{id:opId,uid:uidSync,email:fb.user.email,date:new Date().toISOString()});
    if(!op)return true;
    sequenceFile=Math.max(sequenceFile+1,Date.now()*1000,...fileOperations.map(x=>(x.op.sequence||0)+1));op.sequence=sequenceFile;
    persisterItem({op:op,statut:'attente'});
    rechargerFile();projeterFile();majStatutSync();pomperFile();return true;
  } catch(err) {
    etat=copie(baseSynchro);rendre();flashInitial('Non enregistré : '+err.message);return false;
  }
};
flash=function(msg) {
  var pending=fileOperations.some(x=>x.statut==='attente');
  flashInitial(msg+(pending && !fb.local?' · en attente de confirmation':''));
};
majStatutSync=function() {
  statutInitial();var el=document.getElementById('statut-sync');if(!el)return;
  var pending=fileOperations.filter(x=>x.statut!=='erreur').length, errors=fileOperations.filter(x=>x.statut==='erreur').length;
  var label=fb.local?'Mode local — cet appareil uniquement':!fb.user?'Connexion requise':!syncPrete?'Connexion à la caisse…':!navigator.onLine?'Hors connexion':pending?'Envoi en cours':'Caisse à jour';
  el.textContent=label+(pending?' · '+pending+' en attente':'')+(errors?' · '+errors+' à vérifier':'')+(messageSync?' · '+messageSync:'');
};
function peutCloturer() {
  if(fb.local)return true;
  if(!navigator.onLine || !syncPrete || fileOperations.length) {flashInitial('Attendre la confirmation des opérations et la connexion avant de clôturer.');return false;}
  return true;
}
rendre=function() {
  // Conserver les saisies en cours lors d'une actualisation distante.
  var modes={}; ['mode-achat','mode-sortie'].forEach(function(id){var el=document.getElementById(id);if(el)modes[id]=el.value;});
  var drafts=[],active=document.activeElement,focusId=active && active.id,activeField=null;
  if(active && !focusId && active.dataset){['prix','stock','vnom','vprix','vstock'].some(function(k){if(active.dataset[k]){activeField={key:k,id:active.dataset[k],value:active.value};return true;}return false;});}
  document.querySelectorAll('#main input[id], #main textarea[id]').forEach(function(input){if(input.type!=='file')drafts.push([input.id,input.value]);});
  renduCaisse();
  Object.keys(modes).forEach(function(id){var el=document.getElementById(id);if(el)el.value=modes[id];});
  drafts.forEach(function(d){var input=document.getElementById(d[0]);if(input)input.value=d[1];});
  if(activeField){document.querySelectorAll('#main input').forEach(function(input){if(input.dataset[activeField.key]===activeField.id){input.value=activeField.value;input.focus({preventScroll:true});}});}
  if(focusId){var focus=document.getElementById(focusId);if(focus)focus.focus({preventScroll:true});}
  if(attenteActivation || fileOperations.length || stockageErreur) {
    var panel=document.createElement('section');panel.className='panel';panel.setAttribute('aria-live','polite');
    var h='<h2>Suivi des enregistrements</h2>';
    if(attenteActivation)h+='<p>Un administrateur doit reprendre les données pour activer la caisse partagée.</p>'+(peut('admin')?'<button class="btn btn-noir" id="activer-caisse">Activer la caisse partagée</button>':'');
    if(stockageErreur)h+='<p>'+esc(messageSync)+'</p>';
    fileOperations.forEach(function(item){var count=item.op.changes.filter(c=>c.create && c.create.type==='mouvement').length;
      h+='<p>'+esc(new Date(item.op.date).toLocaleTimeString('fr-FR'))+' · '+(count?count+' mouvement(s)':'Modification de caisse')+' · '+(item.statut==='erreur'?'À vérifier : '+esc(item.erreur):item.statut==='confirmee'?'Confirmée, actualisation en cours':'En attente de confirmation')+'</p>';
      if(item.statut==='erreur')h+='<button class="btn btn-gris" data-reessayer="'+esc(item.op.id)+'">Réessayer</button> <button class="btn btn-gris" data-retirer-file="'+esc(item.op.id)+'">Retirer de la file</button>';
    });
    if(fileOperations.length)h+='<button class="btn btn-gris" id="export-file">Exporter la file d’attente</button>';
    panel.innerHTML=h;document.getElementById('main').prepend(panel);
    var init=document.getElementById('activer-caisse');if(init)init.onclick=()=>demanderConfirmation('Arrêter les anciennes versions sur tous les postes avant de continuer. Copier les données actuelles vers la nouvelle caisse partagée ?',()=>activerCaissePartagee());
    panel.querySelectorAll('[data-reessayer]').forEach(b=>b.onclick=function(){var item=fileOperations.find(x=>x.op.id===b.dataset.reessayer);if(!item)return;item.statut='attente';delete item.erreur;persisterItem(item);rechargerFile();projeterFile();rendre();pomperFile();});
    panel.querySelectorAll('[data-retirer-file]').forEach(b=>b.onclick=function(){demanderConfirmation('Cette opération a été refusée. La retirer de la file ? Si de l’argent a été encaissé, régulariser la caisse.',function(){localStorage.removeItem(prefixeFile()+b.dataset.retirerFile);rechargerFile();projeterFile();rendre();});});
    var exp=document.getElementById('export-file');if(exp)exp.onclick=()=>telecharger('buvette-attente-'+aujourdhui()+'.json',JSON.stringify(fileOperations,null,2),'application/json');
  }
  majStatutSync();
};
async function activerCaissePartagee() {
  if(!peut('admin') || !navigator.onLine)return;
  var epoch=generationSync;messageSync='Reprise des données en cours…';majStatutSync();
  try {
    var config=fb.fs.collection('buvette_config').doc('principale');
    var existing=await config.get({source:'server'});
    if(existing.exists){connecterCaisse(existing.data().caisseId,epoch);return;}
    var snap=await fb.db.ref('buvette/etat').get(),legacy=snap.val();
    var initial=normaliserCaisse(legacy?validerEtat(legacy):copie(etat));initial._revision=0;
    var docs=SYNC.encode(initial),id=idOperation(),parent=fb.fs.collection('buvette_caisses').doc(id),collection=parent.collection('donnees');
    telecharger('buvette-avant-reprise-'+aujourdhui()+'.json',JSON.stringify(initial,null,2),'application/json');
    await parent.set({schema:2,creePar:uidSync,date:new Date().toISOString()});
    var entries=Object.entries(docs);
    for(var i=0;i<entries.length;i+=200){var batch=fb.fs.batch();entries.slice(i,i+200).forEach(([key,value])=>batch.set(collection.doc(key),value));await batch.commit();}
    await fb.fs.runTransaction(async function(tx){var current=await tx.get(config);if(!current.exists)tx.set(config,{caisseId:id,schema:2});});
    flashInitial('Caisse partagée activée');
  }catch(err){messageSync='Activation impossible : '+err.message;flashInitial(messageSync);majStatutSync();}
}
window.addEventListener('online',function(){tentativeReprise=0;if(minuteurReprise)clearTimeout(minuteurReprise);minuteurReprise=null;majStatutSync();pomperFile();});
window.addEventListener('offline',()=>majStatutSync());
window.addEventListener('storage',function(e){if(uidSync && caissePartagee && e.key && e.key.startsWith(prefixeFile())){rechargerFile();projeterFile();rendre();pomperFile();}});
