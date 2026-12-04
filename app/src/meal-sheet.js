(() => {
  const headings = ['Date', 'Meal', 'Menu Item', 'Serving', 'Menu Source Date', 'Station'];
  const meals = new Set(['Breakfast', 'Lunch', 'Dinner']);

  function parseCsv(text) {
    const input = text.replace(/^\uFEFF/, '').trimEnd();
    const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\n|\r|$)/y;
    const rows = [];
    let row = [];
    do {
      const match = field.exec(input);
      if (!match) throw new Error(`Invalid CSV on row ${rows.length + 1}.`);
      row.push(match[1] === undefined ? match[2] : match[1].replaceAll('""', '"'));
      if (match[3] !== ',') {
        rows.push(row);
        row = [];
      }
    } while (field.lastIndex < input.length || row.length);
    return rows;
  }

  function isDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
  }

  window.readNutritionMealSheet = (text) => {
    const [header, ...rows] = parseCsv(text);
    if (header.length !== headings.length || headings.some((heading, index) => header[index] !== heading)) {
      throw new Error('Use the column headings from the November meal sheet.');
    }
    if (!rows.length) throw new Error('The meal sheet is empty.');

    const slots = new Set();
    return rows.map((row, index) => {
      const [date, meal, name, serving, sourceDate, station] = row;
      const line = `Row ${index + 2}`;
      if (row.length !== headings.length || !isDate(date) || !isDate(sourceDate) || !meals.has(meal)) {
        throw new Error(`${line} needs valid dates, a meal, and all six columns.`);
      }
      const slot = `${date} ${meal}`;
      if (slots.has(slot)) throw new Error(`${line} repeats ${slot}.`);
      slots.add(slot);

      const menu = window.resolveNutritionMenu(meal, date).menu || window.resolveNutritionMenu(meal, sourceDate).menu;
      const actualSource = menu?.stationSourceDates?.[station] || menu?.sourceDate;
      const catalog = window.nutritionMenus[meal].catalog;
      const items = menu && Object.hasOwn(menu.stations, station) ? menu.stations[station] : [];
      const item = actualSource === sourceDate && items.find((entry) => catalog[entry.food]?.name === name && entry.serving === serving);
      if (!item) throw new Error(`${line} does not match a Dining Commons menu item and serving.`);

      const details = catalog[item.food];
      const photo = window.nutritionFoodPhotos?.[details.sourceName];
      return { date, food: { name, serving, meal, image: photo?.image || details.image,
        category: item.category || details.category, diets: item.diets || [], diningCommonsMeal: meal,
        nutrition: window.resolveDiningNutrition(menu, meal, station, item) } };
    });
  };
})();
