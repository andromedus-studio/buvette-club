/* Gestion de caisse et écritures atomiques. Aucun accès au serveur avant connexion. */
'use strict';
var copie = function(x) { return JSON.parse(JSON.stringify(x)); };
var centimes = function(x) { return Math.round(Number(x) * 100); };
function canon(x) { if(Array.isArray(x))return '['+x.map(canon).join(',')+']';if(x && typeof x==='object')return '{'+Object.keys(x).sort().map(function(k){return JSON.stringify(k)+':'+canon(x[k]);}).join(',')+'}';return JSON.stringify(x); }
var baseSynchro = copie(etat), syncPrete = false;
var rendreInitial = rendre, flashInitial = flash;
var paiement = null;
function normaliserCaisse(d) {
  d.fond = Number.isFinite(d.fond) ? d.fond : 0;
  d.session = d.session || 'initiale';
  d.mouvements = d.mouvements || []; d.bilans = d.bilans || [];
  d.produits.forEach(function(p){p.variantes = p.variantes || [];});
  return d;
}
normaliserCaisse(etat); baseSynchro = copie(etat);
function argent(id) {
  var el = document.getElementById(id), v = el.value.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(v) || !Number.isSafeInteger(centimes(v))) throw Error('Indique un montant positif avec deux décimales au maximum.');
  return centimes(v) / 100;
}
function dialogCaisse(titre, contenu, action) {
  var ancien = document.getElementById('dialog-caisse'); if (ancien) ancien.remove();
  var el = document.createElement('div'); el.id = 'dialog-caisse'; el.className = 'overlay haut'; el.style.display = 'flex';
  el.innerHTML = '<div class="sheet"><h2>'+esc(titre)+'</h2>'+contenu+'<p id="erreur-caisse" role="alert"></p><div class="deux"><button class="btn btn-noir" id="caisse-valider">Valider</button><button class="btn btn-gris" id="caisse-annuler">Annuler</button></div></div>';
  document.body.appendChild(el);
  document.getElementById('caisse-annuler').onclick = function(){el.remove();};
  document.getElementById('caisse-valider').onclick = function(){try{action(el);}catch(err){document.getElementById('erreur-caisse').textContent=err.message;}};
}
function encaisser(total, action) {
  dialogCaisse('Encaisser '+euro(total), '<label>Montant remis (€)<input id="remis" inputmode="decimal" type="number" min="0" step="0.01" value="'+(centimes(total)/100).toFixed(2)+'"></label><p id="monnaie" aria-live="polite"></p>', function(el){
    var remis=argent('remis'); if(centimes(remis)<centimes(total)) throw Error('Le montant remis est insuffisant.');
    paiement={total:total,remis:remis, rendu:(centimes(remis)-centimes(total))/100}; el.remove(); action(); paiement=null;
  });
  document.getElementById('remis').oninput=function(){try{document.getElementById('monnaie').textContent='Monnaie à rendre : '+euro((centimes(argent('remis'))-centimes(total))/100);}catch(e){document.getElementById('monnaie').textContent='';}};
  document.getElementById('remis').oninput();
}
function cloturerCaisse() {
  if (typeof peutCloturer === 'function' && !peutCloturer()) return;
  var revisionOuverture=etat._revision;
  var attendu=centimes(etat.fond)+centimes(etat.caisse);
  dialogCaisse('Clôturer la caisse', '<p>Montant attendu : <b>'+euro(attendu/100)+'</b></p><label>Espèces réellement comptées (€)<input id="compte" type="number" min="0" step="0.01" inputmode="decimal"></label><label>Observation<textarea id="observation" style="width:100%"></textarea></label><p>Le rapport conservera le fond, le comptage et l’écart. Une sauvegarde de la journée avant clôture sera téléchargée. Une nouvelle caisse commencera à zéro.</p>',function(el){
    if (!fb.local && (etat._revision !== revisionOuverture || !peutCloturer())) throw Error('La caisse a changé. Annuler puis recompter avant de clôturer.');
    var compte=argent('compte'), note=document.getElementById('observation').value.trim();
    if(centimes(compte)!==attendu && !note) throw Error('Explique l’écart de caisse dans l’observation.');
    var sauvegarde=JSON.stringify(etat,null,2);
    var rapport=construireRapport();
    rapport.controleCaisse={fond:etat.fond,attendu:attendu/100,compte:compte,ecart:(centimes(compte)-attendu)/100,observation:note};
    etat.bilans.push(rapport); etat.mouvements=[]; etat.caisse=0; etat.fond=0; etat.session=nouvelId();
    el.remove(); if (sauver() === false) return;
    try { var horodatage=new Date().toISOString().replace(/[:.]/g,'-'); telecharger('buvette-avant-cloture-'+horodatage+'.json',sauvegarde,'application/json'); }
    catch(err) { rendre(); flash('Clôture enregistrée, mais téléchargement de la sauvegarde impossible : '+err.message); return; }
    rendre(); flash('Journée clôturée : sauvegarde demandée au navigateur');
  });
}
function telecharger(nom,contenu,type) {var a=document.createElement('a'),u=URL.createObjectURL(new Blob([contenu],{type:type}));a.href=u;a.download=nom;a.click();setTimeout(function(){URL.revokeObjectURL(u);},1000);}
function verifierImport(d) {
  if(!d || !Array.isArray(d.produits) || !d.produits.length || !Array.isArray(d.mouvements) || !Array.isArray(d.bilans) || !Number.isFinite(d.caisse)) throw Error('Sauvegarde invalide.');
  var ids=new Set(); d.produits.forEach(function(p){if(typeof p.id!=='string'||ids.has(p.id)||typeof p.nom!=='string'||!Number.isFinite(p.prix)||p.prix<0||!Number.isInteger(p.stock)||p.stock<0||!Array.isArray(p.variantes))throw Error('Produit invalide.');ids.add(p.id);p.variantes.forEach(function(v){if(typeof v.id!=='string'||typeof v.nom!=='string'||!Number.isFinite(v.prix)||v.prix<0||!Number.isInteger(v.stock)||v.stock<0)throw Error('Variante invalide.');});});
  d.mouvements.forEach(function(m){if(typeof m.id!=='string'||typeof m.produitNom!=='string'||!Number.isFinite(m.montant)||!Number.isInteger(m.quantite)||m.quantite<1||!['vente','gratuit','achat','sortie','inscription','prix','depot','retrait'].includes(m.type)||!Number.isFinite(Date.parse(m.date)))throw Error('Mouvement invalide.');});
  d.bilans.forEach(function(b){if(typeof b.id!=='string'||!b.resume||!Array.isArray(b.mouvements)||!Array.isArray(b.resume.parProduit)||!Number.isFinite(Date.parse(b.dateCloture)))throw Error('Rapport invalide.');});
  return normaliserCaisse(d);
}
function preparerRestauration(d) {
  d.session=nouvelId();
  // Les anciens mouvements restent archivés côté serveur après une clôture.
  if(!fb.local)d.mouvements.forEach(function(m){m.id=nouvelId();});
  return d;
}
rendre=function(){normaliserCaisse(etat);rendreInitial();
  if(onglet==='bilan'){
    var section=document.createElement('section');section.className='panel';
    section.innerHTML='<h2>Contrôle de caisse</h2><p>Fond initial : <b>'+euro(etat.fond)+'</b> · Espèces attendues : <b>'+euro((centimes(etat.fond)+centimes(etat.caisse))/100)+'</b></p><p>Les ventes sont enregistrées en espèces. Les achats et dépenses payés par carte ne diminuent pas les espèces.</p><button class="btn btn-gris" id="fond-caisse">Définir le fond initial</button>';
    document.getElementById('main').prepend(section);
    document.getElementById('fond-caisse').onclick=function(){dialogCaisse('Fond de caisse initial','<label>Fond initial (€)<input id="fond" type="number" step="0.01" min="0" value="'+etat.fond+'"></label>',function(el){etat.fond=argent('fond');el.remove();sauver();rendre();});};
  }
  if(onglet==='admin'){
    var panel=document.createElement('section');panel.className='panel'; panel.innerHTML='<h2>Sauvegarde</h2><button class="btn btn-noir" id="export-json">Exporter JSON</button> <button class="btn btn-gris" id="export-csv">Exporter CSV</button><label>Restaurer une sauvegarde JSON<input type="file" id="import-json" accept=".json,application/json"></label>';
    document.getElementById('main').prepend(panel);
    document.getElementById('export-json').onclick=function(){telecharger('buvette-'+aujourdhui()+'.json',JSON.stringify(etat,null,2),'application/json');};
    document.getElementById('export-csv').onclick=function(){var rows=[['Date','Type','Produit','Quantité','Montant EUR','Vendeur']];etat.mouvements.forEach(function(m){rows.push([m.date,m.type,m.produitNom,m.quantite,m.montant,m.vendeur||'']);});var csv=rows.map(function(r){return r.map(function(v){v=String(v);if(/^[=+@\-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';}).join(';');}).join('\r\n');telecharger('buvette-'+aujourdhui()+'.csv','\uFEFF'+csv,'text/csv;charset=utf-8');};
    document.getElementById('import-json').onchange=async function(e){try{var f=e.target.files[0];if(!f)return;if(f.size>10000000)throw Error('Fichier trop volumineux.');var d=verifierImport(JSON.parse(await f.text()));demanderConfirmation('Remplacer les données par cette sauvegarde ? Exporte d’abord les données actuelles.',function(){etat=preparerRestauration(d);if(sauver()!==false)rendre();});}catch(err){flash(err.message);}};
  }
};
var rapportInitial=htmlRapportDetail;
htmlRapportDetail=function(r){var h=rapportInitial(r),c=r.controleCaisse;if(c){h=h.replace('<div class="rp-sec insecable"><h3>Situation de caisse', '<div class="rp-sec insecable"><h3>Contrôle de caisse</h3><p>Fond : '+euro(c.fond)+' · Attendu : '+euro(c.attendu)+' · Compté : '+euro(c.compte)+' · Écart : '+euro(c.ecart)+'</p><p>'+esc(c.observation)+'</p></div><div class="rp-sec insecable"><h3>Situation de caisse');}return h;};
// Refus de vente si le panier dépasse le stock disponible.
var venteInitiale=enregistrerVente,commandeInitiale=enregistrerCommande;
enregistrerVente=function(p,payant,v){
  var varianteId=v && v.id;
  p=etat.produits.find(function(x){return x.id===p.id;});
  if(!p){flash('Produit supprimé : vente non enregistrée');return;}
  v=varianteId?(p.variantes||[]).find(function(x){return x.id===varianteId;}):null;
  if((varianteId&&!v)||(suitStock(p)&&(v||p).stock<1)){flash('Stock insuffisant ou variante supprimée : vente non enregistrée');return;}
  if(payant && paiement && centimes(paiement.total)!==centimes((v||p).prix)){flash('Le prix a changé. Recommencer l’encaissement.');return;}
  venteInitiale(p,payant,v);
};
enregistrerCommande=function(payant){if(payant && paiement && centimes(paiement.total)!==centimes(commande.reduce((t,l)=>t+prixLigne(l)*l.qte,0))){flash('Le prix a changé. Recommencer l’encaissement.');return;}for(var l of commande){var p=etat.produits.find(function(x){return x.id===l.produitId;}),v=p&&l.varianteId?p.variantes.find(function(x){return x.id===l.varianteId;}):null;if(!p||(l.varianteId&&!v)||(suitStock(p)&&(v||p).stock<l.qte)){flash('Stock insuffisant ou produit modifié : vérifie la commande');return;}}commandeInitiale(payant);};
var construireRapportInitial=construireRapport;
construireRapport=function(){var r=construireRapportInitial();r.resume.caisseFin=(centimes(etat.fond)+centimes(etat.caisse))/100;return r;};
