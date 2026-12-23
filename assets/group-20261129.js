'use strict';
const app=document.getElementById('group-app'),status=document.getElementById('group-status');
const S={config:null,group:null,order:null,busy:false,token:'',memberToken:'',mode:'home'};
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),M=n=>'NT$ '+Number(n||0).toLocaleString('zh-TW');
const random=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join('');
const addDay=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const cakeOffer=items=>HelloPannaPricing.cakeOffer(items);
const cupItems=items=>items.filter(item=>item.category!=='cake');
const total=items=>items.reduce((sum,i)=>sum+i.quantity*i.price,0)-cakeOffer(items).discount;
function quantityText(cups,cakes) {
  return [cups ? cups+' 杯' : '', cakes ? cakes+' 片' : ''].filter(Boolean).join('、') || '0 件';
}
function cakeDiscountLine(offer) {
  return offer.discount ? '<div class="money"><span>戚風蛋糕任選 3 片 100 元</span><span>−'+M(offer.discount)+'</span></div>' : '';
}
const publicLink=id=>location.origin+'/group.html#public/'+id;
const hostLink=(id,token)=>location.origin+'/group.html#host/'+id+'/'+token;
const memberLink=(id,token)=>location.origin+'/group.html#member/'+id+'/'+token;
function saved(){try{return JSON.parse(localStorage.getItem('hpGroupAccessV1')||'[]');}catch(e){return [];}}
function remember(kind,id,token,title){let list=saved().filter(x=>!(x.kind===kind&&x.id===id));list.push({kind,id,token,title});localStorage.setItem('hpGroupAccessV1',JSON.stringify(list));}
function say(text){
    status.textContent = text;
    const message = document.querySelector('#gp-member-cart-dialog[open] #gp-member-cart-status');
    if (message) message.textContent = text;
}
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
function home(){S.mode='home';app.innerHTML='<section class="hero"><p class="eyebrow">HELLO・LET’S SHARE</p><h1>把喜歡的好酪，<br>一起帶回去。</h1><p>奶酪、烤布丁與戚風蛋糕，可自由選口味。團員自行登記，再交給團主統一安排。</p></section>'+deliveryDetails()+'<div class="layout"><section class="panel"><h2>申請成為團主</h2><p>杯裝甜點 24 杯起成團，每滿 12 杯贈一只保冷袋。純戚風蛋糕任選 6 片起成團，混單的杯數、片數分開計算。可選門市自取或本島冷藏宅配。</p>'+(S.config.release.groupEnabled&&S.config.emailAvailable!==false?'<form id="create"><div class="fields"><label>團購名稱<input name="title" maxlength="80" required placeholder="例如：辦公室奶酪團"></label><label>團主姓名<input name="name" maxlength="80" required></label><label>手機<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="09xxxxxxxx"></label><label>Email<input name="email" type="email" autocomplete="email" required></label></div><label>團員登記截止時間（台灣時間）<input name="cutoff" type="datetime-local" required max="'+addDay(S.config.today,30)+'T23:59" min="'+S.config.today+'T00:00"></label><small>建團起30天內，確定後不能往後延期。</small><label><input type="checkbox" name="notify" checked>團員新增、修改或取消時寄Email通知我</label><label><input type="checkbox" required>了解團員只向團主付款，由團主結單後向好酪付款。</label><button class="wide">申請並驗證Email</button></form>':'<div class="notice">'+(S.config.release.groupEnabled?'暫時無法寄送驗證信。請稍後再試或聯絡好酪。':'目前未開放新團購。已建立的團購仍可從原管理連結查看。')+'</div>')+'</section><aside class="panel"><h2>我的管理連結</h2><p class="subtle">此裝置保存的團購。跨裝置請使用您保存的私人連結。</p>'+saved().map(x=>'<p><a href="#'+x.kind+'/'+E(x.id)+'/'+E(x.token)+'">'+E(x.title)+'・'+(x.kind==='host'?'團主':'我的登記')+'</a></p>').join('')+'<h3>怎麼開始？</h3><p>申請並完成信箱驗證 → 好酪確認 → 分享團員連結 → 結單前選配送 → 好酪確認供貨 → 團主付款。</p></aside></div>';}
function createBody(form){const f=new FormData(form);return Object.fromEntries(f);}
function itemCards(g,order){return g.products.map(p=>{const qty=order?.items.find(i=>i.id===p.id)?.quantity||0;return '<article class="product"><div class="media">'+p.images.map(image=>'<img loading="lazy" src="'+E(image.split('/').map(encodeURIComponent).join('/'))+'" alt="'+E(p.title)+'">').join('')+'</div><div class="copy"><h3>'+E(p.title)+'</h3><strong>'+M(p.price)+'／杯</strong><p class="subtle">'+E(p.subtitle||'')+'</p><details><summary>口味與成分</summary><p>'+E(p.description||'')+'</p><p>成分：'+E(p.ingredients||'')+'</p>'+(p.netWeight?'<p>淨重：'+E(p.netWeight)+'</p>':'')+'</details><label>訂購杯數<input type="number" name="qty-'+p.id+'" data-product="'+p.id+'" min="0" step="1" value="'+qty+'" inputmode="numeric"></label>'+(p.minimumQuantity>1?'<small>本品項每筆至少'+p.minimumQuantity+'杯</small>':'')+'</div></article>';}).join('');}
const groupCart = {quantities: new Map(), boxes: [], category: 'all'};

