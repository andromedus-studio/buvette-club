/* Pôle Tournoi (inscriptions & prix) et retrait/dépôt de caisse — v2.1.1.
   Même caisse de fond ; suivi séparé dans le bilan et le rapport.
   Tout est regroupé dans le Bilan. Réservé au rôle responsable. */
'use strict';
var TYPES_TOURNOI = ['inscription', 'prix'];
var TYPES_CAISSE = ['depot', 'retrait'];
function attenduEspeces() { return centimes(etat.fond) + centimes(etat.caisse); }
function sensMouvement(type) { return (type === 'depot' || type === 'inscription'); }

function enregistrerMouvementCaisse(type, libelle, montant) {
  if (sensMouvement(type)) etat.caisse = (centimes(etat.caisse) + centimes(montant)) / 100;
  else etat.caisse = (centimes(etat.caisse) - centimes(montant)) / 100;
  etat.mouvements.unshift({ id: nouvelId(), date: new Date().toISOString(), type: type,
    pole: TYPES_TOURNOI.indexOf(type) >= 0 ? 'tournoi' : 'caisse',
    produitId: null, produitNom: libelle, quantite: 1,
    montant: sensMouvement(type) ? montant : -montant });
  if (sauver() === false) return;
  var lbl = { depot: '➕ Dépôt de ', retrait: '➖ Retrait de ', inscription: '🏆 Inscription : ', prix: '🥇 Prix versé : ' }[type];
  flash(lbl + euro(montant) + ' — ' + libelle);
  rendre();
}
function annulerMouvementCaisse(id) {
  var m = etat.mouvements.find(function (x) { return x.id === id; });
  if (!m) return;
  etat.caisse = (centimes(etat.caisse) - centimes(m.montant)) / 100;
  etat.mouvements = etat.mouvements.filter(function (x) { return x.id !== id; });
  if (sauver() === false) return;
  flash('↩️ Mouvement annulé : ' + m.produitNom);
  rendre();
}
function validerSaisie(libelleId, montantId, avecPlafond) {
  var libelle = (document.getElementById(libelleId).value || '').trim();
  if (!libelle) { flash('⚠️ Écris le nom / détail'); return null; }
  var montant;
  try { montant = argent(montantId); }
  catch (err) { flash('⚠️ ' + err.message); return null; }
  if (avecPlafond && centimes(montant) > attenduEspeces()) {
    flash('⚠️ Pas assez d\'espèces en caisse (' + euro(attenduEspeces() / 100) + ')'); return null;
  }
  return { libelle: libelle, montant: montant };
}
function totauxPoles() {
  var t = { insc: 0, inscN: 0, prix: 0, prixN: 0, ret: 0, dep: 0, ent: 0, sor: 0 };
  etat.mouvements.forEach(function (m) {
    if (m.type === 'inscription') { t.insc += m.montant; t.inscN++; }
    else if (m.type === 'prix') { t.prix += Math.abs(m.montant); t.prixN++; }
    else if (m.type === 'retrait') t.ret += Math.abs(m.montant);
    else if (m.type === 'depot') t.dep += m.montant;
    else if (m.type === 'vente') t.ent += m.montant;
    else if (m.type === 'achat' || m.type === 'sortie') t.sor += Math.abs(m.montant);
  });
  t.netTournoi = t.insc - t.prix;
  t.netBar = t.ent - t.sor;
  return t;
}
function panelHtml(id, titre, corps) {
  var el = document.createElement('section'); el.className = 'panel'; el.id = id;
  el.innerHTML = '<h2>' + titre + '</h2>' + corps; return el;
}
// ---------- Annulation des nouveaux types ----------
var annulerPrecedent = annulerMouvement;
annulerMouvement = function (id) {
  var m = etat.mouvements.find(function (x) { return x.id === id; });
  if (m && TYPES_TOURNOI.concat(TYPES_CAISSE).indexOf(m.type) >= 0) { annulerMouvementCaisse(id); return; }
  annulerPrecedent(id);
};
// ---------- Rapport : totaux et sections ----------
var construireRapportPrecedent = construireRapport;
construireRapport = function () {
  var r = construireRapportPrecedent();
  var insc = r.mouvements.filter(function (m) { return m.type === 'inscription'; });
  var prixs = r.mouvements.filter(function (m) { return m.type === 'prix'; });
  var dep = r.mouvements.filter(function (m) { return m.type === 'depot'; });
  var ret = r.mouvements.filter(function (m) { return m.type === 'retrait'; });
  var ti = insc.reduce(function (s, m) { return s + m.montant; }, 0);
  var tp = prixs.reduce(function (s, m) { return s + Math.abs(m.montant); }, 0);
  r.resume.tournoi = { nbInscriptions: insc.length, nbPrix: prixs.length,
    totalInscriptions: ti, totalPrix: tp, net: ti - tp, liste: insc.concat(prixs) };
  r.resume.caisseMvts = { depots: dep.length, retraits: ret.length,
    totalDepots: dep.reduce(function (s, m) { return s + m.montant; }, 0),
    totalRetraits: ret.reduce(function (s, m) { return s + Math.abs(m.montant); }, 0),
    liste: dep.concat(ret) };
  r.resume.solde = (r.resume.solde || 0) + ti - tp;
  return r;
};
var rapportTournoiPrecedent = htmlRapportDetail;
htmlRapportDetail = function (r) {
  var h = rapportTournoiPrecedent(r);
  var sections = '';
  var t = r.resume.tournoi;
  if (t && (t.nbInscriptions > 0 || t.nbPrix > 0)) {
    sections += '<div class="rp-sec insecable"><h3>🏆 Tournoi — inscriptions &amp; prix en argent</h3><table class="rp-t"><thead><tr><th>Détail</th><th>Type</th><th>Montant</th></tr></thead><tbody>';
    t.liste.sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (m) {
      sections += '<tr><td>' + esc(m.produitNom) + '</td><td>' + (m.type === 'inscription' ? '📝 Inscription' : '🥇 Prix') +
        '</td><td class="nw" style="color:' + (m.type === 'inscription' ? '#0b7a44' : '#b3261e') + '"><b>' +
        (m.type === 'inscription' ? '+' : '−') + euro(Math.abs(m.montant)) + '</b></td></tr>';
    });
    sections += '</tbody></table><p class="rp-note">Inscriptions : <b>' + euro(t.totalInscriptions) + '</b> (' + t.nbInscriptions +
      ') · Prix versés : <b>' + euro(t.totalPrix) + '</b> (' + t.nbPrix + ') · <b>Net tournoi : ' + (t.net >= 0 ? '+' : '') + euro(t.net) + '</b></p></div>';
  }
  var c = r.resume.caisseMvts;
  if (c && (c.depots > 0 || c.retraits > 0)) {
    sections += '<div class="rp-sec insecable"><h3>💳 Dépôts / retraits de caisse</h3><table class="rp-t"><thead><tr><th>Détail</th><th>Type</th><th>Montant</th></tr></thead><tbody>';
    c.liste.sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (m) {
      sections += '<tr><td>' + esc(m.produitNom) + '</td><td>' + (m.type === 'depot' ? '➕ Dépôt' : '➖ Retrait') +
        '</td><td class="nw" style="color:' + (m.type === 'depot' ? '#0b7a44' : '#b3261e') + '"><b>' +
        (m.type === 'depot' ? '+' : '−') + euro(Math.abs(m.montant)) + '</b></td></tr>';
    });
    sections += '</tbody></table><p class="rp-note">Total dépôts : <b>' + euro(c.totalDepots) + '</b> · Total retraits : <b>' + euro(c.totalRetraits) +
      '</b> · Impact net caisse : <b>' + (c.totalDepots - c.totalRetraits >= 0 ? '+' : '') + euro(c.totalDepots - c.totalRetraits) + '</b> (hors solde d\'exploitation)</p></div>';
  }
  return sections ? h.replace('<div class="rp-sec insecable"><h3>Bilan financier', sections + '<div class="rp-sec insecable"><h3>Bilan financier') : h;
};
// ---------- Interface : tout regroupé dans le Bilan ----------
var rendreTournoiPrecedent = rendre;
rendre = function () {
  rendreTournoiPrecedent();
  if (!fb.local && (typeof peut !== 'function' || !peut('responsable'))) return;
  var main = document.getElementById('main'); if (!main) return;
  var t = totauxPoles();
  if (onglet === 'bilan' && !document.getElementById('tournoi-actions')) {
    var p1 = panelHtml('tournoi-actions', '🏆 Tournoi — inscriptions, prix &amp; caisse',
      '<label>Nom / détail<input id="t-libelle" placeholder="Nom du joueur ou du prix"></label>' +
      '<label>Montant (€)<input id="t-montant" inputmode="decimal" type="number" min="0" step="0.01" value="0"></label>' +
      '<div class="deux" style="margin-top:8px"><button class="btn btn-noir" id="t-inscription">📝 Inscription</button>' +
      '<button class="btn btn-gris" id="t-prix" style="border:2px solid var(--noir)">🥇 Prix en argent</button></div>' +
      '<p style="font-size:12px;color:var(--muet);margin:12px 0 0;border-top:1px solid var(--bord);padding-top:10px">Pour sortir des billets (achat de lots…) ou remettre de l\'argent dans la caisse :</p>' +
      '<label>Détail<input id="c-libelle"></label>' +
      '<label>Montant (€)<input id="c-montant" inputmode="decimal" type="number" min="0" step="0.01" value="0"></label>' +
      '<div class="deux" style="margin-top:8px"><button class="btn btn-gris" id="c-retrait" style="border:2px solid var(--noir)">➖ Retrait de caisse</button>' +
      '<button class="btn btn-noir" id="c-depot">➕ Dépôt en caisse</button></div>');
    main.prepend(p1);
    document.getElementById('t-inscription').onclick = function () {
      var v = validerSaisie('t-libelle', 't-montant', false); if (!v) return;
      enregistrerMouvementCaisse('inscription', v.libelle, v.montant);
    };
    document.getElementById('t-prix').onclick = function () {
      var v = validerSaisie('t-libelle', 't-montant', true); if (!v) return;
      enregistrerMouvementCaisse('prix', v.libelle, v.montant);
    };
    document.getElementById('c-retrait').onclick = function () {
      var v = validerSaisie('c-libelle', 'c-montant', true); if (!v) return;
      enregistrerMouvementCaisse('retrait', v.libelle, v.montant);
    };
    document.getElementById('c-depot').onclick = function () {
      var v = validerSaisie('c-libelle', 'c-montant', false); if (!v) return;
      enregistrerMouvementCaisse('depot', v.libelle, v.montant);
    };
  }
};
