'use strict';
const app=document.getElementById('group-app'),status=document.getElementById('group-status');
const S={config:null,group:null,order:null,busy:false,token:'',memberToken:'',mode:'home'};
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),M=n=>'NT$ '+Number(n||0).toLocaleString('zh-TW');
const random=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join('');
const addDay=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const total=items=>items.reduce((sum,i)=>sum+i.quantity*i.price,0);
const publicLink=id=>location.origin+'/group.html#public/'+id;
const hostLink=(id,token)=>location.origin+'/group.html#host/'+id+'/'+token;
const memberLink=(id,token)=>location.origin+'/group.html#member/'+id+'/'+token;
function saved(){try{return JSON.parse(localStorage.getItem('hpGroupAccessV1')||'[]');}catch(e){return [];}}
function remember(kind,id,token,title){let list=saved().filter(x=>!(x.kind===kind&&x.id===id));list.push({kind,id,token,title});localStorage.setItem('hpGroupAccessV1',JSON.stringify(list));}
function say(text){status.textContent=text;}
async function api(action,p={}){const r=await sendOrderServiceRequest({action,...p});if(!r||!r.success)throw Error(r?.msg||r?.error||'系統暫時無法完成，請稍後重試');return r;}
async function task(fn) {
    if (S.busy) return;
    S.busy = true;
    const buttons = [...app.querySelectorAll('button:not(:disabled)')];
    buttons.forEach(button => button.disabled = true);
    say('正在處理，請稍候…');
    try { say(await fn() || ''); }
    catch (error) { say(error.message); }
    finally {
        S.busy = false;
        buttons.forEach(button => button.disabled = false);
    }
}
function linkField(label,value){return '<label>'+E(label)+'<input readonly class="linkfield" value="'+E(value)+'" onclick="this.select()"></label><button class="secondary" data-copy="'+E(value)+'">複製連結</button>';}
function deliveryDetails(){return document.getElementById('group-delivery-details-template').innerHTML;}
function home(){S.mode='home';app.innerHTML='<section class="hero"><p class="eyebrow">HELLO・LET’S SHARE</p><h1>把喜歡的好酪，<br>一起帶回去。</h1><p>奶酪與烤布丁，自由選口味。團員自行登記，再交給團主統一安排。</p></section>'+deliveryDetails()+'<div class="layout"><section class="panel"><h2>申請成為團主</h2><p>24杯起成團，每滿12杯贈一只保冷袋。可選門市自取或本島冷藏宅配。</p>'+(S.config.release.groupEnabled&&S.config.emailAvailable!==false?'<form id="create"><div class="fields"><label>團購名稱<input name="title" maxlength="80" required placeholder="例如：辦公室奶酪團"></label><label>團主姓名<input name="name" maxlength="80" required></label><label>手機<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="09xxxxxxxx"></label><label>Email<input name="email" type="email" autocomplete="email" required></label></div><label>團員登記截止時間（台灣時間）<input name="cutoff" type="datetime-local" required max="'+addDay(S.config.today,30)+'T23:59" min="'+S.config.today+'T00:00"></label><small>建團起30天內，確定後不能往後延期。</small><label><input type="checkbox" name="notify" checked>團員新增、修改或取消時寄Email通知我</label><label><input type="checkbox" required>了解團員只向團主付款，由團主結單後向好酪付款。</label><button class="wide">申請並驗證Email</button></form>':'<div class="notice">'+(S.config.release.groupEnabled?'暫時無法寄送驗證信。請稍後再試或聯絡好酪。':'目前未開放新團購。已建立的團購仍可從原管理連結查看。')+'</div>')+'</section><aside class="panel"><h2>我的管理連結</h2><p class="subtle">此裝置保存的團購。跨裝置請使用您保存的私人連結。</p>'+saved().map(x=>'<p><a href="#'+x.kind+'/'+E(x.id)+'/'+E(x.token)+'">'+E(x.title)+'・'+(x.kind==='host'?'團主':'我的登記')+'</a></p>').join('')+'<h3>怎麼開始？</h3><p>申請並完成信箱驗證 → 好酪確認 → 分享團員連結 → 結單前選配送 → 好酪確認供貨 → 團主付款。</p></aside></div>';}
function createBody(form){const f=new FormData(form);return Object.fromEntries(f);}
function itemCards(g,order){return g.products.map(p=>{const qty=order?.items.find(i=>i.id===p.id)?.quantity||0;return '<article class="product"><div class="media">'+p.images.map(image=>'<img loading="lazy" src="'+E(image.split('/').map(encodeURIComponent).join('/'))+'" alt="'+E(p.title)+'">').join('')+'</div><div class="copy"><h3>'+E(p.title)+'</h3><strong>'+M(p.price)+'／杯</strong><p class="subtle">'+E(p.subtitle||'')+'</p><details><summary>口味與成分</summary><p>'+E(p.description||'')+'</p><p>成分：'+E(p.ingredients||'')+'</p>'+(p.netWeight?'<p>淨重：'+E(p.netWeight)+'</p>':'')+'</details><label>訂購杯數<input type="number" name="qty-'+p.id+'" data-product="'+p.id+'" min="0" step="1" value="'+qty+'" inputmode="numeric"></label>'+(p.minimumQuantity>1?'<small>本品項每筆至少'+p.minimumQuantity+'杯</small>':'')+'</div></article>';}).join('');}
const memberPacking = {boxes: [], draft: [], note: ''};

