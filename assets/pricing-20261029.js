/* Hello 好酪：官網與 Apps Script 共用的價格規則。金額均為整數新台幣。 */
var HelloPannaPricing = (function () {
  'use strict';
  var version='2026-11-05-pudding-v1';
  var catalog={1:{name:'經典原味鮮奶酪',price:50},2:{name:'巧克力鮮奶酪',price:55},7:{name:'伯爵紅茶鮮奶酪',price:55},10:{name:'十薰茉綠鮮奶酪',price:55},3:{name:'芝麻鮮奶酪',price:55},20:{name:'草莓鮮奶酪',price:55},4:{name:'抹茶鮮奶酪',price:55},6:{name:'泰式奶茶鮮奶酪',price:55},8:{name:'芋香紫薯鮮奶酪',price:55},9:{name:'微醺蘭姆鮮奶酪',price:55},5:{name:'咖啡鮮奶酪',price:55},15:{name:'黃金蕎麥鮮奶酪',price:55},14:{name:'烤布丁',price:55,pudding:true},21:{name:'抹茶烤布丁',price:60,pudding:true},16:{name:'美式咖啡',price:60,coffee:true},18:{name:'拿鐵咖啡',price:75,coffee:true},13:{name:'質感保冷袋',price:15,bag:true}};
  catalog[22]={name:'蔓越莓雪花酥',price:155,snowflake:true};
  catalog[23]={name:'伯爵茶雪花酥',price:155,snowflake:true};
  catalog[24]={name:'OREO雪花酥',price:155,snowflake:true};
  catalog[25]={name:'鐵觀音烤布丁',price:65,pudding:true};
  catalog[26]={name:'烤布布',price:50,pudding:true};
  function integer(n,min,max,label){n=Number(n);if(!Number.isSafeInteger(n)||n<min||n>max)throw new Error(label+'不正確');return n;}
  function productCategory(product) {
    if (product.cake) return 'cake';
    if (product.bag) return 'bag';
    if (product.snowflake) return 'snowflake';
    if (product.coffee) return 'coffee';
    return product.pudding ? 'pudding' : 'panna';
  }
  function productDefinition(name,price,category) {
    return {name:name, price:price, cake:category==='cake', snowflake:category==='snowflake', coffee:category==='coffee', pudding:category==='pudding'};
  }
  function productFulfillmentLimit(category) {
    return category === 'snowflake' ? 1 : category === 'coffee' ? 5 : 7;
  }
  function productFulfillmentIssue(items, delivery, options) {
    var mode = {'自取':1,'門市自取':1,'宅配':2,'預約外送':4,'外送':4}[delivery];
    if (mode !== 1 && mode !== 2 && mode !== 4) return '';
    options = options || {};
    var products = options.catalog || catalog, settings = options.productSettings || {};
    var blocked = (Array.isArray(items) ? items : []).find(function(item) {
      if (!item || item.isGift === true) return false;
      var product = products[Number(item.id)];
      if (!product) return false;
      var mask = product.fulfillmentMask === undefined ? productFulfillmentLimit(productCategory(product)) : product.fulfillmentMask;
      return (mask & mode) === 0;
    });
    if (!blocked) return '';
    var id = Number(blocked.id), title = settings[id] && settings[id].title || products[id].name;
    return '「' + title + '」目前不開放' + ({1:'門市自取',2:'宅配',4:'預約外送'}[mode]) + '。';
  }
  function minimumQuantityShortfalls(items, options) {
    options = options || {};
    var products = options.catalog || catalog, settings = options.productSettings || {};
    var quantities = Object.create(null);
    (Array.isArray(items) ? items : []).forEach(function(item) {
      if (!item || item.isGift === true) return;
      var id = Number(item.id), product = products[id];
      if (!product || !(product.minimumQuantity > 1)) return;
      quantities[id] = (quantities[id] || 0) + integer(item.quantity, 1, 999, '商品數量');
    });
    var shortfalls = [];
    Object.keys(quantities).forEach(function(id) {
      var product = products[id], quantity = quantities[id], minimum = product.minimumQuantity;
      if (quantity >= minimum) return;
      var title = settings[id] && settings[id].title || product.name;
      var unit = product.cake ? '片' : product.snowflake ? '包' : product.bag ? '只' : '杯';
      shortfalls.push({id:Number(id), quantity:quantity, minimum:minimum, unit:unit,
        message:'「' + title + '」每筆至少訂購 ' + minimum + ' ' + unit + '，還差 ' + (minimum - quantity) + ' ' + unit});
    });
    return shortfalls;
  }
  function cakeOffer(items) {
    var lines = items.filter(function(line) { return line.category === 'cake' && !line.isGift; })
      .sort(function(a,b) { return b.price - a.price; });
    var quantity = 0, groupAmount = 0, discount = 0;
    lines.forEach(function(line) {
      for (var slice = 0; slice < line.quantity; slice++) {
        quantity++;
        groupAmount += line.price;
        if (quantity % 3 === 0) {
          discount += Math.max(0, groupAmount - 100);
          groupAmount = 0;
        }
      }
    });
    return {quantity:quantity, groups:Math.floor(quantity/3), discount:discount};
  }
  function fulfillmentIssue(mode, cups, cakes) {
    if (mode === '預約外送') {
      if (cups < 12 && (cups > 0 || !cakes)) return '杯裝甜點預約外送滿 12 杯，還差 ' + (12-cups) + ' 杯。純戚風蛋糕 1 片即可預約外送。';
      return '';
    }
    if (mode !== '宅配' && mode !== '團購') return '';
    if (cakes % 6) return '戚風蛋糕可混搭口味，每 6 片一組。目前 ' + cakes + ' 片，再加 ' + (6-cakes%6) + ' 片即可。';
    if (mode === '宅配' && (cups % 6 || (!cups && !cakes))) {
      return '宅配每盒 6 杯。奶酪與烤布丁目前共 ' + cups + ' 杯，再選 ' + (6-cups%6) + ' 杯即可裝盒結帳。';
    }
    return '';
  }
  function groupMinimumMet(cups, cakes) {
    return cups >= 24 || (cups === 0 && cakes >= 6 && cakes % 6 === 0);
  }
  function quote(input,options){
    options=options||{};var benefits=options.benefits||{},delivery=options.delivery||'自取';
    var manual=String(options.manualCouponCode||'').trim().toUpperCase().replace(/\s/g,'');
    if(['自取','宅配','預約外送'].indexOf(delivery)<0)throw new Error('取貨方式不正確');
    var counts={},raw=0,cups=0,coffee=0,panna=0,dessertAmount=0,snowflake=0,items=[];
    var productSettings = options.productSettings || {}, products = options.catalog || catalog;
    (input||[]).forEach(function(item){
      if(item.isGift===true)return;
      var id=Number(item.id),p=products[id];if(!p)throw new Error('有商品已調整，請重新選購');
      var quantity=integer(item.quantity,1,999,'商品數量');
      var temperature=p.coffee?String(item.temperature||''):'';
      if(p.coffee&&['冰','熱'].indexOf(temperature)<0)throw new Error('請選擇咖啡的冰／熱');
      if(p.coffee&&delivery==='宅配')throw new Error('咖啡不提供冷藏宅配');
      if(p.snowflake&&delivery!=='自取')throw new Error('含雪花酥的整筆訂單僅限門市取貨');
      var settings = productSettings[id] || {};
      var price = settings.price === undefined ? p.price : integer(settings.price, 1, 99999, '商品單價');
      var temperatureLabel = p.coffee ? '（' + temperature + '）' : '';
      raw += price * quantity;
      counts[id] = (counts[id] || 0) + quantity;
      if (p.snowflake) snowflake += quantity;
      else if (p.coffee) coffee += quantity;
      else if (!p.bag && !p.cake) {
        cups += quantity;
        dessertAmount += price * quantity;
        if (!p.pudding) panna += quantity;
      }
      var line = {id:id, name:p.name + temperatureLabel, price:price, quantity:quantity,
        temperature:temperature, category:p.cake ? 'cake' : p.snowflake ? 'snowflake' : p.coffee ? 'coffee' : p.bag ? 'bag' : 'dessert'};
      if (settings.title && settings.title !== p.name) line.displayName = settings.title + temperatureLabel;
      items.push(line);
    });
    var snowflakeGroups = 0, snowflakeDiscount = 0, bagsInGroup = 0, groupAmount = 0;
    // 先把單價較高的雪花酥排進組合，每組三包最多收 450 元。
    items.filter(function(line) { return line.category === 'snowflake'; })
      .sort(function(a,b) { return b.price - a.price; }).forEach(function(line) {
        for (var bag = 0; bag < line.quantity; bag++) {
          groupAmount += line.price;
          bagsInGroup++;
          if (bagsInGroup === 3) {
            if (groupAmount > 450) {
              snowflakeGroups++;
              snowflakeDiscount += groupAmount - 450;
            }
            groupAmount = 0;
            bagsInGroup = 0;
          }
        }
      });
    var coffeeCups = Math.min(panna, coffee), coffeeDiscount = 0, coffeeLeft = coffeeCups;
    items.filter(function(line) { return line.category === 'coffee'; })
      .sort(function(a,b) { return b.price - a.price; }).forEach(function(line) {
        var discountQuantity = Math.min(coffeeLeft, line.quantity);
        coffeeDiscount += discountQuantity * Math.min(10, line.price);
        coffeeLeft -= discountQuantity;
      });
    var cake = cakeOffer(items);
    var base = raw - coffeeDiscount - snowflakeDiscount - cake.discount;
    var candidates=[];
    if(benefits.first===true&&(counts[1]||0)>=2&&(counts[2]||0)>=2&&(counts[7]||0)>=2)candidates.push({code:'FIRST20',name:'首購人氣六入折20元',amount:Math.min(20,base)});
    // 舊訂單後台重算仍保留其原折抵；新版結帳不會傳回 rewardId。
    if(benefits.rewardId&&manual===String(benefits.rewardId).toUpperCase()&&cups>=6)candidates.push({code:'RETURN20',name:'六入回購券折20元',amount:Math.min(20,base),rewardId:benefits.rewardId});
    var coupon=benefits.receiptCoupon;
    if(coupon&&manual===String(coupon.code).toUpperCase()){
      var eligible=(coupon.rule==='BOX'||coupon.rule==='ONCE')?cups>=coupon.boxSize:dessertAmount>=coupon.minSpend;
      var discount=coupon.rule==='BOX'?Math.floor(cups/coupon.boxSize)*coupon.perBoxAmount:coupon.amount;
      if(eligible&&discount>0)candidates.push({code:'RECEIPT',name:'共用優惠券折'+Math.min(discount,dessertAmount)+'元',amount:Math.min(discount,dessertAmount),receiptCouponCode:coupon.code});
    }
    if(benefits.vip95===true&&manual==='VIP95')candidates.push({code:'VIP95',name:'好酪友95折',amount:base-Math.floor(base*.95)});
    candidates.sort(function(a,b){return b.amount-a.amount;});
    var selection=options.selection||'auto',chosen=null;
    if(selection==='auto')chosen=candidates[0]||null;
    else if(selection!=='none')chosen=candidates.filter(function(x){return x.code===selection;})[0]||null;
    var promo=chosen?chosen.amount:0,used=integer(options.usedPoints||0,0,999999,'折抵點數');
    if(chosen&&chosen.code==='RECEIPT'){coffeeDiscount=0;base=raw-snowflakeDiscount-cake.discount;used=0;}
    used=Math.min(used,Math.max(0,base-promo));
    var shippingBase=0,shippingDiscount=0;
    var coldUnits=cups+cake.quantity;
    if(delivery==='宅配'&&coldUnits){shippingBase=coldUnits<=12?130:(coldUnits<=48?170:210);shippingDiscount=raw>=2000?shippingBase:(raw>=1200?Math.min(50,shippingBase):0);}
    var shipping=shippingBase-shippingDiscount;
    return {version:version,items:items,raw:raw,cups:cups,cakes:cake.quantity,cakeGroups:cake.groups,cakeDiscount:cake.discount,coffee:coffee,panna:panna,snowflake:snowflake,snowflakeGroups:snowflakeGroups,snowflakeDiscount:snowflakeDiscount,coffeeCups:coffeeCups,coffeeDiscount:coffeeDiscount,promo:chosen,candidates:candidates,usedPoints:used,discount:cake.discount+snowflakeDiscount+coffeeDiscount+promo+used,shippingBase:shippingBase,shippingDiscount:shippingDiscount,shipping:shipping,freeBags:Math.floor(cups/12),total:Math.max(0,base-promo-used)+shipping};
  }
  return {version:version,catalog:catalog,quote:quote,productCategory:productCategory,productDefinition:productDefinition,
    productFulfillmentLimit:productFulfillmentLimit, productFulfillmentIssue:productFulfillmentIssue,
    minimumQuantityShortfalls:minimumQuantityShortfalls, cakeOffer:cakeOffer, fulfillmentIssue:fulfillmentIssue,
    groupMinimumMet:groupMinimumMet};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=HelloPannaPricing;
