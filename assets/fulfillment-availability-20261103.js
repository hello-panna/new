/* 日期停用與商品備貨天數；前後端皆使用台灣日期與整筆訂單最長天數。 */
'use strict';
const fulfillmentAvailability={loaded:false,revision:0,closed:{'2026-11-17':7},productLeadDays:Object.create(null),nextDayCupLimit:18,calendarDay:'',lastFetch:0,pending:null,initialized:false,lastError:''};
function fulfillmentModeBit(mode){return ({pickup:1,delivery:2,scheduled:4,'自取':1,'宅配':2,'預約外送':4})[mode]||0;}
function fulfillmentDateKey(value){const m=String(value||'').match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?=\s|T|$)/);return m?m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'):'';}
function fulfillmentToday(now=new Date()){const parts=new Date(now.getTime()+8*3600000).toISOString().slice(0,10).split('-').map(Number);return new Date(parts[0],parts[1]-1,parts[2],12);}
function hpAllowedProductDate(items,value,mode){
  const day=fulfillmentDateKey(value),catalog=webOrderCatalog(),bit=fulfillmentModeBit(mode);
  const weekday=bit===1&&day?new Date(day+'T00:00:00Z').getUTCDay():-1;
  return (items||[]).every(item=>{
    const product = catalog[item?.id];
    if (product?.fulfillmentDates && mode && !(product.fulfillmentMask & bit)) return false;
    if (bit===1 && product?.pickupWeekdays && !product.pickupWeekdays.includes(weekday)) return false;
    const dates=bit===4 && product?.scheduledDates ? product.scheduledDates : product?.fulfillmentDates;
    return !dates || dates.includes(day);
  });
}
function isFulfillmentDateClosed(mode,date){
  if (date && typeof cart!=='undefined' && !hpAllowedProductDate(cart,date,mode)) return true;
  const key=fulfillmentDateKey(date),bit=fulfillmentModeBit(mode);return !!(key&&bit&&(fulfillmentAvailability.closed[key]&bit));}
function getFulfillmentLeadTime(items){
  const catalog=webOrderCatalog();let cups=0,productDays=1,names=[];
  (Array.isArray(items)?items:[]).forEach(item=>{
    if(!item||item.isGift===true)return;
    const product=catalog[Number(item.id)],quantity=Number(item.quantity??item.qty);
    if(!product||product.bag||!Number.isSafeInteger(quantity)||quantity<=0)return;
    if(!product.cake&&!product.coffee&&!product.snowflake)cups+=quantity;
    const days=fulfillmentAvailability.productLeadDays[item.id]||(product.snowflake||product.cake?2:1);
    const name = webProductSettings[item.id]?.title ?? product.name;
    if(days>productDays){productDays=days;names=[name];}else if(days===productDays&&days>1&&!names.includes(name))names.push(name);
  });
  const nextDayCupLimit=fulfillmentAvailability.nextDayCupLimit,quantityDays=cups>nextDayCupLimit?2:1;return {days:Math.max(quantityDays,productDays),cups,quantityDays,productDays,names,nextDayCupLimit};
}
function isFulfillmentLeadDateValid(items,value,now=new Date()){
  if(!fulfillmentAvailability.loaded)return false;
  const key=fulfillmentDateKey(value),day=new Date(key+'T00:00:00Z');if(!key||!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==key)return false;
  const today=new Date(now.getTime()+8*3600000).toISOString().slice(0,10),ahead=(day.getTime()-new Date(today+'T00:00:00Z').getTime())/86400000,lead=getFulfillmentLeadTime(items).days;
  return ahead>=lead&&ahead<lead+60&&hpAllowedProductDate(items,key);
}
function applyFulfillmentAvailability(data){
  if(!data||data.success!==true||data.version!=='FULFILLMENT_DATES_20261103_1'||!Number.isSafeInteger(data.revision)||data.revision<0||!Array.isArray(data.closed)||data.closed.length>400)throw new Error('取貨日期設定尚未同步，請稍後再試');
  const cupLimit=data.nextDayCupLimit===undefined?18:data.nextDayCupLimit;
  if(!Number.isSafeInteger(cupLimit)||cupLimit<0||cupLimit>9999)throw new Error('結帳杯數設定格式異常，請稍後重新同步');
  const next=Object.create(null),leads=Object.create(null);
  data.closed.forEach(row=>{if(!row||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isSafeInteger(row.mask)||row.mask<1||row.mask>7||next[row.date]!==undefined)throw new Error('取貨日期設定格式異常');next[row.date]=row.mask;});
  const catalogChanged = applyWebProductCatalog(data.catalog);
  Object.values(webCatalogProducts).forEach(product => { leads[product.id] = product.leadDays; });
  const calendarDay=new Date(Date.now()+8*3600000).toISOString().slice(0,10),changed=!fulfillmentAvailability.loaded||calendarDay!==fulfillmentAvailability.calendarDay||data.revision!==fulfillmentAvailability.revision||cupLimit!==fulfillmentAvailability.nextDayCupLimit||JSON.stringify(next)!==JSON.stringify(fulfillmentAvailability.closed)||JSON.stringify(leads)!==JSON.stringify(fulfillmentAvailability.productLeadDays);
  const firstLoad = !fulfillmentAvailability.loaded;
  fulfillmentAvailability.closed=next;fulfillmentAvailability.productLeadDays=leads;fulfillmentAvailability.nextDayCupLimit=cupLimit;fulfillmentAvailability.calendarDay=calendarDay;fulfillmentAvailability.revision=data.revision;fulfillmentAvailability.loaded=true;fulfillmentAvailability.lastFetch=Date.now();fulfillmentAvailability.lastError='';
  if ((changed || catalogChanged) && typeof window.onFulfillmentAvailabilityUpdated === 'function') {
    window.onFulfillmentAvailabilityUpdated({catalogChanged,firstLoad});
  }
}
async function refreshFulfillmentAvailability(force=false){
  if(fulfillmentAvailability.pending)return fulfillmentAvailability.pending;
  if(!force&&fulfillmentAvailability.loaded&&Date.now()-fulfillmentAvailability.lastFetch<15000)return true;
  const request=(async()=>{
    try{const result=await sendOrderServiceRequest({action:'getFulfillmentAvailability'});if(!result||!result.success)throw new Error(result&&result.msg||'取貨日期暫時無法同步');applyFulfillmentAvailability(result);return true;}
    catch(error){fulfillmentAvailability.lastError=String(error.message||error);if(!fulfillmentAvailability.loaded&&typeof window.onFulfillmentAvailabilityUpdated==='function')window.onFulfillmentAvailabilityUpdated();return false;}
  })();
  fulfillmentAvailability.pending=request;
  try{return await request;}finally{if(fulfillmentAvailability.pending===request)fulfillmentAvailability.pending=null;}
}
function initializeFulfillmentAvailability(){
  if(fulfillmentAvailability.initialized)return;fulfillmentAvailability.initialized=true;refreshFulfillmentAvailability(true);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshFulfillmentAvailability(true);});
  setInterval(()=>{if(!document.hidden)refreshFulfillmentAvailability(true);},30000);
}