function chosenMemberItems(form) {
    return Array.from(form.querySelectorAll('[data-product]'), input => {
        const product = S.group.products.find(item => item.id === Number(input.dataset.product));
        return {...product, quantity: Math.max(0, Number(input.value) || 0)};
    }).filter(item => item.quantity > 0);
}

function openMemberPacking(order) {
    memberPacking.boxes = (order?.packing || []).map(box => ({items: box.items.map(item => ({...item})), note: box.note || ''}));
    memberPacking.draft = [];
    memberPacking.note = '';
    renderMemberPacking();
}

function renderMemberPacking(activeButton) {
    const form = document.getElementById('member-form');
    if (!form) return;
    const items = chosenMemberItems(form);
    const boxes = memberPacking.boxes;
    const draft = memberPacking.draft;
    const boxSize = HelloGroupPacking.boxSize;
    const cups = items.reduce((sum, item) => sum + item.quantity, 0);
    form.querySelector('#member-total span').textContent = M(total(items));
    const counts = HelloGroupPacking.remaining(items, boxes);
    const available = HelloGroupPacking.remaining(items, [...boxes, {items: draft}]);
    const remainingCups = [...counts.values()].reduce((sum, quantity) => sum + Math.max(0, quantity), 0);
    const spent = draft.reduce((sum, item) => sum + item.quantity, 0);
    const invalid = [...available.values()].some(quantity => quantity < 0);
    const region = form.querySelector('#packing-editor');
    region.hidden = cups < boxSize && boxes.length === 0 && spent === 0;
    if (region.hidden) return;
    region.querySelector('#packing-summary').textContent = '・' + boxes.length + ' 盒已設定';
    const locked = region.querySelector('#packing-status');
    locked.textContent = invalid ? '商品數量已變更，請拆開超量的盒子或清空目前這盒。' :
        '已指定 ' + boxes.length + ' 盒，剩餘 ' + remainingCups + ' 杯。';
    locked.classList.toggle('packing-error', invalid);

    const list = region.querySelector('#packing-boxes');
    const names = new Map(S.group.products.map(product => [product.id, product.title || product.name]));
    const itemNames = entries => entries.map(item => names.get(item.id) + ' × ' + item.quantity).join('、');
    list.innerHTML = boxes.map((box, index) => `<div class="packing-complete">
        <div><strong>第 ${index + 1} 盒</strong><div>${E(itemNames(box.items))}</div></div>
        <button type="button" class="secondary" data-pack-action="remove" data-index="${index}" aria-label="拆開第 ${index + 1} 盒">拆開</button>
        <label class="packing-note">本盒備註<input type="text" value="${E(box.note)}" maxlength="100" data-pack-note="${index}" placeholder="例如送禮用"></label>
    </div>`).join('');

    const box = region.querySelector('#packing-draft');
    box.hidden = remainingCups < boxSize && spent === 0;
    if (!box.hidden) {
        const slots = draft.flatMap(item => Array(item.quantity).fill(names.get(item.id)));
        const controls = S.group.products.filter(product => (available.get(product.id) || 0) > 0 || draft.some(item => item.id === product.id));
        box.innerHTML = `<h3>第 ${boxes.length + 1} 盒 <small>${spent}／${boxSize} 杯</small></h3>
          <ol class="packing-slots" aria-label="本盒六個位置">${Array.from({length: boxSize}, (_, index) =>
            `<li class="${slots[index] ? 'filled' : ''}"${slots[index] ? ` title="${E(slots[index])}"` : ''}>${slots[index] ? E(slots[index].replace('鮮奶酪', '').slice(0, 3)) : '空'}</li>`).join('')}</ol>
          <div class="packing-options">${controls.map(product => {
              const name = names.get(product.id);
              const quantity = draft.find(item => item.id === product.id)?.quantity || 0;
              const left = Math.max(0, available.get(product.id) || 0);
              return `<div class="packing-option"><div>${E(name)}<small>可裝 ${left} 杯</small></div>
                <div class="packing-stepper"><button type="button" class="secondary" data-pack-action="minus" data-id="${product.id}" aria-label="移出一杯${E(name)}" ${quantity ? '' : 'disabled'}>−</button>
                <span>${quantity}</span><button type="button" class="secondary" data-pack-action="plus" data-id="${product.id}" aria-label="放入一杯${E(name)}" ${!invalid && spent < boxSize && left ? '' : 'disabled'}>＋</button></div></div>`;
          }).join('')}</div>
          <label>本盒備註<input type="text" data-pack-draft-note value="${E(memberPacking.note)}" maxlength="100" placeholder="例如送禮用"></label>
          <div class="actions"><button type="button" class="secondary" data-pack-action="fill" ${!invalid && spent < boxSize ? '' : 'disabled'}>自動配滿本盒</button>
            <button type="button" class="secondary" data-pack-action="clear" ${spent ? '' : 'disabled'}>清空本盒</button>
            <button type="button" data-pack-action="seal" ${!invalid && spent === boxSize ? '' : 'disabled'}>完成這盒</button></div>`;
    }
    if (activeButton) {
        const {packAction, id} = activeButton.dataset;
        const button = [...region.querySelectorAll('[data-pack-action]')].find(node =>
            node.dataset.packAction === packAction && node.dataset.id === id && !node.disabled);
        const next = button || region.querySelector('[data-pack-action="seal"]:not(:disabled)') || region.querySelector('summary');
        next?.focus({preventScroll: true});
    }
}

