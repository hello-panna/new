var HelloGroupPacking = (function () {
  'use strict';
  const boxSize = 6;

  function boxLabel(index) {
      let label = '';
      for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
          label = String.fromCharCode(65 + (n - 1) % 26) + label;
      }
      return label;
  }

  function remaining(items, boxes) {
    const counts = new Map(items.map(item => [item.id, item.quantity]));
    for (const box of boxes) {
      for (const item of box.items) {
        counts.set(item.id, (counts.get(item.id) || 0) - item.quantity);
      }
    }
    return counts;
  }

  function validate(items, boxes) {
    if (!Array.isArray(boxes)) throw Error('請重新設定自選裝盒');
    const purchased = new Map(items.map(item => [item.id, item.quantity]));
    const cleaned = boxes.map((box, index) => {
      const label = boxLabel(index) + ' 盒';
      if (!box || !Array.isArray(box.items) || !box.items.length || box.items.length > boxSize) {
        throw Error(label + '的裝盒內容不完整');
      }
      const used = new Set();
      let cups = 0;
      const contents = box.items.map(item => {
        const id = Number(item && item.id);
        const quantity = Number(item && item.quantity);
        if (used.has(id) || !purchased.has(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > boxSize) {
          throw Error(label + '有無法辨識的品項或杯數，請重新選擇');
        }
        used.add(id);
        purchased.set(id, purchased.get(id) - quantity);
        if (purchased.get(id) < 0) throw Error(label + '超過已選購的口味數量，請拆盒後重新分配');
        cups += quantity;
        return {id, quantity};
      });
      if (cups !== boxSize) throw Error(label + '需要裝滿 ' + boxSize + ' 杯');
      const note = String(box.note || '').trim();
      if (note.length > 100) throw Error(label + '的備註限 100 字');
      return {items: contents, note};
    });
    return cleaned;
  }

  function lines(items, boxes) {
    const oneLine = value => String(value || '').replace(/\s+/g, ' ').trim();
    const names = new Map(items.map(item => [item.id, oneLine(item.displayName || item.name)]));
    const flavors = entries => entries.map(item => names.get(item.id) + ' × ' + item.quantity).join('、');
    const details = boxes.map((box, index) => {
      const note = oneLine(box.note);
      return boxLabel(index) + '盒：' + flavors(box.items) + (note ? '（盒註 ' + note + '）' : '');
    });
    const loose = [];
    for (const [id, quantity] of remaining(items, boxes)) {
      if (quantity > 0) loose.push({id, quantity});
    }
    if (loose.length) details.push('由好酪安排 ' + flavors(loose));
    return details;
  }

  return {boxSize, remaining, validate, lines};
})();
