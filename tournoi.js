/* Tournoi & caisse — v2.1.4.
   Bilan : séparation Bar / Tournoi + cadre unique (inscription, prix, retrait, dépôt).
   Dépense libre : case CB (carte du club) → caisse non déduite.
   Historique du bilan : icônes produits + badge CB, appariement par identifiant.
   Date du jour en heure locale (plus de décalage entre minuit et 1h). */
'use strict';
var TYPES_ENTRANT = ['depot', 'inscription'];
var TYPES_TOUS = ['inscription', 'prix', 'retrait', 'depot'];
function attenduEspeces() { return centimes(etat.fond) + centimes(etat.caisse); }
function sensMouvement(type) { return TYPES_ENTRANT.indexOf(type) >= 0; }
function estTournoi(type) { return type === 'inscription' || type === 'prix'; }

// ---------- Date du jour en heure locale ----------
var aujourdhuiPrecedent = aujourdhui;
aujourdhui = function () {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

// ---------- Dépense libre : case CB (carte du club) ----------
var sortiePrecedente = enregistrerSortie;
enregistrerSortie = function (libelle, montant, date) {
  var mode = document.getElementById('mode-sortie');
  if (mode && mode.value === 'especes') return sortiePrecedente(libelle, montant, date);
  etat.mouvements.unshift({ id: nouvelId(), date: date || new Date().toISOString(), type: 'sortie', cb: true,
    produitId: null, produitNom: libelle, quantite: 1, montant: -montant });
  if (sauver() === false) return;
  flash('💳 Dépense CB enregistrée : ' + libelle + ' (' + euro(montant) + ') — caisse inchangée');
  rendre();
};

// ---------- Mouvements tournoi / caisse ----------
function enregistrerMouvementCaisse(type, libelle, montant) {
  if (sensMouvement(type)) etat.caisse = (centimes(etat.caisse) + centimes(montant)) / 100;
  else etat.caisse = (centimes(etat.caisse) - centimes(montant)) / 100;
  etat.mouvements.unshift({ id: nouvelId(), date: new Date().toISOString(), type: type,
    pole: estTournoi(type) ? 'tournoi' : 'caisse',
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
function validerSaisie(typeId, libelleId, montantId) {
  var type = document.getElementById(typeId).value;
  var libelle = (document.getElementById(libelleId).value || '').trim();
  if (!libelle) { flash('⚠️ Écris le nom / détail'); return null; }
  var montant;
  try { montant = argent(montantId); }
  catch (err) { flash('⚠️ ' + err.message); return null; }
  if (!sensMouvement(type) && centimes(montant) > attenduEspeces()) {
    flash('⚠️ Pas assez d\'espèces en caisse (' + euro(attenduEspeces() / 100) + ')'); return null;
  }
  return { type: type, libelle: libelle, montant: montant };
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
  if (m && TYPES_TOUS.indexOf(m.type) >= 0) { annulerMouvementCaisse(id); return; }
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
  // Conserver chaque rupture, y compris si le produit a ensuite été réapprovisionné.
  r.resume.ruptures = r.mouvements.filter(function(m) {
    return (m.type === 'vente' || m.type === 'gratuit') && m.stockAvant > 0 && m.stockApres === 0;
  }).map(function(m) {
    return {produit:m.produitNom, variante:null, date:m.date, type:m.type};
  });
  r.resume.ruptures.sort(function(a,b){return a.date.localeCompare(b.date);});
  r.resume.solde = (r.resume.solde || 0) + ti - tp;
  return r;
};
var rapportTournoiPrecedent = htmlRapportDetail;
htmlRapportDetail = function (r) {
  var h = rapportTournoiPrecedent(r);
  var sections = '';
  // Les anciens rapports peuvent conserver les mouvements sans résumé des ruptures.
  var ruptures = Array.isArray(r.resume.ruptures) ? r.resume.ruptures : (r.mouvements || []).filter(function(m) {
    return (m.type === 'vente' || m.type === 'gratuit') && m.stockAvant > 0 && m.stockApres === 0;
  }).map(function(m) { return {produit:m.produitNom, date:m.date, type:m.type}; });
  ruptures = ruptures.slice().sort(function(a,b) { return String(a.date).localeCompare(String(b.date)); });
  var sectionRuptures = '<div class="rp-sec"><h3>04 · Ruptures de stock pendant la période</h3>';
  if (!ruptures.length) sectionRuptures += '<p class="rp-note">Aucune rupture enregistrée sur cette période.</p>';
  else {
    sectionRuptures += '<div class="rp-table-scroll"><table class="rp-t"><thead><tr><th>Produit / variante</th><th>Dernier article</th><th>Date et heure</th></tr></thead><tbody>';
    ruptures.forEach(function(x) {
      var date = new Date(x.date);
      sectionRuptures += '<tr><td><b>' + esc(x.produit) + (x.variante ? ' — ' + esc(x.variante) : '') + '</b></td><td>' + (x.type === 'gratuit' ? 'Offert' : 'Vendu') + '</td><td>' + esc(date.toLocaleString('fr-FR', {day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})) + '</td></tr>';
    });
    sectionRuptures += '</tbody></table></div>';
  }
  sectionRuptures += '<p class="rp-note">Ruptures enregistrées lors de ventes ou d’articles offerts, y compris après réapprovisionnement. L’heure est celle du poste de vente. Les ruptures antérieures à cette fonctionnalité et les ajustements manuels peuvent manquer.</p></div>';
  h = h.replace('<div class="rp-sec insecable"><h3>Situation de caisse', sectionRuptures + '<div class="rp-sec insecable"><h3>Situation de caisse');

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
    sections += '<div class="rp-sec insecable"><h3>💳 Divers — dépôts / retraits de caisse</h3><table class="rp-t"><thead><tr><th>Détail</th><th>Type</th><th>Montant</th></tr></thead><tbody>';
    c.liste.sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (m) {
      sections += '<tr><td>' + esc(m.produitNom) + '</td><td>' + (m.type === 'depot' ? '➕ Dépôt' : '➖ Retrait') +
        '</td><td class="nw" style="color:' + (m.type === 'depot' ? '#0b7a44' : '#b3261e') + '"><b>' +
        (m.type === 'depot' ? '+' : '−') + euro(Math.abs(m.montant)) + '</b></td></tr>';
    });
    sections += '</tbody></table><p class="rp-note">Total dépôts : <b>' + euro(c.totalDepots) + '</b> · Total retraits : <b>' + euro(c.totalRetraits) +
      '</b> · Impact net caisse : <b>' + (c.totalDepots - c.totalRetraits >= 0 ? '+' : '') + euro(c.totalDepots - c.totalRetraits) + '</b> (hors solde d\'exploitation)</p></div>';
  }
  return sections ? h.replace('<div class="rp-sec"><h3>Détail des mouvements', sections + '<div class="rp-sec"><h3>Détail des mouvements') : h;
};
// ---------- Historique du bilan : icônes + badge CB (par identifiant) ----------
function iconeMouvement(m) {
  var p = etat.produits.find(function (x) { return x.id === m.produitId; });
  if (!p) return null;
  var v = m.varianteId ? (p.variantes || []).find(function (x) { return x.id === m.varianteId; }) : null;
  return (v && v.iconeFichier) || p.iconeFichier || (p.variantes && p.variantes.length && p.variantes[0].iconeFichier) || null;
}
function enrichirHistorique(main) {
  var blocs = main.querySelectorAll('.bloc'), bloc = null;
  blocs.forEach(function (b) { var h3 = b.querySelector('h3'); if (h3 && /Historique/i.test(h3.textContent)) bloc = b; });
  if (!bloc) return;
  var lis = bloc.querySelectorAll('ul > li');
  lis.forEach(function (li) {
    var btn = li.querySelector('[data-annuler-mvt]');
    if (!btn) return; // séparateur de jour
    var m = etat.mouvements.find(function (x) { return x.id === btn.getAttribute('data-annuler-mvt'); });
    if (!m) return;
    var gauche = li.firstElementChild; if (!gauche) return;
    if (m.cb && !li.querySelector('.badge-cb')) {
      var badge = document.createElement('span'); badge.className = 'badge-cb';
      badge.style.cssText = 'background:#e8f0fe;color:#1a56c4;border-radius:999px;padding:1px 8px;font-size:10px;font-weight:700;margin-left:6px;white-space:nowrap';
      badge.textContent = '💳 CB';
      gauche.querySelector('b') && gauche.querySelector('b').after(badge);
    }
    var f = iconeMouvement(m);
    if (f && !gauche.querySelector('.ico-mvt')) {
      var ico = document.createElement('img'); ico.className = 'ico-mvt';
      ico.src = 'icone/' + f; ico.alt = '';
      ico.style.cssText = 'height:22px;max-width:30px;object-fit:contain;vertical-align:-6px;margin-right:4px';
      gauche.querySelector('b') && gauche.querySelector('b').before(ico);
    }
  });
}
// ---------- Interface Bilan ----------
var rendreTournoiPrecedent = rendre;
rendre = function () {
  rendreTournoiPrecedent();
  if (!fb.local && (typeof peut !== 'function' || !peut('responsable'))) return;
  var main = document.getElementById('main'); if (!main) return;
  enrichirHistorique(main);
  var t = totauxPoles();
  if (onglet === 'bilan' && !document.getElementById('tournoi-bilan')) {
    var p1 = panelHtml('tournoi-bilan', 'Bar / Buvette &amp; Tournoi',
      '<div class="deux">' +
      '<div class="bloc" style="margin:0"><h3 style="padding:10px 14px">🍺 Bar / Buvette</h3><div style="padding:12px 14px">' +
      '<p style="margin:0;font-size:13px;color:var(--muet)">Recettes <b>' + euro(t.ent) + '</b> · Sorties <b>' + euro(t.sor) + '</b></p>' +
      '<p style="margin:6px 0 0;font-size:20px;font-weight:800;color:' + (t.netBar >= 0 ? 'var(--ok)' : 'var(--ko)') + '">Net : ' + (t.netBar >= 0 ? '+' : '') + euro(t.netBar) + '</p></div></div>' +
      '<div class="bloc" style="margin:0;border:2px solid var(--noir)"><h3 style="padding:10px 14px">🏆 Tournoi</h3><div style="padding:12px 14px">' +
      '<p style="margin:0;font-size:13px;color:var(--muet)">Inscriptions <b>' + euro(t.insc) + '</b> (' + t.inscN + ') · Prix <b>' + euro(t.prix) + '</b> (' + t.prixN + ')</p>' +
      '<p style="margin:6px 0 0;font-size:20px;font-weight:800;color:' + (t.netTournoi >= 0 ? 'var(--ok)' : 'var(--ko)') + '">Net : ' + (t.netTournoi >= 0 ? '+' : '') + euro(t.netTournoi) + '</p></div></div></div>' +
      '<p style="font-size:12px;color:var(--muet);margin:8px 0 0">Divers (retraits pour lots, dépôts) : <b>' + euro(t.dep - t.ret) + '</b> — hors recettes et dépenses du bar</p>');
    main.prepend(p1);
  }
  if (onglet === 'bilan' && !document.getElementById('caisse-mvts')) {
    var p2 = panelHtml('caisse-mvts', '🏆 / 💳 Inscription, prix, retrait, dépôt',
      '<label>Type de mouvement<select id="m-type">' +
      '<option value="inscription">📝 Inscription (argent entrant — Tournoi)</option>' +
      '<option value="prix">🥇 Prix en argent (argent sortant — Tournoi)</option>' +
      '<option value="retrait">➖ Retrait de caisse (Divers)</option>' +
      '<option value="depot">➕ Dépôt en caisse (Divers)</option></select></label>' +
      '<label>Nom / détail<input id="m-libelle"></label>' +
      '<label>Montant (€)<input id="m-montant" inputmode="decimal" type="number" min="0" step="0.01" value="0"></label>' +
      '<button class="btn btn-noir" id="m-valider" style="margin-top:8px">Enregistrer</button>');
    main.prepend(p2);
    document.getElementById('m-valider').onclick = function () {
      var v = validerSaisie('m-type', 'm-libelle', 'm-montant'); if (!v) return;
      enregistrerMouvementCaisse(v.type, v.libelle, v.montant);
    };
  }
};