function memberItems() {
    return S.group.products.filter(product => groupCart.quantities.has(product.id)).map(product =>
        ({...product, quantity: groupCart.quantities.get(product.id), displayName: product.title || product.name}));
}

function memberPhotoPath(path) {
    return E(String(path).split('/').map(encodeURIComponent).join('/'));
}

function memberQuantityLimit(product) {
    if (!product.salePaused) return undefined;
    return !S.order?.cancelled ? (S.order?.items.find(item => item.id === product.id)?.quantity || 0) : 0;
}

function memberProductButton(product) {
    const title = product.title || product.name;
    const quantity = groupCart.quantities.get(product.id);
    if (quantity) return (product.salePaused ? '<small>停售</small>' : '') +
        HelloPannaOrderSelection.quantity(product.id, quantity, title, memberQuantityLimit(product));
    if (product.salePaused) return '<button class="wide" type="button" disabled>停售</button>';
    const minimum = product.minimumQuantity || 1;
    return `<button class="wide" type="button" data-member-add="${product.id}" aria-label="加入${E(title)}購物車">＋ ${minimum > 1 ? '加入 ' + minimum + (product.category==='cake'?' 片':' 杯') : '加入購物車'}</button>`;
}

function memberMenu() {
    const catalog = document.getElementById('gp-member-catalog');
    if (!catalog) return;
    const products = S.group.products.filter(product => groupCart.category === 'all' || groupCart.category === product.category ||
        (groupCart.category === 'popular' && HelloPannaOrderSelection.rank(product.id)));
    catalog.innerHTML = products.map(product => {
        const title = product.title || product.name;
        const rank = HelloPannaOrderSelection.rank(product.id);
        const photos = (product.images || []).map(path => `<img loading="lazy" decoding="async" src="${memberPhotoPath(path)}" alt="${E(title)}">`);
        return `<article class="product gp-member-product">
          <div class="gp-member-photo"><div class="media">${photos.join('')}</div>${rank ? `<span class="gp-ranking">${rank}</span>` : ''}</div>
          <div class="copy"><h3>${E(title)}</h3><strong>${M(product.price)}／${product.category === 'cake' ? '片' : '杯'}</strong>
          ${product.category==='cake' ? '<small>任選 3 片 100 元，每筆團購可混搭 6 片的倍數。</small>' : ''}
          ${product.subtitle ? `<small>${E(product.subtitle)}</small>` : ''}
          <details><summary>口味介紹・完整成分</summary>${product.description ? `<p>${E(product.description)}</p>` : ''}
            ${product.ingredients ? `<p>成分 ${E(product.ingredients)}</p>` : ''}${product.netWeight ? `<p>淨重 ${E(product.netWeight)}</p>` : ''}
            ${product.id === 9 ? '<p>含蘭姆酒，未滿 18 歲請勿購買。</p>' : ''}</details>
          <div data-member-tile="${product.id}">${memberProductButton(product)}</div></div>
        </article>`;
    }).join('');
}

