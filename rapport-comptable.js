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
  return {recettes:recettes,achats:coutAchats,resultat:recettes-coutAchats,autresDepenses:autresDepenses};
}
var rapportComptableConstruction=construireRapport;
construireRapport=function(){var r=rapportComptableConstruction();r.resume.buvette=analyserBuvette(r);return r;};
var rapportComptableAffichage=htmlRapportDetail;
htmlRapportDetail=function(r){
  var h=rapportComptableAffichage(r),a=r.resume.buvette||analyserBuvette(r);
  var sec='<div class="rp-sec"><h3>Buvette : ventes et achats de la journée</h3><table class="rp-t"><tbody>'+
    '<tr><td>Recettes des ventes de produits</td><td>'+euro(a.recettes)+'</td></tr>'+
    '<tr><td>Achats de produits enregistrés</td><td>−'+euro(a.achats)+'</td></tr>'+
    '<tr class="rp-total"><td><b>Ventes moins achats</b></td><td><b>'+euro(a.resultat)+'</b></td></tr>'+
    '<tr><td>Autres dépenses enregistrées (hors calcul ci-dessus)</td><td>−'+euro(a.autresDepenses)+'</td></tr></tbody></table>'+
    '<p class="rp-note">Ce calcul compare les ventes et les achats enregistrés pendant la période. Il inclut tous les produits achetés, même ceux non vendus, et ne tient pas compte du coût du stock présent avant la période.</p></div>';
  var items=(r.mouvements||[]).filter(m=>m.type==='vente'||m.type==='gratuit').slice().sort((x,y)=>x.date.localeCompare(y.date)||String(x.id).localeCompare(String(y.id)));
  sec+='<div class="rp-sec"><h3>Liste des ventes et offres, article par article</h3>';
  if(!items.length)sec+='<p>Aucune vente ni offre.</p>';
  else {sec+='<table class="rp-t"><thead><tr><th>Date et heure</th><th>Article</th><th>Type</th><th>Montant</th></tr></thead><tbody>';
    items.forEach(function(m){var q=Math.max(1,m.quantite||1),total=centimes(m.montant),base=Math.trunc(total/q),remainder=total-base*q;
      for(var i=0;i<q;i++){var part=base+(i<remainder?1:0);sec+='<tr><td>'+esc(new Date(m.date).toLocaleString('fr-FR'))+'</td><td>'+esc(m.produitNom)+'</td><td>'+(m.type==='gratuit'?'Offert':'Vendu')+'</td><td>'+euro(part/100)+'</td></tr>';}
    });sec+='</tbody></table>';}
  sec+='</div>';
  h=h.replace('<div class="rp-sec insecable"><h3>Bilan financier',sec+'<div class="rp-sec insecable"><h3>Bilan financier global');
  h=h.replace('<p class="l">Solde</p>','<p class="l">Solde global</p>');
  h=h.replace('<tr class="rp-total"><td>Solde</td>','<tr class="rp-total"><td>Solde global (buvette et tournoi)</td>');
  return h;
};
