const {environment}=require('./test-caisse.cjs'),vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const {context:c}=environment();vm.runInContext(fs.readFileSync('tournoi.js','utf8'),c);vm.runInContext('rendre=function(){};flashInitial=function(m){lastMessage=m;};fb.local=true;fb.role="admin";',c);
function run(x){return vm.runInContext(x,c)}
run('etat.caisse=100;achatSel="soda|so2";document.getElementById("inp-qte").value="3";document.getElementById("inp-date-achat").value="2026-12-10";document.getElementById("main").listeners.click({target:{closest(){return {dataset:{act:"achat"}}}}})');
assert.equal(c.etat.caisse,100);assert.equal(c.etat.mouvements[0].montant,0);assert.equal(c.etat.produits.find(p=>p.id==='soda').variantes[1].stock,13);run('annulerMouvement(etat.mouvements[0].id)');
run('etat.caisse=100;achatSel="soda|so2";var soda=etat.produits.find(p=>p.id==="soda");enregistrerAchat(soda,5,4);');
assert.equal(c.etat.caisse,100);assert.equal(c.etat.mouvements[0].cb,true);assert.equal(c.etat.produits.find(p=>p.id==='soda').variantes[1].stock,15);
run('annulerMouvement(etat.mouvements[0].id)');assert.equal(c.etat.caisse,100);assert.equal(c.etat.produits.find(p=>p.id==='soda').variantes[1].stock,10);
run('achatSel="soda|so2";enregistrerAchat(soda,5,4,undefined,false)');assert.equal(c.etat.caisse,96);run('annulerMouvement(etat.mouvements[0].id)');assert.equal(c.etat.caisse,100);
run('enregistrerSortie("Test CB",7)');assert.equal(c.etat.caisse,100);assert.equal(c.etat.mouvements[0].cb,true);run('annulerMouvement(etat.mouvements[0].id)');assert.equal(c.etat.caisse,100);
// Annulations depuis l'historique du bilan : seules les dépenses et le stock changent.
run('achatSel="soda|so2";enregistrerAchat(soda,5,4);enregistrerSortie("Frais CB bilan",7)');
assert.equal(c.etat.caisse,100);assert.equal(run('construireRapport().resume.totalAchats'),4);assert.equal(run('construireRapport().resume.totalSorties'),7);
run('var annulation={dataset:{annulerMvt:etat.mouvements.find(m=>m.produitNom==="Frais CB bilan").id}};document.getElementById("main").listeners.click({target:{closest(){return annulation}}})');
assert.equal(c.etat.caisse,100);assert.equal(run('construireRapport().resume.totalSorties'),0);assert.equal(run('construireRapport().resume.totalAchats'),4);
run('annulation.dataset.annulerMvt=etat.mouvements.find(m=>m.type==="achat").id;document.getElementById("main").listeners.click({target:{closest(){return annulation}}})');
assert.equal(c.etat.caisse,100);assert.equal(run('construireRapport().resume.totalAchats'),0);assert.equal(c.etat.produits.find(p=>p.id==='soda').variantes[1].stock,10);
run('document.getElementById("mode-sortie").value="especes";enregistrerSortie("Test espèces",7)');assert.equal(c.etat.caisse,93);run('annulerMouvement(etat.mouvements[0].id)');assert.equal(c.etat.caisse,100);
run('enregistrerMouvementCaisse("inscription","Joueur",12);enregistrerMouvementCaisse("prix","Prix",4)');assert.equal(c.etat.caisse,108);run('annulerMouvement(etat.mouvements[0].id)');assert.equal(c.etat.caisse,112);
console.log('OK achats et dépenses CB/espèces, annulations, stocks variantes et mouvements tournoi.');