function memberShopPage(order) {
    return `<form id="member-form">
      <section id="gp-member-shop">
        <figure class="gp-gift-example">
          <img src="assets/gifts-20261123/gift-hero-560.webp" alt="Hello 好酪六杯冷藏禮盒實拍，白盒透明視窗可看到杯裝奶酪" width="560" height="747" decoding="async">
          <figcaption><h2>六杯盒裝範例</h2><p>每盒 6 杯，奶酪與烤布丁可混搭。把口味加入購物車後，點「自訂每盒口味」。</p><a href="gifts.html#gift-photos" target="_blank" rel="noopener">看更多盒裝實拍</a></figcaption>
        </figure>
        <div class="gp-member-categories" role="group" aria-label="商品分類">
          ${[['all','全部'],['popular','人氣'],['panna','鮮奶酪'],['pudding','烤布丁'],...(S.group.products.some(p=>p.category==='cake')?[['cake','戚風蛋糕']]:[])].map(([key,label]) =>
              `<button type="button" class="secondary" data-member-category="${key}" aria-pressed="${key === 'all'}">${label}</button>`).join('')}
        </div>
        <div id="gp-member-catalog" class="grid"></div>
      </section>
      <section id="gp-member-contact" class="panel" hidden>
        <h2 tabindex="-1">確認訂購內容與資料</h2>
        <div id="gp-member-review"></div>
        <div class="actions gp-review-actions">
          <button type="button" class="secondary" data-member-back>返回選購</button><button type="button" class="secondary" data-member-cart>修改購物車</button>
        </div>
        <div class="fields"><label>姓名<input name="name" value="${E(order?.name || '')}" maxlength="80" autocomplete="name" required></label>
          <label>手機<input name="phone" value="${E(order?.phone || '')}" type="tel" inputmode="tel" autocomplete="tel" required></label></div>
        <label for="gp-member-email">Email（選填）<input id="gp-member-email" name="email" type="email" value="${E(order?.email || '')}" maxlength="254" autocomplete="email" aria-describedby="gp-member-email-help"></label>
        <small id="gp-member-email-help">填寫後可收到登記完成信與修改確認信。</small>
        <label>團員備註<textarea name="note" maxlength="800">${E(order?.note || '')}</textarea></label>
        <label><input type="checkbox" required>同意將本次姓名、手機及訂購資料提供給團主，以安排收款與取貨。</label>
        <div class="actions"><button>儲存登記</button>${order && !order.cancelled ? '<button type="button" class="danger" data-cancel>取消本筆登記</button>' : ''}</div>
        <small>請向團主付款，配送與保冷袋由團主統一安排。</small>
      </section>
    </form>
    <div id="gp-member-bar" class="gp-member-bar no-print" aria-label="購物車摘要">
      <button class="secondary" type="button" data-member-cart id="gp-member-open-cart" aria-label="查看購物車"><span id="gp-member-total"></span><small>查看購物車</small></button>
      <button type="button" data-member-cart id="gp-member-next">查看明細</button>
    </div>
    <dialog id="gp-member-cart-dialog" class="gp-member-cart-dialog" aria-label="團購購物車">
      <div class="hp-shared-dialog-head"><h2>這次選好的品項</h2><button type="button" class="secondary" data-member-close-cart aria-label="關閉購物車">×</button></div>
      <div id="gp-member-cart-lines"></div>
      <p id="gp-member-cart-status" class="packing-error" role="status"></p>
      <div class="gp-member-cart-actions"><button type="button" class="secondary" data-member-close-cart>繼續選購</button><button type="button" data-member-confirm-cart>填寫團員資料</button></div>
    </dialog>`;
}

function updateMemberReview(items) {
    const review = document.getElementById('gp-member-review');
    const cups = cupItems(items).reduce((sum, item) => sum + item.quantity, 0);
    const offer = cakeOffer(items);
    const packing = items.length && S.config.packingVersion === 1 ? HelloGroupPacking.lines(cupItems(items), groupCart.boxes) : [];
    review.innerHTML = items.map(item => `<div class="money"><span>${E(item.displayName)} × ${item.quantity}</span><span>${M(item.price * item.quantity)}</span></div>`).join('') +
        (packing.length ? `<details class="gp-review-packing"><summary>${groupCart.boxes.length ? '檢視自訂裝盒' : '包裝由好酪安排'}</summary>${packingList(packing)}</details>` : '') +
        cakeDiscountLine(offer) + `<div class="money total"><span>${quantityText(cups,offer.quantity)}・付給團主</span><span>${M(total(items))}</span></div>`;
}

function updateMemberCart() {
    const items = memberItems();
    const cups = cupItems(items).reduce((sum, item) => sum + item.quantity, 0);
    const offer = cakeOffer(items);
    const value = total(items);
    document.getElementById('gp-member-total').textContent = `${quantityText(cups,offer.quantity)} ・ ${M(value)}`;
    document.getElementById('gp-member-next').disabled = !items.length;
    const dialog = document.getElementById('gp-member-cart-dialog');
    dialog.querySelector('[data-member-confirm-cart]').disabled = !items.length;
    dialog.querySelector('#gp-member-cart-lines').innerHTML = items.length ?
        items.map(item => HelloPannaOrderSelection.cartLine({
            image: `<img src="${memberPhotoPath(item.images?.[0] || 'logo.jpg')}" alt="${E(item.displayName)}" width="50" height="50">`,
            title: item.displayName, unit: item.category==='cake'?'片':'杯', price: item.price, subtotal: M(item.quantity * item.price),
            control: HelloPannaOrderSelection.quantity(item.id, item.quantity, item.displayName, memberQuantityLimit(item))
        })).join('') + (cups >= 6 && S.config.packingVersion === 1 ? `<section class="gp-cart-packing"><div><strong>裝盒方式</strong><small id="gp-member-box-caption">${groupCart.boxes.length ? '已自訂 ' + groupCart.boxes.length + ' 盒' : '由好酪安排'}</small></div><button type="button" class="secondary" data-member-packing>自訂每盒口味</button></section>` : '') +
        cakeDiscountLine(offer) + `<div class="money total"><span>付給團主</span><span>${M(value)}</span></div>` : '<p>購物車還空著，先挑喜歡的口味吧。</p>';
    updateMemberReview(items);
}

