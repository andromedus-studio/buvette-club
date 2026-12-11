/* Rapport de la buvette, distinct du tournoi. */
'use strict';
function analyserBuvette(r) {
  var mouvements=r.mouvements||[];
  var ventes=mouvements.filter(m=>m.type==='vente');
  var achats=mouvements.filter(m=>m.type==='achat');
  var depenses=mouvements.filter(m=>m.type==='sortie');
  var recettes=ventes.reduce((n,m)=>n+m.montant,0);
  var coutAchats=achats.reduce((n,m)=>n+Math.abs(m.montant),0);
  var autresDepenses=depenses.reduce((n,m)=>n+Math.abs(m.montant),0);
  return {recettes:recettes,achats:coutAchats,resultat:recettes-coutAchats-autresDepenses,autresDepenses:autresDepenses};
}
var rapportComptableConstruction=construireRapport;
construireRapport=function(){var r=rapportComptableConstruction();r.resume.buvette=analyserBuvette(r);return r;};