/* The packaged chiffon line uses slices. The six-cup packing tool still receives cup desserts only. */
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && document.getElementById('menu-list')) {
  let savedCakeLines = [];
  try {
    const saved = JSON.parse(localStorage.getItem('hp-cart-v20261029') || 'null');
    if (saved && Date.now()-saved.at < 86400000 && Array.isArray(saved.items)) {
      savedCakeLines = saved.items.filter(line => line && line.id >= 27 && line.id <= 31 &&
        Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 999);
    }
  } catch (_) { /* Storage is optional. */ }

  function installChiffonControls() {
    if (typeof hpValidateCart !== 'function' || typeof HelloPannaPricing.fulfillmentIssue !== 'function') return;
    const countSlices = () => cart.reduce((sum,line) => sum + (line.category==='cake' && !line.isGift ? line.quantity : 0),0);
    const oldShippingIssue = hpShippingBoxIssue;
    hpShippingBoxIssue = function(cups) {
      const cakes = countSlices();
      return cakes ? HelloPannaPricing.fulfillmentIssue('宅配',cups,cakes) : oldShippingIssue(cups);
    };
    const validateOriginal = hpValidateCart;
    hpValidateCart = function() {
      if (hpMode() !== '預約外送' || !countSlices() || cart.some(isDessertItem)) return validateOriginal();
      if (cart.some(isSnowflakeItem)) return validateOriginal();
      const shortfall = hpMinimumQuantityShortfalls()[0];
      if (shortfall) { openCartModal(); hpToast(shortfall.message); return false; }
      return true;
    };
    const quantityOriginal = hpQuantitySummary;
    hpQuantitySummary = function(q) {
      const summary = quantityOriginal(q);
      if (!q.cakes) return summary;
      return [summary === '選購商品' ? '' : summary,'戚風蛋糕 '+q.cakes+' 片'].filter(Boolean).join('・');
    };
    const totalsOriginal = hpTotalsHtml;
    hpTotalsHtml = function(q,delivery) {
      const html = totalsOriginal(q,delivery);
      if (!q.cakeDiscount) return html;
      const end = html.indexOf('</div>') + 6;
      const line = '<div class="hp-money-row discount"><span>蛋糕任選 3 片 100 元 × '+q.cakeGroups+' 組</span><span>−'+q.cakeDiscount+'元</span></div>';
      return html.slice(0,end)+line+html.slice(end);
    };
    const foodOriginal = hpFood;
    hpFood = item => item.category==='cake' ? '每片 '+hpMoney(item.price)+'・任選 3 片 100 元・冷藏 3 天' : foodOriginal(item);
    const descriptionOriginal = hpProductDescription;
    hpProductDescription = item => item.category==='cake' ?
      [hpEsc(webProductSettings[item.id]?.description || ''),'自取、預約外送 1 片起。團購與宅配每 6 片一組，可混搭口味。含蛋糕訂單預設 D+2 取貨或出貨。'].filter(Boolean).join('<br>') : descriptionOriginal(item);
    const originalMenu = hpRenderMenu;
    hpRenderMenu = function() {
      const cakeOnly = hp.category==='cake';
      if (cakeOnly) hp.category='all';
      originalMenu();
      if (cakeOnly) {
        hp.category='cake';
        document.getElementById('hp-menu-title').textContent='戚風蛋糕';
        document.getElementById('hp-snow-note').hidden=true;
        document.querySelectorAll('#menu-list .menu-item').forEach(card=>{
          card.hidden = !webOrderCatalog()[Number(card.id.replace('menu-item-',''))]?.cake;
          if (card.hidden) card.style.display='none';
        });
      }
      if (!menuData.some(item=>item.category==='cake')) return;
      const modeLabels={'宅配':'杯裝每 6 杯、蛋糕每 6 片','預約外送':'彰化指定區・蛋糕 1 片起、杯裝 12 杯起'};
      document.querySelectorAll('#hp-mode-wrap input[name="deliveryMethod"]').forEach(input=>{
        const description=input.closest('label')?.querySelector('.hp-mode-sub');
        if(description && modeLabels[input.value])description.textContent=modeLabels[input.value];
      });
      const filters = document.getElementById('hp-categories');
      const button = document.createElement('button');
      const sample = filters.querySelector('button');
      if (sample) { button.className=sample.className; if (sample.hasAttribute('role')) button.setAttribute('role',sample.getAttribute('role')); }
      if (cakeOnly && sample) sample.setAttribute('aria-selected','false');
      button.type='button';button.textContent='戚風蛋糕';button.setAttribute('aria-selected',String(cakeOnly));
      button.onclick=()=>hpCategory('cake');
      filters.append(button);
    };
    renderMenu = hpRenderMenu;
    const cartOriginal = hpRenderCart;
    hpRenderCart = function() {
      cartOriginal();
      const cakes = countSlices();
      if (!cakes) return;
      const cups = cart.filter(isDessertItem).reduce((sum,item)=>sum+item.quantity,0);
      if (hpMode()==='預約外送' && !cups) document.querySelectorAll('.hp-cart-progress').forEach(note=>{
        if (note.textContent.includes('預約外送12杯起')) note.textContent='純戚風蛋糕 1 片起可預約外送。';
      });
      if (hpMode()==='宅配' && hpShippingBoxIssue(cups)) {
        const note=document.getElementById('hp-bar-note');if(note)note.textContent='戚風蛋糕每 6 片一組，杯裝另計。';
      }
    };
    renderCart = hpRenderCart;
    if (window.HelloPannaOrderSelection) {
      const originalLine = HelloPannaOrderSelection.cartLine;
      HelloPannaOrderSelection.cartLine = function(line) {
        const cake = cart.find(item => item.category==='cake' && hpProductTitle(item)===line.title);
        return originalLine(cake ? {...line,unit:'片'} : line);
      };
    }
    const datesOriginal = hpUpdateDateSettings;
    hpUpdateDateSettings = function(mode) {
      datesOriginal(mode);
      if (countSlices() && !document.getElementById('pickup-slot-select').value) {
        const selectedAvailable = hp.selectedDay && hp.dateGroups[hp.selectedDay];
        const day = selectedAvailable ? hp.selectedDay : Object.keys(hp.dateGroups).sort()[0];
        if (day && (!selectedAvailable || mode==='delivery')) hpPickDate(day);
      }
      if (mode!=='scheduled') return;
      const summary=document.getElementById('hp-mode-summary');
      if(summary)summary.textContent='彰化市預約外送｜蛋糕 1 片起、杯裝甜點 12 杯起，實際時段由店家確認。';
      if (!countSlices()) return;
      const cups = getFulfillmentLeadTime(cart).cups;
      const issue=HelloPannaPricing.fulfillmentIssue('預約外送',cups,countSlices());
      const status=document.getElementById('scheduled-minimum-status');
      if(status){status.textContent=issue||'已符合預約外送的數量條件。';status.style.color=issue?'#AA4334':'#2E7D32';}
    };
    updateDateSettings = hpUpdateDateSettings;
    for(const line of savedCakeLines) {
      if(cart.some(item=>item.id===line.id)||hp.pendingCatalogItems.some(item=>item.id===line.id))continue;
      if(menuData.some(p=>p.id===line.id))hpRestoreCartLine(line);else hp.pendingCatalogItems.push(line);
    }
    savedCakeLines=[];
    const faq=[...document.querySelectorAll('details')].find(box=>box.querySelector('summary')?.textContent.includes('預約外送有最低杯數'));
    const answer=faq?.querySelector('p');if(answer) answer.prepend('純戚風蛋糕 1 片即可預約外送。混單的杯數另計。');
    if (typeof hp !== 'undefined' && hp.initialized) {renderMenu();renderCart();}
  }
  if (document.readyState==='complete') installChiffonControls();
  else document.addEventListener('DOMContentLoaded',installChiffonControls,{once:true});
}