function setMemberQuantity(id, value, typing, control) {
    const quantity = Number(value);
    const product = S.group.products.find(item => item.id === id);
    const previous = groupCart.quantities.get(id) || 0;
    const input = control?.querySelector('input');
    if (!product || !Number.isSafeInteger(quantity) || quantity < 0 || !Number.isSafeInteger(quantity * product.price)) {
        say('請輸入有效數量');
        if (input) input.value = previous;
        return;
    }
    if (product.salePaused && quantity > memberQuantityLimit(product)) {
        say('「' + (product.title || product.name) + '」目前已停售。');
        if (input) input.value = previous;
        return;
    }
    if (quantity === previous) return;
    const restoreFocus = typing && quantity && input === document.activeElement;
    const scope = control?.closest('#gp-member-cart-dialog') ? '#gp-member-cart-lines' : '#gp-member-catalog';
    if (quantity) groupCart.quantities.set(id, quantity);
    else groupCart.quantities.delete(id);
    const reconciled = HelloPannaOrderSelection.keepBoxes(cupItems(memberItems()), groupCart.boxes);
    groupCart.boxes = reconciled.boxes;
    changeMemberProductButton(product);
    updateMemberCart();
    if (restoreFocus) app.querySelector(`${scope} [data-cart-key="${id}"] input`)?.focus({preventScroll:true});
    say(reconciled.removed ? '杯數變動後，已退回 ' + reconciled.removed + ' 盒。其他盒裝已保留。' : '');
}

function changeMemberProductButton(product) {
    const tile = app.querySelector(`[data-member-tile="${product.id}"]`);
    if (tile) tile.innerHTML = memberProductButton(product);
}

function showMemberContact() {
    const items = memberItems();
    const issue = HelloPannaPricing.fulfillmentIssue('團購',0,cakeOffer(items).quantity);
    if (issue) { document.getElementById('gp-member-cart-status').textContent = issue; return; }
    if (!items.length) throw Error('請至少選購一項商品');
    const shortfall = items.find(item => item.quantity < item.minimumQuantity);
    if (shortfall) throw Error(shortfall.displayName + '至少訂購 ' + shortfall.minimumQuantity + (shortfall.category==='cake'?' 片':' 杯'));
    document.getElementById('gp-member-cart-dialog').close();
    document.getElementById('gp-member-shop').hidden = true;
    document.getElementById('gp-member-bar').hidden = true;
    const contact = document.getElementById('gp-member-contact');
    contact.hidden = false;
    contact.querySelector('h2').focus();
    contact.scrollIntoView({block:'start'});
}

