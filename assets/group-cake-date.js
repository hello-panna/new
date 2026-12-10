'use strict';

{
  const renderShipping = previewShipping;
  previewShipping = function () {
    renderShipping();
    const form = document.getElementById('close-group');
    if (!form || !S.group?.quote?.cakes) return;

    const dateField = form.elements.day;
    if (dateField.value && dateField.value !== dateField.dataset.suggestedDay) return;

    const shipping = form.elements.delivery.value === '宅配';
    const closedDates = S.config.closed || [];
    let suggested = '';
    for (let date = dateField.min; date && date <= dateField.max; date = addDay(date, 1)) {
      const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
      if (weekday < 2 || weekday > (shipping ? 5 : 6)) continue;
      const closed = closedDates.some(([day, mask]) => day === date && (mask & (shipping ? 2 : 1)));
      if (!closed) {
        suggested = date;
        break;
      }
    }
    dateField.dataset.suggestedDay = suggested;
    if (dateField.value !== suggested) {
      dateField.value = suggested;
      renderShipping();
    }
  };
  if (document.getElementById('close-group')) previewShipping();
}
