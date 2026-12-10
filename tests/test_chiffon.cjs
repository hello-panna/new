'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const pricing = require('../assets/pricing-20261029.js');
const catalog = {...pricing.catalog};
['香草','巧克力','抹茶','芝麻','紅烏龍'].forEach((flavor, index) => {
  catalog[27+index] = pricing.productDefinition(flavor+'戚風蛋糕',35,'cake');
});
const slice = (id,quantity) => ({id,quantity});

test('every three slices share a bundle across flavors; partial bundles and cold freight are separate',()=>{
  const totals=[0,35,70,100,135,170,200,235,270,300,335,370,400];
  for(let quantity=0;quantity<totals.length;quantity++){
    const items=Array.from({length:quantity},(_,i)=>slice(27+i%5,1));
    const q=pricing.quote(items,{catalog});
    assert.equal(q.total,totals[quantity]);
    assert.equal(q.cakes,quantity);
    assert.equal(q.cups,0);
    assert.equal(q.freeBags,0);
  }
  const q=pricing.quote([slice(27,2),slice(31,4)],{catalog,delivery:'宅配'});
  assert.deepEqual([q.total,q.shipping,q.cakeDiscount],[330,130,10]);
});

test('cup thresholds and cake multiples apply independently on mixed orders',()=>{
  const accepts=(mode,cups,cakes)=>pricing.fulfillmentIssue(mode,cups,cakes)==='';
  for(const mode of ['自取','預約外送']) assert.equal(accepts(mode,0,1),true);
  for(const mode of ['宅配','團購']){
    for(const cakes of [1,3,5,7]) assert.equal(accepts(mode,24,cakes),false);
    for(const cakes of [6,12]) assert.equal(accepts(mode,0,cakes),true);
  }
  assert.equal(accepts('宅配',3,3),false);
  assert.equal(accepts('宅配',3,6),false);
  assert.equal(accepts('宅配',6,6),true);
  assert.equal(accepts('預約外送',11,6),false);
  assert.equal(accepts('預約外送',12,1),true);
  for(const [cups,cakes,expected] of [[0,0,false],[0,6,true],[0,12,true],[1,6,false],[23,6,false],[24,6,true]]){
    assert.equal(pricing.groupMinimumMet(cups,cakes),expected);
  }
  const q=pricing.quote([slice(1,12),slice(28,6)],{catalog,delivery:'宅配'});
  assert.deepEqual([q.cups,q.cakes,q.freeBags,q.shipping,q.total],[12,6,1,170,970]);
});