function memberCartAction(button) {
    const dialog = document.getElementById('gp-member-cart-dialog');
    if (!dialog) return false;
    if (button.hasAttribute('data-member-cart')) {
        updateMemberCart();
        dialog.showModal();
    } else if (button.hasAttribute('data-member-close-cart')) dialog.close();
    else if (button.hasAttribute('data-member-confirm-cart')) showMemberContact();
    else if (button.hasAttribute('data-member-back')) {
        document.getElementById('gp-member-contact').hidden = true;
        document.getElementById('gp-member-shop').hidden = false;
        document.getElementById('gp-member-bar').hidden = false;
        document.getElementById('gp-member-open-cart').focus();
    } else if (button.dataset.memberAdd) {
        const product = S.group.products.find(item => item.id === Number(button.dataset.memberAdd));
        if (product) setMemberQuantity(product.id, product.minimumQuantity || 1);
    } else if (button.dataset.memberCategory) {
        groupCart.category = button.dataset.memberCategory;
        app.querySelectorAll('[data-member-category]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
        memberMenu();
    } else if (button.hasAttribute('data-member-packing')) {
        HelloPannaOrderSelection.openPacking({items:cupItems(memberItems()), boxes:groupCart.boxes, update(boxes) {
            groupCart.boxes = boxes.slice();
            document.getElementById('gp-member-box-caption').textContent = boxes.length ? '已自訂 ' + boxes.length + ' 盒' : '由好酪安排';
            updateMemberReview(memberItems());
        }});
    } else return false;
    return true;
}

function setupMemberCart(order) {
    groupCart.quantities = new Map((order?.items || []).map(item => [item.id, item.quantity]));
    groupCart.boxes = order?.packing || [];
    groupCart.category = 'all';
    memberMenu();
    updateMemberCart();
}

function packingList(lines) {
    return lines?.length ? `<ul class="packing-lines">${lines.map(line => `<li>${E(line)}</li>`).join('')}</ul>` : '';
}

function member(group, order) {
    S.mode = 'member';
    S.group = group;
    S.order = order || null;
    const open = group.status === 'open' && Date.now() < group.cutoffAt && (group.registrationEnabled || !!order);
    const status = open ? '截止或團主結單前，可以使用自己的管理連結修改或取消。' : '目前已停止登記與修改。';
    const previous = order ? `<section class="panel"><h2>我的登記</h2>
      <p>${E(order.items.map(item => item.displayName + ' × ' + item.quantity).join('、'))}</p>
      <p>商品金額 ${M(order.amount)}</p>${order.cancelled ? '' : packingList(order.packingLines)}
      <p>${order.cancelled ? '已取消，退款請聯絡團主。' : '請向團主確認付款與取貨。'}</p></section>` : '';
    app.innerHTML = `<section class="hero"><p class="eyebrow">HELLO 好酪・一起開團</p><h1>${E(group.title)}</h1>
      <p>截止 ${E(group.cutoff.replace('T', ' '))}（台灣時間）</p>
      <p class="notice">請向團主付款，取貨與配送由團主統一安排。${status}</p></section>` + (open ? memberShopPage(order) : previous);
    if (open) setupMemberCart(order);
}
function memberSuccess(result) {
    const title = result.cancelled ? '已取消本筆登記' : result.revision > 1 ? '修改已儲存' : '謝謝，登記已完成';
    const mail = {sent:'確認信已寄送到您填寫的 Email。', pending:'確認信等待寄送。', failed:'確認信等待重試。',
        unavailable:'這次確認信暫未寄出。', undelivered:'這次確認信未能寄出。'}[result.memberMailStatus] || '';
    app.innerHTML = `<section class="panel"><h1>${title}</h1><p>編號 ${E(result.orderId)}</p><p>本次商品金額 ${M(result.amount)}</p>
      <p>請向團主付款或確認退補差額。</p>${mail ? `<p class="notice">${mail}</p>` : ''}
      ${linkField('請保存自己的團員管理連結', memberLink(S.group.id, S.memberToken))}
      <div class="actions"><button type="button" class="secondary" data-member-view>查看／修改我的登記</button></div></section>`;
}
function pendingSupply(group) {
    if (group.status !== 'closed' || !group.orderId || group.paymentApproved || group.payment?.paid || group.payment?.canceled) return '';
    const text = '您好，團購「' + group.title + '」已結單。總單編號 ' + group.orderId + '，請協助確認供貨，謝謝。';
    return `<section class="notice gp-pending-notice no-print"><h2>已結單，等待好酪確認供貨</h2>
      <p>總單編號 ${E(group.orderId)}。若要用 LINE 聯絡，可複製下方通知內容。</p>
      <div class="actions"><a class="button" href="https://lin.ee/UHEkfgW" target="_blank" rel="noopener">用 LINE 通知好酪已結單</a>
      <button type="button" class="secondary" data-copy="${E(text)}" data-copy-result="通知內容已複製">複製通知內容</button></div></section>`;
}
function host(g){S.group=g;S.mode='host';remember('host',g.id,S.token,g.title);let q=g.quote,canClose=g.status==='open';app.innerHTML='<section class="hero"><p class="eyebrow">PRIVATE・團主工作台</p><h1>'+E(g.title)+'</h1><p>團購 '+E(g.id)+'・截止 '+E(g.cutoff.replace('T',' '))+'（台灣時間，不可延期）</p><div class="actions"><button class="secondary" data-refresh>重新同步</button><button class="secondary" data-print>列印團員分裝表</button></div></section>'+pendingSupply(g)+(g.status==='verify_email'?'<section class="panel"><h2>驗證團主Email</h2><p>驗證信寄送至 '+E(g.host.email)+'。請在收到後輸入，驗證碼自發出起10分鐘內有效。</p><form id="verify"><label>六碼驗證碼<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><button>完成驗證</button><button type="button" class="secondary" data-resend>重新寄送</button></form></section>':g.status==='pending'?'<div class="notice">已完成信箱驗證，等待好酪核准開團。核准後才能分享團員登記連結。</div>':'')+'<div class="layout"><section><div class="panel no-print"><h2>團員專用連結</h2>'+linkField('只分享這個連結給團員',publicLink(g.id))+'<small>請勿分享瀏覽器網址或下方團主管理連結。</small><details><summary>保存團主管理連結</summary>'+linkField('私人管理連結',hostLink(g.id,S.token))+'</details></div><section class="panel"><h2>團員登記與收款</h2><p>'+quantityText(q.cups,q.cakes)+'・整團保冷袋 '+q.freeBags+' 只</p>'+renderOrders(g)+'</section></section><aside><section class="panel no-print"><h2>團主付款試算</h2>'+money('團員商品合計',q.raw)+(q.cakeDiscount?money('戚風蛋糕任選 3 片 100 元',-q.cakeDiscount):'')+money('杯裝甜點團主折扣（'+q.rate+'%）',-(q.discount-(q.cakeDiscount||0)))+money('運費',q.shipping)+money('向好酪應付',q.total,true)+'<small>24～100杯商品款折5%，101杯以上折6%。運費依折扣前商品款計算，結單後以好酪總單為準。</small></section>'+(canClose?'<section class="panel no-print"><h2>結單與配送安排</h2><p>先選付款安排日，再選開放的取貨或出貨日期。</p>'+fulfillmentForm(g)+'</section>':g.orderId?'<section class="panel no-print"><h2>好酪總訂單 #'+E(g.orderId)+'</h2><p>'+E(g.payment?.summaryDate||g.fulfillment.day)+'・'+E(g.fulfillment.delivery)+'</p><p>付款安排日 '+E(g.fulfillment.paymentDay)+'</p><p>付款狀態：'+(g.payment?.paid?'已付款':g.paymentApproved?'可接續付款':'等待好酪確認供貨')+'</p>'+money('總單應付',g.payment?.total??q.total,true)+(g.paymentApproved&&!g.payment?.paid?'<label>付款方式<select id="group-pay-method"><option value="Credit">信用卡</option><option value="ApplePay">Apple Pay</option><option value="ATM">ATM轉帳</option><option value="TWQR">TWQR 行動支付</option><option value="LinePay">LINE Pay（人工核款）</option></select></label><small class="payment-method-help">Apple Pay 依綠界付款頁支援的裝置與付款設定。請先選定付款方式再接續付款。</small><button data-pay class="wide">接續這張總單付款</button>':'')+'<small>付款完成仍以好酪或金流核對結果為準，返回網站不代表付款成功。逾付款安排日請先聯絡好酪改期。</small></section>':'')+'</aside></div><section class="panel no-print"><h2>團員異動Email</h2><p>寄送到 '+E(g.host.email)+'；'+(g.notify?'已啟用新增、修改與取消通知。':'本團未啟用團員異動通知。')+'</p>'+g.mail.slice(-12).reverse().map(m=>'<p>'+E(m.subject)+' <strong>'+({sent:'已寄出',pending:'待寄送',failed:'等待重試',undelivered:'寄送未成功',expired:'驗證碼已失效'}[m.status]||'處理中')+'</strong></p>').join('')+'</section>';const select=document.getElementById('group-pay-method');if(select&&g.paymentChoice){select.value=g.paymentChoice;select.disabled=true;}if(canClose)previewShipping();}
function money(label,n,large){return '<div class="money'+(large?' total':'')+'"><span>'+E(label)+'</span><span>'+M(n)+'</span></div>';}
function renderOrders(g){return (g.adminAdjusted?'<p class="notice warn">總單已由門市調整，以下保留團員原登記。分裝前請與好酪核對差異。</p>':'')+'<div class="table-wrap"><table class="group-order-table" role="table"><thead><tr><th>團員</th><th>訂購內容</th><th>應收／實收</th><th>待補／待退</th></tr></thead><tbody>'+g.orders.map(o=>'<tr><td>'+E(o.name)+'<small>'+E(o.phone)+(o.cancelled?'・已取消':'')+'</small></td><td class="items">'+E(o.items.map(i=>i.displayName+'×'+i.quantity).join('、'))+'<small>'+E(o.note||'')+'</small>'+(!o.cancelled?packingList(o.packingLines):'')+'</td><td data-label="應收／實收">'+M(o.amount)+'<form class="inline no-print" data-collect="'+o.id+'" data-revision="'+o.revision+'"><input name="received" type="number" step="1" min="0" value="'+o.received+'" aria-label="'+E(o.name)+'實際已收款"><button>記錄</button></form></td><td data-label="待補／待退">'+M(Math.max(0,o.amount-o.received))+'／'+M(Math.max(0,o.received-o.amount))+'</td></tr>').join('')+'</tbody></table></div>';}
function fulfillmentForm(g){const today=S.config.today;return '<form id="close-group"><label>取貨方式<select name="delivery"><option value="自取">門市自取</option><option value="宅配">本島冷藏宅配（杯數不限六的倍數）</option></select></label><p id="group-fulfillment-notice" class="notice warn" role="status" hidden></p><label>付款安排日<input name="paymentDay" type="date" required min="'+today+'" value="'+today+'"></label><label>取貨／出貨日<input name="day" type="date" required min="'+addDay(today,2)+'"></label><small>門市自取為週二至週六 10:00–18:00，宅配於週二至週五出貨。至少 D+2，依品項備貨天數及開放日期為準。</small><label id="group-slot-label">門市取貨時段<select name="slot">'+Array.from({length:8},(_,i)=>'<option>'+String(i+10)+':00~'+String(i+11)+':00</option>').join('')+'</select></label><div class="fields"><label>收件人<input name="name" value="'+E(g.host.name)+'" required></label><label>收件手機<input name="phone" type="tel" value="'+E(g.host.phone)+'" required></label></div><label id="group-address-label" hidden>完整本島宅配地址<input name="address" maxlength="240"></label><div id="group-shipping-preview" class="notice">門市自取免運費。</div><label><input name="acknowledgeBalances" type="checkbox" required>已核對團員待補／待退金額，並了解由我負責向好酪支付總單。</label><label><input type="checkbox" required>了解結單後團員不能再修改，請好酪確認供貨與日期。</label><button class="wide">確認結單，送好酪核對</button></form>';}
async function route(){say('正在讀取…');try{if(!S.config)S.config=await api('groupConfig');let parts=location.hash.slice(1).split('/'),mode=parts[0];if(mode==='payment-return'){const pendingId=sessionStorage.getItem('hpGroupPayId');const access=saved().find(x=>x.kind==='host'&&x.id===pendingId)||saved().filter(x=>x.kind==='host').at(-1);if(access){location.hash='host/'+access.id+'/'+access.token;return;}}if(mode==='host'&&parts[1]&&parts[2]){S.token=parts[2];host((await api('groupHostView',{groupId:parts[1],hostToken:S.token})).group);}else if(mode==='member'&&parts[1]&&parts[2]){S.memberToken=parts[2];const r=await api('groupMemberView',{groupId:parts[1],memberToken:S.memberToken});member(r.group,r.order);}else if(mode==='public'&&parts[1]){S.memberToken=random();member((await api('groupPublic',{groupId:parts[1]})).group,null);}else home();say('');}catch(e){say(e.message);app.innerHTML='<section class="panel"><h1>暫時無法開啟團購</h1><p>'+E(e.message)+'</p><a href="group.html">返回團購專區</a><p>若已登記或付款，請保留原管理連結並聯絡好酪，避免重複送單。</p></section>';}}
HelloPannaOrderSelection.bindQuantity(app, setMemberQuantity, true);
app.addEventListener('input', event => {if(event.target.closest('#close-group'))previewShipping();});

function previewShipping() {
    const form = document.getElementById('close-group');
    if (!form) return;
    const fields = form.elements;
    const issues = S.group.fulfillmentIssues || {};
    const options = [...fields.delivery.options];
    options.forEach(option => { option.disabled = Boolean(issues[option.value]); });
    const available = options.find(option => !option.disabled);
    if (issues[fields.delivery.value]) fields.delivery.value = available?.value || '';
    const notice = document.getElementById('group-fulfillment-notice');
    const messages = Object.values(issues).filter(Boolean);
    notice.textContent = messages.join(' ') + (!available ? '請先調整團員的登記內容。' : '');
    notice.hidden = messages.length === 0;
    form.querySelector('button.wide').disabled = !available;
    const preview = document.getElementById('group-shipping-preview');
    preview.hidden = !available;
    if (!available) return;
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
    const packed = quote.cups + (quote.cakes || 0);
    const base = !packed ? 0 : packed <= 12 ? 130 : packed <= 48 ? 170 : 210;
    const discount = quote.raw >= 2000 ? base : quote.raw >= 1200 ? Math.min(50, base) : 0;
    const amount = shipping ? base - discount : 0;
    const summary = shipping ? '宅配 ' + quantityText(quote.cups,quote.cakes) + '，基本運費 ' + M(base) + '，運費折抵 ' + M(discount) + '，運費實付 ' + M(amount) + '。' : '門市自取免運費。';
    preview.textContent = summary +
        ' 向好酪應付 ' + M(quote.goods + amount) + '。' + (closed ? ' 所選日期未開放。' : '');
}

app.addEventListener('change', event => {if (event.target.closest('#close-group')) previewShipping();});
app.addEventListener('submit',event=>{event.preventDefault();const form=event.target;if(form.id==='member-form'&&document.getElementById('gp-member-contact').hidden)return;if(!form.reportValidity())return;task(async()=>{let f=createBody(form);if(form.id==='create'){const token=localStorage.getItem('hpGroupPendingHostToken')||random();localStorage.setItem('hpGroupPendingHostToken',token);const r=await api('groupCreate',{...f,hostToken:token,notify:form.notify.checked});remember('host',r.group.id,token,r.group.title);localStorage.removeItem('hpGroupPendingHostToken');location.hash='host/'+r.group.id+'/'+token;}else if(form.id==='verify'){const r=await api('groupVerifyHost',{groupId:S.group.id,hostToken:S.token,code:f.code});host(r.group);}else if (form.id === 'member-form') {
    const selected = memberItems();
    const issue = HelloPannaPricing.fulfillmentIssue('團購',0,cakeOffer(selected).quantity);
    if (issue) throw Error(issue);
    const items = selected.map(({id, quantity}) => ({id, quantity}));
    if (!items.length) throw Error('請至少選購一項商品');
    const packing = HelloGroupPacking.validate(cupItems(selected), groupCart.boxes);
    const current = JSON.stringify([f, items, packing]);
    if (form.dataset.lastPayload !== current) form.dataset.requestId = random();
    form.dataset.lastPayload = current;
    remember('member', S.group.id, S.memberToken, S.group.title);
    const result = await api('groupSaveMember', {...f, groupId: S.group.id, memberToken: S.memberToken,
        baseRevision: S.order?.revision || 0, items, packing, requestId: form.dataset.requestId});
    memberSuccess(result);
}else if(form.dataset.collect){host((await api('groupCollect',{groupId:S.group.id,hostToken:S.token,orderId:form.dataset.collect,baseRevision:Number(form.dataset.revision),received:Number(f.received)})).group);}else if(form.id==='close-group'){host((await api('groupClose',{groupId:S.group.id,hostToken:S.token,baseRevision:S.group.revision,fulfillment:f,acknowledgeBalances:form.acknowledgeBalances.checked})).group);}});});
app.addEventListener('click',event=>{const button=event.target.closest('button');if(!button)return;try{if(memberCartAction(button))return;}catch(error){say(error.message);return;}if(button.dataset.copy){navigator.clipboard.writeText(button.dataset.copy).then(()=>say(button.dataset.copyResult||'連結已複製')).catch(()=>say('請選取上方連結後複製'));return;}if(button.hasAttribute('data-print')){window.print();return;}if(button.hasAttribute('data-member-view')){const hash='member/'+S.group.id+'/'+S.memberToken;if(location.hash.slice(1)===hash)route();else location.hash=hash;return;}if(button.hasAttribute('data-refresh')){route();return;}if(button.hasAttribute('data-resend')){task(async()=>{const response=await api('groupResendCode',{groupId:S.group.id,hostToken:S.token});return response.mailStatus==='sent'?'驗證信已寄出，請查看信箱。':'驗證信暫未寄出，請稍後重新同步或寄送。';});return;}if(button.hasAttribute('data-cancel')){if(!confirm('確定取消自己的這筆登記？已付款請向團主確認退款。'))return;task(async()=>memberSuccess(await api('groupCancelMember',{groupId:S.group.id,memberToken:S.memberToken,baseRevision:S.order.revision,requestId:random()})));return;}if(button.hasAttribute('data-pay'))task(async()=>{sessionStorage.setItem('hpGroupPayId',S.group.id);const method=document.getElementById('group-pay-method').value,r=await api('groupPayment',{groupId:S.group.id,hostToken:S.token,paymentMethod:method});if(r.paid){await route();return;}if(r.linePay){document.getElementById('group-pay-method').disabled=true;app.insertAdjacentHTML('afterbegin','<section class="panel"><h2>LINE Pay付款 '+M(r.finalTotal)+'</h2><p>請核對金額後付款，再聯絡好酪核款。</p><a class="button" href="https://qrcodepay.line.me/qr/payment/IfptidsAV8xmFSsDt3hTOWf6Otwr6TA10i3P1REVpFRrJLhS5KeOxPoyflT4zplF" target="_blank" rel="noopener">開啟LINE Pay</a></section>');return;}if(r.atmInfo){app.insertAdjacentHTML('afterbegin','<section class="panel"><h2>原訂單轉帳資料</h2><p>銀行 '+E(r.atmInfo.bankCode)+'／帳號 '+E(r.atmInfo.account)+'</p><p>請依付款安排日完成轉帳。'+M(r.finalTotal)+'</p></section>');return;}if(!r.ecpayParams||Number(r.ecpayParams.TotalAmount)!==r.finalTotal||r.ecpayParams.MerchantTradeNo.slice(2,16)!==r.orderId)throw Error('付款資料不一致，請聯絡好酪');const form=document.createElement('form');form.action='https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5';form.method='POST';Object.entries(r.ecpayParams).forEach(([k,v])=>{const input=document.createElement('input');input.type='hidden';input.name=k;input.value=String(v);form.appendChild(input);});document.body.appendChild(form);HTMLFormElement.prototype.submit.call(form);});});
window.addEventListener('hashchange',route);route();