function changePacking(button) {
    const action = button.dataset.packAction;
    const id = Number(button.dataset.id);
    const form = document.getElementById('member-form');
    const draft = memberPacking.draft;
    const boxes = memberPacking.boxes;
    const items = chosenMemberItems(form);
    const limit = HelloGroupPacking.boxSize;
    const counts = HelloGroupPacking.remaining(items, [...boxes, {items: draft}]);
    let cups = draft.reduce((sum, item) => sum + item.quantity, 0);
    const slot = draft.find(item => item.id === id);
    if (action === 'remove') {
        boxes.splice(Number(button.dataset.index), 1);
    } else if (action === 'clear') {
        memberPacking.draft = [];
        memberPacking.note = '';
    } else if (action === 'minus' && slot) {
        slot.quantity -= 1;
        memberPacking.draft = draft.filter(item => item.quantity > 0);
    } else if (action === 'plus' && cups < limit && counts.get(id) > 0) {
        if (slot) slot.quantity += 1;
        else draft.push({id, quantity: 1});
    } else if (action === 'fill' && ![...counts.values()].some(quantity => quantity < 0)) {
        for (const [productId, quantity] of counts) {
            const toAdd = Math.min(limit - cups, quantity);
            if (toAdd <= 0) continue;
            const line = draft.find(item => item.id === productId);
            if (line) line.quantity += toAdd;
            else draft.push({id: productId, quantity: toAdd});
            cups += toAdd;
        }
    } else if (action === 'seal') {
        memberPacking.boxes = HelloGroupPacking.validate(items, [...boxes, {items: draft, note: memberPacking.note}]);
        memberPacking.draft = [];
        memberPacking.note = '';
    }
    renderMemberPacking(button);
}

