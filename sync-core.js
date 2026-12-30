/* Modèle partagé sans dépendance Firebase : documents, écarts et opérations rejouables. */
(function(root) {
  'use strict';
  var clone = x => JSON.parse(JSON.stringify(x));
  var money = x => Math.round(x * 100);
  function canonical(x) {
    if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canonical(x[k])).join(',') + '}';
    return JSON.stringify(x);
  }
  var equal = (a,b) => canonical(a) === canonical(b);
  var key = (prefix,id) => prefix + encodeURIComponent(id).replace(/~/g,'%7E');
  function encode(state) {
    var docs = {};
    docs.meta = {type:'meta',value:{caisseCentimes:money(state.caisse),fondCentimes:money(state.fond || 0),session:state.session || 'initiale'},revision:state._revision || 0};
    state.produits.forEach(function(p,i) {
      var value = clone(p); delete value.variantes;
      docs[key('p_',p.id)] = {type:'produit',value:value,ordre:i};
      (p.variantes || []).forEach(function(v,j) {
        docs[key('v_',p.id)+'~'+key('',v.id)] = {type:'variante',produitId:p.id,value:clone(v),ordre:j};
      });
    });
    (state.mouvements || []).forEach(m => { docs[key('m_',m.id)] = {type:'mouvement',session:docs.meta.value.session,value:clone(m)}; });
    (state.bilans || []).forEach(r => { docs[key('r_',r.id)] = {type:'rapport',value:clone(r)}; });
    return docs;
  }
  function decode(docs) {
    if (!docs.meta) throw Error('Caisse non initialisée.');
    var state = clone(docs.meta.value); state.caisse=state.caisseCentimes/100;state.fond=state.fondCentimes/100;delete state.caisseCentimes;delete state.fondCentimes;state._revision=docs.meta.revision;
    var records=Object.values(docs);
    state.produits=records.filter(d=>d.type==='produit').sort((a,b)=>a.ordre-b.ordre || a.value.id.localeCompare(b.value.id)).map(function(d) {
      var p=clone(d.value);
      p.variantes=records.filter(v=>v.type==='variante' && v.produitId===p.id).sort((a,b)=>a.ordre-b.ordre || a.value.id.localeCompare(b.value.id)).map(v=>clone(v.value));
      return p;
    });
    state.mouvements=records.filter(d=>d.type==='mouvement' && d.session===state.session).map(d=>clone(d.value)).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
    state.bilans=records.filter(d=>d.type==='rapport').map(d=>clone(d.value)).sort((a,b)=>a.dateCloture.localeCompare(b.dateCloture)||a.id.localeCompare(b.id));
    return state;
  }
  function planOrdre(docs) {
    var produits=[], variantes=new Map();
    Object.keys(docs).forEach(function(id) {
      var d=docs[id];
      if(d.type!=='produit' && d.type!=='variante')return;
      if(!d.value || typeof d.value.id!=='string' || !Number.isSafeInteger(d.ordre) || (d.type==='variante' && typeof d.produitId!=='string'))throw Error('Ordre du catalogue invalide : aucune modification effectuée.');
      var liste=d.type==='produit'?produits:(variantes.get(d.produitId)||[]);
      if(d.type==='variante')variantes.set(d.produitId,liste);
      liste.push({id:id,doc:d});
    });
    var ids=new Set(produits.map(x=>x.doc.value.id));
    if(ids.size!==produits.length || [...variantes.keys()].some(id=>!ids.has(id)))throw Error('Catalogue incohérent : aucune modification effectuée.');
    var changements=[];
    function classer(liste) {
      liste.sort((a,b)=>a.doc.ordre-b.doc.ordre || a.doc.value.id.localeCompare(b.doc.value.id));
      liste.forEach((item,i)=>{if(item.doc.ordre!==i)changements.push({id:item.id,ordre:i});});
    }
    classer(produits);variantes.forEach(classer);
    return changements;
  }
  function fields(before,after,path,out,delta) {
    if(equal(before,after))return;
    if(before && after && typeof before==='object' && typeof after==='object' && !Array.isArray(before) && !Array.isArray(after)) {
      new Set([...Object.keys(before),...Object.keys(after)]).forEach(k=>fields(before[k],after[k],path.concat(k),out,delta));return;
    }
    var p={path:path,beforeExists:before!==undefined,afterExists:after!==undefined};
    if(before!==undefined)p.before=clone(before); if(after!==undefined)p.after=clone(after);
    if(delta && typeof before==='number' && typeof after==='number' && (path.join('.')==='value.caisseCentimes'||path[path.length-1]==='stock')) {
      p.delta=after-before;
    }
    out.push(p);
  }
  function operation(before,after,identity) {
    var a=encode(before),b=encode(after);
    var sessionChanged=a.meta.value.session!==b.meta.value.session;
    var movementChanged=!equal(a && before.mouvements,after.mouvements);
    var op={id:identity.id,uid:identity.uid,email:identity.email,date:identity.date,session:a.meta.value.session,baseRevision:a.meta.revision,exclusive:sessionChanged,changes:[]};
    new Set([...Object.keys(a),...Object.keys(b)]).forEach(function(id){
      if(sessionChanged && a[id] && a[id].type==='mouvement' && !b[id])return; // conservés dans l'historique serveur
      if(!a[id])op.changes.push({id:id,create:b[id]});
      else if(!b[id])op.changes.push({id:id,remove:a[id]});
      else {
        var old=clone(a[id]),next=clone(b[id]);
        if(id==='meta') {delete old.revision;delete next.revision;}
        else if('ordre' in old)next.ordre=old.ordre;
        var patches=[];fields(old,next,[],patches,movementChanged&&!sessionChanged);
        if(patches.length)op.changes.push({id:id,patches:patches});
      }
    });
    if(!op.changes.length)return null;
    if(!op.changes.some(c=>c.id==='meta'))op.changes.push({id:'meta',patches:[]});
    if(op.changes.length>440)throw business('Opération trop volumineuse : contacter un administrateur.','taille');
    return op;
  }
  function business(message,code) {var err=Error(message);err.business=true;err.code=code;return err;}
  function lookup(doc,path) {return path.reduce((v,k)=>v==null?undefined:v[k],doc);}
  function assign(doc,path,value,present) {
    var ref=doc;path.slice(0,-1).forEach(k=>{if(!ref[k])ref[k]={};ref=ref[k];});
    if(present)ref[path[path.length-1]]=clone(value);else delete ref[path[path.length-1]];
  }
  function apply(doc,change,project) {
    if(change.create) {
      if(doc)throw business('Cet élément existe déjà.','conflit');return clone(change.create);
    }
    if(change.remove) {
      if(!doc)throw business('Le mouvement à annuler est absent ou non confirmé.','conflit');
      var actuel=clone(doc), attendu=clone(change.remove);
      // L'ordre serveur peut différer des positions recalculées dans la liste locale.
      if(['produit','variante'].includes(actuel.type) && actuel.type===attendu.type) {delete actuel.ordre;delete attendu.ordre;}
      if(!equal(actuel,attendu))throw business('Cet élément a changé : vérifier avant de le supprimer.','conflit');return null;
    }
    if(!doc)throw business('Produit ou donnée supprimée depuis la saisie.','conflit');
    var result=clone(doc);
    change.patches.forEach(function(p) {
      var old=lookup(result,p.path),value=p.after;
      if(p.delta!==undefined) {
        if(typeof old!=='number'||!Number.isFinite(old))throw business('Montant ou stock invalide.','donnees');
        value=old+p.delta;
        if(p.path[p.path.length-1]==='stock' && value<0 && !project)throw business('Stock insuffisant : vente à vérifier, non confirmée.','stock');
      } else if(!equal(old,p.before))throw business('Une donnée a été modifiée : vérifier cette opération.','conflit');
      assign(result,p.path,value,p.afterExists);
    });
    return result;
  }
  function applyOperation(docs,op,project) {
    if(docs[key('o_',op.id)])return clone(docs);
    if(!docs.meta || docs.meta.value.session!==op.session)throw business('La journée a été clôturée : cette opération doit être régularisée.','session');
    if(op.exclusive && docs.meta.revision!==op.baseRevision)throw business('Une vente a modifié la caisse. Recompter et refaire la clôture.','cloture');
    var next=clone(docs);
    op.changes.forEach(function(c){var d=apply(next[c.id],c,project);if(d)next[c.id]=d;else delete next[c.id];});
    // Le stock avant et après est calculé dans la transaction sur l'état réellement lu.
    op.changes.forEach(function(c) {
      var m = next[c.id] && c.create && c.create.type === 'mouvement' && next[c.id].value;
      if (!m || (m.type !== 'vente' && m.type !== 'gratuit')) return;
      var stockId = m.varianteId ? key('v_',m.produitId)+'~'+key('',m.varianteId) : key('p_',m.produitId);
      var stockChange = op.changes.find(function(x){return x.id===stockId && x.patches && x.patches.some(function(p){return p.path.join('.')==='value.stock';});});
      if (!stockChange || !docs[stockId] || !next[stockId]) { delete m.stockAvant; delete m.stockApres; return; }
      m.stockAvant = docs[stockId].value.stock; m.stockApres = next[stockId].value.stock;
    });
    next.meta.revision=docs.meta.revision+1;
    next[key('o_',op.id)]={type:'operation',uid:op.uid,date:op.date,session:op.session};
    return next;
  }
  var api={clone,encode,decode,planOrdre,operation,apply,applyOperation,lookup,key,equal,business};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.BuvetteSync=api;
})(typeof globalThis!=='undefined'?globalThis:this);
