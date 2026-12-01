(() => {
  // Additional portions for plain coffee, not substitutions in milk-based recipes.
  // Availability: Starbucks Canada's condiment-bar and nondairy announcements.
  const condiments = 'https://stories.starbucks.ca/stories/2025/starting-today-there-are-more-reasons-to-stay-awhile-at-starbucks/';
  const nondairy = 'https://stories.starbucks.ca/stories/2024/non-dairy-no-extra-charge/';
  const coffees = new Set([
    'Featured Blonde Roast - True North Blend',
    'Featured Medium Roast - Pike Place Roast',
    'Featured Starbucks Dark Roast Coffee', 'Decaf Pike Place Roast',
    'Caffè Americano', 'Iced Caffè Americano', 'Espresso', 'Iced Espresso',
    'Cold Brew', 'Nitro Cold Brew', 'Starbucks Iced Coffee Blend',
  ]);
  const options = [
    ['sugar', 'Sugar', '1 tsp', [], condiments],
    ['milk', 'Milk', '15 ml', ['Milk'], condiments],
    ['cream', 'Cream', '15 ml', ['Milk'], condiments],
    ['almond-milk', 'Almond milk', '15 ml', ['Tree Nuts'], nondairy],
    ['oat-milk', 'Oat milk', '15 ml', [], nondairy],
    ['soy-milk', 'Soy milk', '15 ml', ['Soy'], nondairy],
    ['coconut-milk', 'Coconut milk', '15 ml', [], nondairy],
  ];
  const parents = [...new Map(window.nutritionStarbucks.products
    .filter((food) => coffees.has(food.sourceName))
    .map((food) => [food.sourceName, food])).values()];
  window.nutritionStarbucksAddins = parents.flatMap((coffee) => options.map(([id, label, serving, allergens, source]) => {
    const name = `${coffee.sourceName} · ${label}`;
    return {
      productId: `${coffee.station}-${coffee.sourceName}-${id}`,
      name, sourceName: name, category: coffee.category, meal: coffee.meal, station: coffee.station,
      starbucksAddinFor: coffee.sourceName, addinLabel: label,
      image: coffee.image,
      serving, diets: [], meats: [], isBeverage: true, source,
      nutrition: {
        name, portion: serving, calories: null, nutrients: [], ingredients: '', allergens,
        starbucks: true, sourceUrl: source,
        basis: 'Nutrition unavailable for this add-in portion',
        notes: 'Portions are for logging. Nutrition values for this portion have not been verified.',
      },
    };
  }));
})();