function packingEditor() {
    return `<details id="packing-editor" class="packing-editor" hidden>
        <summary>自選裝盒 <span id="packing-summary"></span></summary>
        <p>每盒 6 杯，可混搭奶酪和烤布丁。其餘杯數由好酪安排。</p>
        <p id="packing-status" role="status"></p>
        <div id="packing-boxes"></div>
        <div id="packing-draft"></div>
    </details>`;
}

function packingList(lines) {
    return lines?.length ? `<ul class="packing-lines">${lines.map(line => `<li>${E(line)}</li>`).join('')}</ul>` : '';
}

function member(g,order){S.mode='member';S.group=g;S.order=order||null;const can=g.status==='open'&&Date.now()<g.cutoffAt&&(g.registrationEnabled||!!order);app.innerHTML='<section class="hero"><p class="eyebrow">HELLO 好酪・一起開團</p><h1>'+E(g.title)+'</h1><p>截止：'+E(g.cutoff.replace('T',' '))+'（台灣時間）</p><div class="notice">本團只開放奶酪與烤布丁。請向團主付款；取貨與配送由團主統一安排。'+(can?'截止或團主結單前，可使用自己的管理連結修改或取消。':'目前已停止登記與修改。')+'</div></section>'+(can?'<form id="member-form"><div class="grid">'+itemCards(g,order)+'</div><section class="panel group-member-data"><div class="fields"><label>姓名<input name="name" value="'+E(order?.name||'')+'" maxlength="80" autocomplete="name" required></label><label>手機<input name="phone" type="tel" value="'+E(order?.phone||'')+'" autocomplete="tel" required></label></div><label>備註<textarea name="note" maxlength="800">'+E(order?.note||'')+'</textarea></label><p id="member-total" class="money total">商品金額 <span>'+M(order?.amount||0)+'</span></p>'+(S.config.packingVersion===1?packingEditor():'')+'<label><input type="checkbox" required>同意將本次姓名、手機及訂購資料提供給團主，以安排收款與取貨。</label><div class="actions"><button>儲存登記</button>'+(order&&!order.cancelled?'<button type="button" class="danger" data-cancel>取消本筆登記</button>':'')+'</div><small>保冷袋按整團每滿12杯計算，由團主統一分配。</small></section></form>':order?'<section class="panel"><h2>我的登記</h2><p>'+E(order.items.map(i=>i.displayName+' × '+i.quantity).join('、'))+'</p><p>商品金額 '+M(order.amount)+'</p>'+(!order.cancelled?packingList(order.packingLines):'')+'<p>'+(order.cancelled?'已取消，退款請聯絡團主':'請向團主確認付款與取貨')+'</p></section>':'<section class="panel"><p>本團目前不接受新登記，請向團主確認。</p></section>');if(can&&S.config.packingVersion===1)openMemberPacking(order);}
function memberSuccess(r){app.innerHTML='<section class="panel"><p class="eyebrow">HELLO 好酪・登記已儲存</p><h1>'+(r.cancelled?'已取消本筆登記':'謝謝，登記已完成')+'</h1><p>編號 '+E(r.orderId)+'</p><p>本次商品金額 '+M(r.amount)+'</p><p>請向團主付款或確認退補差額。這個頁面不會向您收款。</p>'+linkField('請保存自己的修改連結',memberLink(S.group.id,S.memberToken))+'<div class="actions"><a class="button secondary" href="#member/'+S.group.id+'/'+S.memberToken+'">查看／修改我的登記</a></div></section>';}
function host(g){S.group=g;S.mode='host';remember('host',g.id,S.token,g.title);let q=g.quote,canClose=g.status==='open';app.innerHTML='<section class="hero"><p class="eyebrow">PRIVATE・團主工作台</p><h1>'+E(g.title)+'</h1><p>團購 '+E(g.id)+'・截止 '+E(g.cutoff.replace('T',' '))+'（台灣時間，不可延期）</p><div class="actions"><button class="secondary" data-refresh>重新同步</button><button class="secondary" data-print>列印團員分裝表</button></div></section>'+(g.status==='verify_email'?'<section class="panel"><h2>驗證團主Email</h2><p>驗證信寄送至 '+E(g.host.email)+'。請在收到後輸入，驗證碼自發出起10分鐘內有效。</p><form id="verify"><label>六碼驗證碼<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><button>完成驗證</button><button type="button" class="secondary" data-resend>重新寄送</button></form></section>':g.status==='pending'?'<div class="notice">已完成信箱驗證，等待好酪核准開團。核准後才能分享團員登記連結。</div>':'')+'<div class="layout"><section><div class="panel no-print"><h2>團員專用連結</h2>'+linkField('只分享這個連結給團員',publicLink(g.id))+'<small>請勿分享瀏覽器網址或下方團主管理連結。</small><details><summary>保存團主管理連結</summary>'+linkField('私人管理連結',hostLink(g.id,S.token))+'</details></div><section class="panel"><h2>團員登記與收款</h2><p>'+q.cups+' 杯・整團保冷袋 '+q.freeBags+' 只</p>'+renderOrders(g)+'</section></section><aside><section class="panel no-print"><h2>團主付款試算</h2>'+money('團員商品合計',q.raw)+money('團主商品折扣（'+q.rate+'%）',-q.discount)+money('運費',q.shipping)+money('向好酪應付',q.total,true)+'<small>24～100杯商品款折5%，101杯以上折6%。運費依折扣前商品款計算，結單後以好酪總單為準。</small></section>'+(canClose?'<section class="panel no-print"><h2>結單與配送安排</h2><p>先選付款安排日，再選開放的取貨或出貨日期。</p>'+fulfillmentForm(g)+'</section>':g.orderId?'<section class="panel no-print"><h2>好酪總訂單 #'+E(g.orderId)+'</h2><p>'+E(g.payment?.summaryDate||g.fulfillment.day)+'・'+E(g.fulfillment.delivery)+'</p><p>付款安排日 '+E(g.fulfillment.paymentDay)+'</p><p>付款狀態：'+(g.payment?.paid?'已付款':g.paymentApproved?'可接續付款':'等待好酪確認供貨')+'</p>'+money('總單應付',g.payment?.total??q.total,true)+(g.paymentApproved&&!g.payment?.paid?'<label>付款方式<select id="group-pay-method"><option value="Credit">信用卡</option><option value="ApplePay">Apple Pay</option><option value="ATM">ATM轉帳</option><option value="TWQR">TWQR 行動支付</option><option value="LinePay">LINE Pay（人工核款）</option></select></label><small class="payment-method-help">Apple Pay 依綠界付款頁支援的裝置與付款設定。請先選定付款方式再接續付款。</small><button data-pay class="wide">接續這張總單付款</button>':'')+'<small>付款完成仍以好酪或金流核對結果為準，返回網站不代表付款成功。逾付款安排日請先聯絡好酪改期。</small></section>':'')+'</aside></div><section class="panel no-print"><h2>團員異動Email</h2><p>寄送到 '+E(g.host.email)+'；'+(g.notify?'已啟用新增、修改與取消通知。':'本團未啟用團員異動通知。')+'</p>'+g.mail.slice(-12).reverse().map(m=>'<p>'+E(m.subject)+' <strong>'+({sent:'已寄出',pending:'待寄送',failed:'等待重試',undelivered:'寄送未成功',expired:'驗證碼已失效'}[m.status]||'處理中')+'</strong></p>').join('')+'</section>';const select=document.getElementById('group-pay-method');if(select&&g.paymentChoice){select.value=g.paymentChoice;select.disabled=true;}if(canClose)previewShipping();}
function money(label,n,large){return '<div class="money'+(large?' total':'')+'"><span>'+E(label)+'</span><span>'+M(n)+'</span></div>';}
function renderOrders(g){return (g.adminAdjusted?'<p class="notice warn">總單已由門市調整，以下保留團員原登記。分裝前請與好酪核對差異。</p>':'')+'<div class="table-wrap"><table class="group-order-table" role="table"><thead><tr><th>團員</th><th>訂購內容</th><th>應收／實收</th><th>待補／待退</th></tr></thead><tbody>'+g.orders.map(o=>'<tr><td>'+E(o.name)+'<small>'+E(o.phone)+(o.cancelled?'・已取消':'')+'</small></td><td class="items">'+E(o.items.map(i=>i.displayName+'×'+i.quantity).join('、'))+'<small>'+E(o.note||'')+'</small>'+(!o.cancelled?packingList(o.packingLines):'')+'</td><td data-label="應收／實收">'+M(o.amount)+'<form class="inline no-print" data-collect="'+o.id+'" data-revision="'+o.revision+'"><input name="received" type="number" step="1" min="0" value="'+o.received+'" aria-label="'+E(o.name)+'實際已收款"><button>記錄</button></form></td><td data-label="待補／待退">'+M(Math.max(0,o.amount-o.received))+'／'+M(Math.max(0,o.received-o.amount))+'</td></tr>').join('')+'</tbody></table></div>';}
function fulfillmentForm(g){const today=S.config.today;return '<form id="close-group"><label>取貨方式<select name="delivery"><option value="自取">門市自取</option><option value="宅配">本島冷藏宅配（杯數不限六的倍數）</option></select></label><label>付款安排日<input name="paymentDay" type="date" required min="'+today+'" value="'+today+'"></label><label>取貨／出貨日<input name="day" type="date" required min="'+addDay(today,2)+'"></label><small>門市自取為週二至週六 10:00–18:00，宅配於週二至週五出貨。至少 D+2，依品項備貨天數及開放日期為準。</small><label id="group-slot-label">門市取貨時段<select name="slot">'+Array.from({length:8},(_,i)=>'<option>'+String(i+10)+':00~'+String(i+11)+':00</option>').join('')+'</select></label><div class="fields"><label>收件人<input name="name" value="'+E(g.host.name)+'" required></label><label>收件手機<input name="phone" type="tel" value="'+E(g.host.phone)+'" required></label></div><label id="group-address-label" hidden>完整本島宅配地址<input name="address" maxlength="240"></label><div id="group-shipping-preview" class="notice">門市自取免運費。</div><label><input name="acknowledgeBalances" type="checkbox" required>已核對團員待補／待退金額，並了解由我負責向好酪支付總單。</label><label><input type="checkbox" required>了解結單後團員不能再修改，請好酪確認供貨與日期。</label><button class="wide">確認結單，送好酪核對</button></form>';}
async function route(){say('正在讀取…');try{if(!S.config)S.config=await api('groupConfig');let parts=location.hash.slice(1).split('/'),mode=parts[0];if(mode==='payment-return'){const pendingId=sessionStorage.getItem('hpGroupPayId');const access=saved().find(x=>x.kind==='host'&&x.id===pendingId)||saved().filter(x=>x.kind==='host').at(-1);if(access){location.hash='host/'+access.id+'/'+access.token;return;}}if(mode==='host'&&parts[1]&&parts[2]){S.token=parts[2];host((await api('groupHostView',{groupId:parts[1],hostToken:S.token})).group);}else if(mode==='member'&&parts[1]&&parts[2]){S.memberToken=parts[2];const r=await api('groupMemberView',{groupId:parts[1],memberToken:S.memberToken});member(r.group,r.order);}else if(mode==='public'&&parts[1]){S.memberToken=random();member((await api('groupPublic',{groupId:parts[1]})).group,null);}else home();say('');}catch(e){say(e.message);app.innerHTML='<section class="panel"><h1>暫時無法開啟團購</h1><p>'+E(e.message)+'</p><a href="group.html">返回團購專區</a><p>若已登記或付款，請保留原管理連結並聯絡好酪，避免重複送單。</p></section>';}}
app.addEventListener('input', event => {
    const input = event.target;
    if (input.matches('[data-product]')) {
        if (S.config.packingVersion === 1) renderMemberPacking();
        else document.querySelector('#member-total span').textContent = M(total(chosenMemberItems(input.form)));
    }
    if (input.matches('[data-pack-note]')) memberPacking.boxes[Number(input.dataset.packNote)].note = input.value;
    if (input.matches('[data-pack-draft-note]')) memberPacking.note = input.value;
    if (input.closest('#close-group')) previewShipping();
});

