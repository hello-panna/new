/* 版本切換由已登入管理員設定；載入失敗時一般購物流程仍可使用。 */
(function(){'use strict';
 async function refresh(){try{const r=await sendOrderServiceRequest({action:'groupConfig'});if(!r.success||!r.release)return;const state=r.release;if(state.release==='pre-group-20261129'&&!location.pathname.includes('/versions/')){location.replace('/versions/pre-group-20261129/index.html'+location.search+location.hash);return;}const nav=document.querySelector('.hp-header-links');if(!nav)return;let link=document.getElementById('hp-group-entry');if(!state.groupEnabled){link?.remove();return;}if(!link){link=document.createElement('a');link.id='hp-group-entry';link.className='hp-link-btn';link.href='group.html';link.textContent='團購專區';nav.prepend(link);}}catch(e){/* 保留一般下單；團購入口不在設定不明時開放。 */}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refresh,{once:true});else refresh();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
})();
