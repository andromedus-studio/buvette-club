const {environment}=require('./test-caisse.cjs'),vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const c=environment().context;vm.runInContext(fs.readFileSync('tournoi.js','utf8'),c);vm.runInContext(fs.readFileSync('rapport-comptable.js','utf8'),c);vm.runInContext('rendre=function(){};flashInitial=function(){};fb.local=true;fb.role="admin";',c);
function go(s){return vm.runInContext(s,c)}
go('etat.produits=[{id:"cafe",nom:"Café",prix:2,stock:5,actif:true,variantes:[]}];etat.mouvements=[];etat.bilans=[];etat.caisse=0;achatSel="cafe";enregistrerAchat(etat.produits[0],5,8);commande=[{produitId:"cafe",varianteId:null,qte:3}];enregistrerCommande(true);enregistrerVente(etat.produits[0],false);enregistrerSortie("Gobelets",3);enregistrerMouvementCaisse("inscription","Joueur",10);enregistrerMouvementCaisse("prix","Prix",4);');
const r=go('construireRapport()');assert.equal(r.resume.buvette.recettes,6);assert.equal(r.resume.buvette.achats,8);assert.equal(r.resume.buvette.resultat,-5);assert.equal(r.resume.buvette.autresDepenses,3);assert.equal(r.resume.tournoi.totalInscriptions,10);assert.equal(r.resume.tournoi.totalPrix,4);
const html=go('htmlRapportDetail(construireRapport())');assert.match(html,/Ventes moins dépenses totales/);assert.match(html,/Dépenses enregistrées/);let slice=html.split('Liste des ventes et offres, article par article')[1].split('</tbody>')[0];assert.equal((slice.match(/<tr>/g)||[]).length,5);assert.equal((slice.match(/>Vendu</g)||[]).length,3);assert.equal((slice.match(/>Offert</g)||[]).length,1);assert.match(html,/Tournoi/);
const anciennes=go('var tmp=construireRapport();delete tmp.resume.buvette;htmlRapportDetail(tmp)');assert.match(anciennes,/Ventes moins dépenses totales/);
const live=environment(new Map(),{render:true}).context;vm.runInContext(fs.readFileSync('tournoi.js','utf8'),live);vm.runInContext(fs.readFileSync('rapport-comptable.js','utf8'),live);
vm.runInContext('fb.local=true;fb.role="admin";onglet="rapport-courant";etat.mouvements=[];etat.bilans=[];etat.caisse=0;etat.fond=0;rendre()',live);
let liveHtml=live.document.getElementById('main').innerHTML;
assert.match(liveHtml,/Rapport en cours/);assert.match(liveHtml,/Situation à/);assert.match(liveHtml,/En caisse actuellement/);assert.doesNotMatch(liveHtml,/Clôturé à|retour-rapports/);assert.equal(live.etat.bilans.length,0);
vm.runInContext('enregistrerVente(etat.produits.find(p=>p.id==="cafe"),true)',live);
liveHtml=live.document.getElementById('main').innerHTML;
assert.match(liveHtml,/Café/);assert.match(liveHtml,/0,50/);assert.equal(live.etat.bilans.length,0);assert.equal(live.etat.mouvements.length,1);
vm.runInContext('onglet="inventaire";achatSel="cafe";rendre()',live);liveHtml=live.document.getElementById('main').innerHTML;assert.doesNotMatch(liveHtml,/Somme payée|id="inp-montant"|id="mode-achat"/);assert.match(liveHtml,/Dépense libre/);
vm.runInContext('fb.local=false;fb.role="vendeur";onglet="rapport-courant";rendre()',live);assert.equal(live.onglet,'vente');
console.log('OK rapport : ventes moins dépenses totales hors tournoi, articles détaillés un par un, anciens rapports.');