function previewShipping() {
    const form = document.getElementById('close-group');
    if (!form) return;
    const fields = form.elements;
    const shipping = fields.delivery.value === '宅配';
    document.getElementById('group-address-label').hidden = !shipping;
    fields.address.required = shipping;
    document.getElementById('group-slot-label').hidden = shipping;
    fields.slot.disabled = shipping;
    const quote = S.group.quote;
    const lead = Math.max(2, ...quote.items.map(item => S.group.products.find(product => product.id === item.id)?.leadDays || 1));
    fields.day.min = addDay(fields.paymentDay.value || S.config.today, lead);
    fields.day.max = addDay(S.config.today, 89);
    const date = fields.day.value;
    const day = new Date(date + 'T00:00:00Z').getUTCDay();
    const closed = date && (day < 2 || day > (shipping ? 5 : 6) ||
        (S.config.closed || []).some(entry => entry[0] === date && (entry[1] & (shipping ? 2 : 1))));
    fields.day.setCustomValidity(closed ? '所選日期未開放，請改選其他日期。' : '');
    const base = !quote.cups ? 0 : quote.cups <= 12 ? 130 : quote.cups <= 48 ? 170 : 210;
    const discount = quote.raw >= 2000 ? base : quote.raw >= 1200 ? Math.min(50, base) : 0;
    const amount = shipping ? base - discount : 0;
    const summary = shipping ? '宅配 ' + quote.cups + ' 杯，基本運費 ' + M(base) + '，運費折抵 ' + M(discount) + '，運費實付 ' + M(amount) + '。' : '門市自取免運費。';
    document.getElementById('group-shipping-preview').textContent = summary +
        ' 向好酪應付 ' + M(quote.goods + amount) + '。' + (closed ? ' 所選日期未開放。' : '');
}

