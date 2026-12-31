const assert = require('node:assert/strict');
const vm = require('node:vm');
const {environment} = require('./test-caisse.cjs');
const c = environment().context;
vm.runInContext(`
  rendre=function(){};
  function clicProduit(data){document.getElementById('main').listeners.click({target:{closest(){return {dataset:data}}}})}
  function changeProduit(data,value){var champ={dataset:data,value:value};document.getElementById('main').listeners.change({target:champ});return champ.value}
  var p=etat.produits.find(x=>x.id==='cafe'); p.stock=8; p.prix=1.5;
`, c);
for (const value of ['', '-1', '1.234']) {
  c.valeurTest = value;
  assert.equal(vm.runInContext('changeProduit({prix:p.id},valeurTest)', c), 1.5);
  assert.equal(c.p.prix, 1.5);
}
for (const value of ['', '-1', '2.5']) {
  c.valeurTest = value;
  assert.equal(vm.runInContext('changeProduit({stock:p.id},valeurTest)', c), 8);
  assert.equal(c.p.stock, 8);
}
vm.runInContext(`
  document.getElementById('ad-nom').value='Test fictif';
  document.getElementById('ad-prix').value='-2';
  document.getElementById('ad-stock').value='3';
  var avant=etat.produits.length; clicProduit({act:'ajouter-produit'});
`, c);
assert.equal(c.etat.produits.length, c.avant);
vm.runInContext(`document.getElementById('ad-prix').value='0';document.getElementById('ad-stock').value='';clicProduit({act:'ajouter-produit'});`, c);
assert.equal(c.etat.produits.length, c.avant);
vm.runInContext(`document.getElementById('ad-stock').value='3';clicProduit({act:'ajouter-produit'});clicProduit({addVar:p.id});`, c);
assert.equal(c.etat.produits.length, c.avant + 1);
assert.equal(c.p.stock, 0);
assert.equal(c.p.variantes[0].stock, 8);
vm.runInContext(`var idVar=p.variantes[0].id;changeProduit({vstock:p.id+'|'+idVar},'5');changeProduit({vprix:p.id+'|'+idVar},'2');clicProduit({vsupp:p.id+'|'+idVar});document.getElementById('confirm-non').listeners.click();`, c);
assert.equal(c.p.variantes.length, 1);
vm.runInContext(`clicProduit({vsupp:p.id+'|'+idVar});document.getElementById('confirm-oui').listeners.click();`, c);
assert.equal(c.p.variantes.length, 0);
assert.equal(c.p.stock, 5);
assert.equal(c.p.prix, 2);
vm.runInContext(`clicProduit({addVar:p.id});clicProduit({addVar:p.id});var autre=p.variantes[1];autre.stock=4;clicProduit({vsupp:p.id+'|'+autre.id});`, c);
assert.match(c.document.getElementById('confirm-msg').textContent, /4/);
vm.runInContext(`autre.stock=3;document.getElementById('confirm-oui').listeners.click();`, c);
assert.equal(c.p.variantes.length, 2);
assert.match(c.lastMessage, /changé/);
console.log('OK Produits : saisies refusées, confirmation et conservation du stock des variantes.');
