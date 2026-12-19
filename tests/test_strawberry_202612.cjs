'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const pricing = require('../assets/pricing-20261029.js');

test('the seasonal wedge stays separate from regular strawberry, shipping and the six-cup selector', () => {
  const ctx=vm.createContext({
    HelloPannaPricing:pricing,document:{querySelectorAll:()=>[]},window:{},
    isDessertItem:()=>true,cart:[{id:32,quantity:1},{id:20,quantity:5}]
  });
  for(const file of ['product-catalog-20261109.js','fulfillment-availability-20261103.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets',file),'utf8'),ctx);
  }
  const base=Object.entries(pricing.catalog).filter(([,p])=>!p.bag).map(([id,p])=>({
    id:Number(id),name:p.name,category:pricing.productCategory(p),images:['base.jpg'],leadDays:p.snowflake?2:1
  }));
  const name='蜜漬草莓鮮奶酪', days=['2026-12-25','2026-12-26'];
  const product={id:32,name,category:'panna',images:['assets/seasonal/strawberry-panna-202612.jpg'],
    fulfillmentDates:days,scheduledDates:['2026-12-25'],fulfillmentMask:5,boxable:false,leadDays:1,
    fields:{title:name,price:90,ingredients:'新鮮草莓',netWeight:'',subtitle:'',description:''}};
  const snapshot={success:true,version:'WEB_PRODUCT_EDITOR_20261109_1',schema:'WEB_PRODUCT_EDITOR_20261109_2',
    edits:{},products:[...base,product]};
  ctx.applyFulfillmentAvailability({success:true,version:'FULFILLMENT_DATES_20261103_1',revision:0,
    closed:[{date:'2026-12-25',mask:1}],catalog:snapshot});
  const catalog=ctx.webOrderCatalog();
  assert.equal(catalog[20].price,55);
  assert.equal(pricing.quote(ctx.cart,{catalog}).total,365);
  assert.equal(ctx.hpCartBoxableCups(),5);
  assert.match(pricing.productFulfillmentIssue(ctx.cart,'宅配',{catalog}),/蜜漬草莓/);
  for(const mode of ['自取','預約外送']) assert.equal(pricing.productFulfillmentIssue(ctx.cart,mode,{catalog}),'');
  const now=new Date('2026-12-19T04:00:00Z');
  for(const day of ['2026-12-24',...days,'2026-12-27']) {
    assert.equal(ctx.isFulfillmentLeadDateValid(ctx.cart,day,now),days.includes(day));
  }
  assert.equal(ctx.isFulfillmentDateClosed('pickup','2026/12/25'),true);
  assert.equal(ctx.isFulfillmentDateClosed('scheduled','2026/12/25'),false);
  assert.equal(ctx.isFulfillmentDateClosed('scheduled','2026/12/26'),true);
  assert.equal(ctx.isFulfillmentDateClosed('pickup','2026/12/26'),false);
  assert.equal(ctx.isFulfillmentDateClosed('scheduled','2026/12/24'),true);
  assert.equal(ctx.isFulfillmentDateClosed('delivery','2026/12/25'),true);
  assert.equal(ctx.isFulfillmentLeadDateValid(ctx.cart.slice(1),'2026/12/23',now),true);
  for(const invalid of [{fulfillmentMask:7},{boxable:true},{fulfillmentDates:[]}]) {
    assert.throws(()=>ctx.applyWebProductCatalog({...snapshot,products:[...base,{...product,...invalid}]}));
  }
});