app.addEventListener('change', event => {if (event.target.closest('#close-group')) previewShipping();});
app.addEventListener('submit',event=>{event.preventDefault();const form=event.target;if(!form.reportValidity())return;task(async()=>{let f=createBody(form);if(form.id==='create'){const token=localStorage.getItem('hpGroupPendingHostToken')||random();localStorage.setItem('hpGroupPendingHostToken',token);const r=await api('groupCreate',{...f,hostToken:token,notify:form.notify.checked});remember('host',r.group.id,token,r.group.title);localStorage.removeItem('hpGroupPendingHostToken');location.hash='host/'+r.group.id+'/'+token;}else if(form.id==='verify'){const r=await api('groupVerifyHost',{groupId:S.group.id,hostToken:S.token,code:f.code});host(r.group);}else if (form.id === 'member-form') {
    const items = chosenMemberItems(form).map(({id, quantity}) => ({id, quantity}));
    if (!items.length) throw Error('請至少選購一項商品');
    if (memberPacking.draft.length) throw Error('請先完成本盒，或清空本盒再儲存登記');
    const packing = HelloGroupPacking.validate(items, memberPacking.boxes);
    const current = JSON.stringify([f, items, packing]);
    if (form.dataset.lastPayload !== current) form.dataset.requestId = random();
    form.dataset.lastPayload = current;
    remember('member', S.group.id, S.memberToken, S.group.title);
    const result = await api('groupSaveMember', {...f, groupId: S.group.id, memberToken: S.memberToken,
        baseRevision: S.order?.revision || 0, items, packing, requestId: form.dataset.requestId});
    memberSuccess(result);
}else if(form.dataset.collect){host((await api('groupCollect',{groupId:S.group.id,hostToken:S.token,orderId:form.dataset.collect,baseRevision:Number(form.dataset.revision),received:Number(f.received)})).group);}else if(form.id==='close-group'){host((await api('groupClose',{groupId:S.group.id,hostToken:S.token,baseRevision:S.group.revision,fulfillment:f,acknowledgeBalances:form.acknowledgeBalances.checked})).group);}});});
app.addEventListener('click',event=>{const button=event.target.closest('button');if(!button)return;if(button.dataset.packAction){event.preventDefault();try{changePacking(button);say('');}catch(error){say(error.message);}return;}if(button.dataset.copy){navigator.clipboard.writeText(button.dataset.copy).then(()=>say('連結已複製')).catch(()=>say('請選取上方連結後複製'));return;}if(button.hasAttribute('data-print')){window.print();return;}if(button.hasAttribute('data-refresh')){route();return;}if(button.hasAttribute('data-resend')){task(async()=>{const response=await api('groupResendCode',{groupId:S.group.id,hostToken:S.token});return response.mailStatus==='sent'?'驗證信已寄出，請查看信箱。':'驗證信暫未寄出，請稍後重新同步或寄送。';});return;}if(button.hasAttribute('data-cancel')){if(!confirm('確定取消自己的這筆登記？已付款請向團主確認退款。'))return;task(async()=>memberSuccess(await api('groupCancelMember',{groupId:S.group.id,memberToken:S.memberToken,baseRevision:S.order.revision,requestId:random()})));return;}if(button.hasAttribute('data-pay'))task(async()=>{sessionStorage.setItem('hpGroupPayId',S.group.id);const method=document.getElementById('group-pay-method').value,r=await api('groupPayment',{groupId:S.group.id,hostToken:S.token,paymentMethod:method});if(r.paid){await route();return;}if(r.linePay){document.getElementById('group-pay-method').disabled=true;app.insertAdjacentHTML('afterbegin','<section class="panel"><h2>LINE Pay付款 '+M(r.finalTotal)+'</h2><p>請核對金額後付款，再聯絡好酪核款。</p><a class="button" href="https://qrcodepay.line.me/qr/payment/IfptidsAV8xmFSsDt3hTOWf6Otwr6TA10i3P1REVpFRrJLhS5KeOxPoyflT4zplF" target="_blank" rel="noopener">開啟LINE Pay</a></section>');return;}if(r.atmInfo){app.insertAdjacentHTML('afterbegin','<section class="panel"><h2>原訂單轉帳資料</h2><p>銀行 '+E(r.atmInfo.bankCode)+'／帳號 '+E(r.atmInfo.account)+'</p><p>請依付款安排日完成轉帳。'+M(r.finalTotal)+'</p></section>');return;}if(!r.ecpayParams||Number(r.ecpayParams.TotalAmount)!==r.finalTotal||r.ecpayParams.MerchantTradeNo.slice(2,16)!==r.orderId)throw Error('付款資料不一致，請聯絡好酪');const form=document.createElement('form');form.action='https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5';form.method='POST';Object.entries(r.ecpayParams).forEach(([k,v])=>{const input=document.createElement('input');input.type='hidden';input.name=k;input.value=String(v);form.appendChild(input);});document.body.appendChild(form);HTMLFormElement.prototype.submit.call(form);});});
window.addEventListener('hashchange',route);route();
