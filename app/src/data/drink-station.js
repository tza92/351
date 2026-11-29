(() => {
  // Regular drink station reported during a November 2022 visit, plus the
  // requested water and sugar options (not documented by that source). These are
  // selectable portions, not published nutrition or a verified 24/7 schedule.
  const source = 'https://www.gutom.ca/2022/11/now-open-sfu-dining-commons-simon-fraser-university-all-you-can-eat-buffet-burnaby-vancouver-food-and-travel-guide-gutom-ca.html';
  const drinks = [
    ['water', 'Water', 'Cold drinks'],
    ['diet-pepsi', 'Diet Pepsi', 'Cold drinks'],
    ['7up', '7UP', 'Cold drinks'],
    ['schweppes', 'Schweppes', 'Cold drinks'],
    ['dr-pepper', 'Dr Pepper', 'Cold drinks'],
    ['brisk', 'Brisk', 'Cold drinks'],
    ['cranberry', 'Cranberry', 'Cold drinks'],
    ['ethical-bean-coffee', 'Coffee (Ethical Bean)', 'Coffee & tea'],
    ['four-o-clock-tea', 'Tea (Four O Clock)', 'Coffee & tea'],
    ['milk', 'Milk', 'Dairy'],
    ['chocolate-milk', 'Chocolate Milk', 'Dairy'],
    ['hot-chocolate', 'Hot Chocolate', 'Hot drinks'],
    ['cream', 'Cream', 'Add-ins'],
    ['sugar', 'Sugar', 'Add-ins'],
  ];
  const catalog = Object.fromEntries(drinks.map(([id, name, category]) => [id, {
    name, sourceName: name, category,
  }]));
  const entries = drinks.map(([food, , category]) => ({
    food, category, serving: food === 'sugar' ? '1 tsp' : food === 'cream' ? '1 tbsp' : '1 cup',
    diets: [], meats: [],
  }));
  window.nutritionDrinkStation = { source, entries };
  for (const menu of Object.values(window.nutritionMenus)) {
    Object.assign(menu.catalog, catalog);
  }
})();
