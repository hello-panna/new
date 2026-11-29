var HelloPannaOrderSelection = (function () {
    'use strict';
    const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
    const rank = id => ({1:'銷售第一', 2:'銷售第二', 7:'銷售第三'})[id] || '';

    function boxLabel(index) {
        let label = '';
        for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
            label = String.fromCharCode(65 + (n - 1) % 26) + label;
        }
        return label;
    }

    function quantity(key, count, title, max) {
        const name = escape(title);
        return `<div class="hp-qty hp-shared-qty" data-cart-key="${escape(key)}">
            <button type="button" data-cart-step="-1" aria-label="減少${name}" ${count <= 0 ? 'disabled' : ''}>−</button>
            <input type="number" min="0" ${max ? `max="${max}"` : ''} step="1" value="${count}" inputmode="numeric" aria-label="${name}數量">
            <button type="button" data-cart-step="1" aria-label="增加${name}" ${max && count >= max ? 'disabled' : ''}>＋</button>
        </div>`;
    }

    function bindQuantity(target, update, onInput) {
        target.addEventListener('click', event => {
            const button = event.target.closest('button[data-cart-step]');
            if (!button || button.disabled) return;
            const control = button.closest('[data-cart-key]');
            const key = Number(control.dataset.cartKey);
            const next = Number(control.querySelector('input').value) + Number(button.dataset.cartStep);
            update(key, next, false, control);
        });
        const edit = event => {
            const field = event.target;
            if (!field.matches?.('.hp-shared-qty input')) return;
            if (event.type === 'input' && field.value.trim() === '') return;
            const control = field.closest('[data-cart-key]');
            update(Number(control.dataset.cartKey), field.value, event.type === 'input', control);
        };
        target.addEventListener('change', edit);
        if (onInput) target.addEventListener('input', edit);
    }

    function cartLine({image, title, unit, price, subtotal, control}) {
        return `<div class="hp-cart-line">${image}<div><div class="hp-cart-name">${escape(title)}</div>
            <div class="hp-cart-extra">每${escape(unit)} ${escape(price)} 元</div>${control}</div>
            <div class="hp-cart-price">${escape(subtotal)}</div></div>`;
    }

    function keepBoxes(items, boxes) {
        const remaining = new Map();
        for (const item of items) remaining.set(item.id, (remaining.get(item.id) || 0) + item.quantity);
        const kept = boxes.filter(box => {
            const needed = new Map();
            for (const line of box.items) needed.set(line.id, (needed.get(line.id) || 0) + line.quantity);
            if ([...needed].some(([id, count]) => count > (remaining.get(id) || 0))) return false;
            for (const [id, count] of needed) remaining.set(id, remaining.get(id) - count);
            return true;
        });
        return {boxes: kept, remaining, removed: boxes.length - kept.length};
    }

    function openPacking({items, boxes, update, onClose}) {
        const model = HelloGroupPacking;
        const size = model.boxSize;
        const chosen = boxes.map(box => ({items: box.items.map(line => ({...line})), note: box.note || ''}));
        const names = new Map(items.map(item => [item.id, item.displayName || item.name]));
        const trigger = document.activeElement;
        const dialog = document.createElement('dialog');
        dialog.className = 'hp-shared-packing-dialog';
        dialog.setAttribute('aria-label', '自訂裝盒');
        const selectedCups = () => draft.reduce((sum, line) => sum + line.quantity, 0);
        let draft = [];
        let draftNote = '';

        function seal() {
            if (selectedCups() !== size) return;
            chosen.push({items: draft, note: draftNote.trim()});
            draft = [];
            draftNote = '';
        }
        function fill(itemsLeft) {
            let need = size - selectedCups();
            for (const [id, count] of itemsLeft) {
                if (!need) break;
                const take = Math.min(count, need);
                if (take <= 0) continue;
                const line = draft.find(product => product.id === id);
                if (line) line.quantity += take;
                else draft.push({id, quantity: take});
                itemsLeft.set(id, count - take);
                need -= take;
            }
            seal();
        }
        function render(focus) {
            const remaining = model.remaining(items, [...chosen, {items: draft}]);
            const cupCount = selectedCups();
            const loose = [...remaining.values()].reduce((sum, count) => sum + count, 0);
            const hasFullBox = cupCount + loose >= size;
            const dots = draft.flatMap(line => Array(line.quantity).fill(names.get(line.id)));
            dialog.innerHTML = `<div class="hp-shared-dialog-head"><h2>自訂裝盒</h2><button type="button" class="secondary" data-box-action="close" aria-label="關閉自訂裝盒">×</button></div>
              <p>每盒 ${size} 杯，可混搭奶酪與烤布丁。尚未封裝的杯數由好酪安排。</p>
              <p role="status">已完成 ${chosen.length} 盒，還有 ${loose + cupCount} 杯未封裝。</p>
              ${chosen.map((box,index) => `<div class="hp-shared-box-complete"><div><strong>${boxLabel(index)} 盒</strong><div>${box.items.map(line => escape(names.get(line.id)) + ' × ' + line.quantity).join('、')}</div></div>
                  <button type="button" class="secondary" data-box-action="remove" data-box-index="${index}" aria-label="拆開 ${boxLabel(index)} 盒">拆開</button>
                  <label>本盒備註<input type="text" maxlength="100" data-box-note="${index}" value="${escape(box.note)}" placeholder="例如送禮用"></label></div>`).join('')}
              ${hasFullBox ? `<section class="hp-shared-box-draft"><h3>${boxLabel(chosen.length)} 盒 <small>${cupCount}／${size} 杯</small></h3>
                <ol class="hp-shared-box-slots" aria-label="本盒六個位置">${Array.from({length: size}, (_, index) => `<li class="${dots[index] ? 'filled' : ''}">${dots[index] ? escape(dots[index].replace('鮮奶酪', '').slice(0, 3)) : '空'}</li>`).join('')}</ol>
                ${items.map(item => {
                    const left = remaining.get(item.id) || 0;
                    const quantity = draft.find(line => line.id === item.id)?.quantity || 0;
                    if (!left && !quantity) return '';
                    const name = escape(names.get(item.id));
                    return `<div class="hp-shared-box-option"><div>${name}<small>可裝 ${left} 杯</small></div><div class="hp-shared-stepper">
                        <button type="button" class="secondary" data-box-action="minus" data-box-id="${item.id}" aria-label="移出一杯${name}" ${quantity ? '' : 'disabled'}>−</button><span>${quantity}</span>
                        <button type="button" class="secondary" data-box-action="plus" data-box-id="${item.id}" aria-label="放入一杯${name}" ${left > 0 && cupCount < size ? '' : 'disabled'}>＋</button></div></div>`;
                }).join('')}
                <label>本盒備註<input type="text" maxlength="100" data-box-draft-note value="${escape(draftNote)}" placeholder="例如送禮用"></label>
                <div class="hp-shared-box-actions"><button type="button" class="secondary" data-box-action="auto">一鍵自動裝盒</button><button type="button" data-box-action="seal" ${cupCount === size ? '' : 'disabled'}>完成這盒</button></div>
              </section>` : ''}
              <button class="hp-shared-box-finish" type="button" data-box-action="close">確認並返回</button>`;
            if (focus) {
                const next = [...dialog.querySelectorAll('button:not(:disabled)')].find(button =>
                    button.dataset.boxAction === focus.boxAction && button.dataset.boxId === focus.boxId);
                (next || dialog.querySelector('[data-box-action="seal"]:not(:disabled)') || dialog.querySelector('.hp-shared-box-finish')).focus({preventScroll: true});
            }
        }

        dialog.addEventListener('click', event => {
            const button = event.target.closest('[data-box-action]');
            if (!button || button.disabled) return;
            const action = button.dataset.boxAction;
            if (action === 'close') { dialog.close(); return; }
            const id = Number(button.dataset.boxId);
            const line = draft.find(item => item.id === id);
            const remaining = model.remaining(items, [...chosen, {items: draft}]);
            if (action === 'remove') chosen.splice(Number(button.dataset.boxIndex), 1);
            else if (action === 'minus' && line) {
                line.quantity -= 1;
                draft = draft.filter(item => item.quantity > 0);
            } else if (action === 'plus' && selectedCups() < size && remaining.get(id) > 0) {
                if (line) line.quantity += 1;
                else draft.push({id, quantity: 1});
            } else if (action === 'seal') seal();
            else if (action === 'auto') {
                const available = [...remaining.values()].reduce((sum, count) => sum + count, selectedCups());
                for (let n = 0; n < Math.min(100, Math.floor(available / size)); n++) fill(remaining);
            }
            update(chosen);
            render(button.dataset);
        });
        dialog.addEventListener('input', event => {
            const field = event.target;
            if (field.matches('[data-box-draft-note]')) draftNote = field.value;
            if (field.matches('[data-box-note]')) {
                chosen[Number(field.dataset.boxNote)].note = field.value;
                update(chosen);
            }
        });
        dialog.addEventListener('close', () => {
            dialog.remove();
            if (trigger?.isConnected) trigger.focus();
            if (onClose) onClose();
        }, {once: true});
        render();
        document.body.append(dialog);
        dialog.showModal();
    }

    return {rank, boxLabel, quantity, bindQuantity, cartLine, keepBoxes, openPacking};
})();
