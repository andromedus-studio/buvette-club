const assert=require('node:assert/strict');
const S=require('./sync-core.js');
const initial={produits:[{id:'cafe',nom:'Café',prix:0.5,stock:100,actif:true,variantes:[]},{id:'soda',nom:'Soda',prix:1,stock:0,actif:true,variantes:[{id:'fanta',nom:'Fanta',prix:1,stock:4}]}],mouvements:[],bilans:[],caisse:0,fond:50,session:'jour1',_revision:0};
function sale(base,id,produitId='cafe',varianteId=null){const next=S.clone(base),p=next.produits.find(p=>p.id===produitId),v=varianteId?p.variantes.find(v=>v.id===varianteId):p;v.stock--;next.caisse+=v.prix;next.mouvements.unshift({id,date:'2026-12-06T10:00:00Z',type:'vente',produitId,varianteId,produitNom:p.nom,quantite:1,montant:v.prix,vendeur:'vendeur@example.org',operationId:id});return S.operation(base,next,{id,uid:'vendeur',email:'vendeur@example.org',date:'2026-12-06T10:00:00Z'});}
// Cent appareils partent de la même vue : toutes leurs ventes s'ajoutent.
let docs=S.encode(initial);for(let i=0;i<100;i++)docs=S.applyOperation(docs,sale(initial,'vente'+i));
let result=S.decode(docs);assert.equal(result.caisse,50);assert.equal(result.produits[0].stock,0);assert.equal(result.mouvements.length,100);
const already=S.clone(docs);docs=S.applyOperation(docs,sale(initial,'vente10'));assert.deepEqual(docs,already);
assert.throws(()=>S.applyOperation(docs,sale(initial,'epuise')),/Stock insuffisant/);
let variante=S.applyOperation(S.encode(initial),sale(initial,'fanta','soda','fanta'));assert.equal(S.decode(variante).produits[1].variantes[0].stock,3);assert.equal(S.decode(variante).produits[0].stock,100);
let op=sale(initial,'cible');assert.deepEqual(op.changes.map(c=>c.id).sort(),['m_cible','meta','p_cafe']);
let edited=S.clone(initial);edited.produits[1].nom='Sodas';let rename=S.operation(initial,edited,{id:'rename',uid:'admin',date:'x'});docs=S.applyOperation(S.encode(initial),rename);docs=S.applyOperation(docs,sale(initial,'vente'));assert.equal(S.decode(docs).produits[1].nom,'Sodas');
let close=S.clone(initial);close.session='jour2';close.fond=0;close.caisse=0;let closure=S.operation(initial,close,{id:'close',uid:'admin',date:'x'});
assert.throws(()=>S.applyOperation(S.applyOperation(S.encode(initial),sale(initial,'autre')),closure),/Recompter/);
docs=S.applyOperation(S.encode(initial),closure);assert.throws(()=>S.applyOperation(docs,sale(initial,'retard')),/clôturée/);
// Une annulation d'une vente jamais confirmée ne doit pas créer un retrait de caisse.
let sold=S.decode(S.applyOperation(S.encode(initial),sale(initial,'absente'))),cancel=S.clone(sold);cancel.caisse=0;cancel.mouvements=[];cancel.produits[0].stock=100;
let refund=S.operation(sold,cancel,{id:'annulation',uid:'admin',date:'x'});assert.throws(()=>S.applyOperation(S.encode(initial),refund),/absent/);
// Les identifiants de variantes ne peuvent pas entrer en collision.
let weird=S.clone(initial);weird.produits=[{id:'a~b',nom:'A',stock:1,prix:1,variantes:[{id:'c',nom:'C',prix:1,stock:1}]},{id:'a',nom:'B',stock:1,prix:1,variantes:[{id:'b~c',nom:'D',prix:1,stock:1}]}];assert.equal(Object.values(S.encode(weird)).filter(d=>d.type==='variante').length,2);
console.log('OK synchronisation : 100 appareils concurrents, cumul caisse/stocks, variantes, écritures ciblées, idempotence, stock épuisé, clôture concurrente, session fermée, annulation et identifiants.');
module.exports={initial,sale};
