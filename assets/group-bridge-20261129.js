const TRAFFIC_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxzLCwvSwWAvq3--IsXVQM8n5aNY3jeBcxQSuLG0t8nlBzDlZiEhJYnRREUhHaGsqu9/exec"; 
const ONLINE_CHECKOUT_FRONTEND_VERSION = "2026-10-08-ecpay-bridge-v3";

function createCheckoutNonce() {
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
        throw new Error('請使用更新版瀏覽器開啟正式官網');
    }
    return Array.from(window.crypto.getRandomValues(new Uint8Array(16)))
        .map(value => value.toString(16).padStart(2, '0')).join('');
}

function isCheckoutBridgeSource(source, frameWindow) {
    try {
        for (let depth = 0; source && depth < 6; depth++) {
            if (source === frameWindow) return true;
            const parent = source.parent;
            if (!parent || parent === source) break;
            source = parent;
        }
    } catch (error) { /* 不接受來源不明的回覆。 */ }
    return false;
}

function sendOrderServiceRequest(payload) {
    const origin = window.location.origin;
    if (!['https://www.hello-panna.com', 'https://hello-panna.com'].includes(origin)) {
        return Promise.reject(new Error('請從 Hello 好酪正式官網進行訂購與查詢'));
    }
    const nonce = createCheckoutNonce();
    const request = {...payload, clientVersion: ONLINE_CHECKOUT_FRONTEND_VERSION};
    return new Promise((resolve, reject) => {
        const frame = document.createElement('iframe');
        frame.name = 'hp_checkout_' + nonce;
        frame.title = '訂單資料處理';
        frame.style.display = 'none';
        frame.setAttribute('aria-hidden', 'true');
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = TRAFFIC_SCRIPT_URL;
        form.target = frame.name;
        form.acceptCharset = 'UTF-8';
        form.style.display = 'none';
        const fields = {action:'checkoutBridge', checkoutOrigin:origin,
            checkoutNonce:nonce, checkoutPayload:JSON.stringify(request)};
        for (const [key, value] of Object.entries(fields)) {
            const input = document.createElement('input');
            input.type = 'hidden'; input.name = key; input.value = value;
            form.appendChild(input);
        }
        let timer;
        const cleanup = () => {
            clearTimeout(timer);
            window.removeEventListener('message', onMessage);
            frame.remove(); form.remove();
        };
        const onMessage = event => {
            if (!/^https:\/\/(?:script\.google\.com|(?:[a-z0-9-]+\.)?script\.googleusercontent\.com|[a-z0-9-]+-script\.googleusercontent\.com)$/.test(event.origin) ||
                !isCheckoutBridgeSource(event.source, frame.contentWindow)) return;
            const message = event.data;
            if (!message || message.type !== 'hello-panna-checkout-result' || message.nonce !== nonce ||
                message.action !== request.action || message.requestId !== String(request.requestId || '')) return;
            cleanup();
            if (message.apiVersion !== ONLINE_CHECKOUT_FRONTEND_VERSION) {
                reject(new Error('訂單系統版本尚未更新，請聯絡客服')); return;
            }
            if (!message.result || typeof message.result !== 'object' || Array.isArray(message.result)) {
                reject(new Error('訂單系統回傳資料不完整')); return;
            }
            resolve(message.result);
        };
        window.addEventListener('message', onMessage);
        timer = setTimeout(() => {
            cleanup();
            reject(new Error('未收到訂單系統回覆，請先查詢訂單；已成立的訂單可接續付款'));
        }, 120000);
        try {
            document.body.appendChild(frame);
            document.body.appendChild(form);
            // 訂單結果由獨立回傳頁傳給官網；綠界付款仍由官網以同頁 POST 開啟。
            HTMLFormElement.prototype.submit.call(form);
        } catch (error) {
            cleanup(); reject(error);
        }
    });
}

