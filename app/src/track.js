(() => {
  const app = document.querySelector('.app');
  const content = document.querySelector('.track-content');
  const homeMacros = document.querySelector('.dashboard .macros');
  const periodTabs = content.querySelector('.track-period');
  const note = document.querySelector('#track-note');
  const status = document.querySelector('.track-note-status');
  const notesDialog = document.querySelector('#track-notes-dialog');
  const notesTrigger = document.querySelector('.track-notes-open');
  const notesPreview = document.querySelector('.track-note-preview');
  let notesDate;
  let closingNotes = false;
  const storageKey = 'nutrition-track-v1';
  const highlightedVitamins = [
    ['Vitamin D', 'Vitamin D (mcg)', 'mcg'],
    ['Vitamin A', 'Vitamin A (RE)', 'RE'],
    ['Vitamin C', 'Vitamin C (mg)', 'mg'],
    ['Vitamin B12', 'Vitamin B12 (mcg)', 'mcg'],
    ['Vitamin B1 (Thiamine)', 'Thiamine (mg)', 'mg'],
    ['Vitamin B2 (Riboflavin)', 'Riboflavin (mg)', 'mg'],
    ['Vitamin B3 (Niacin)', 'Niacin (mg)', 'mg'],
    ['Vitamin B5', 'Pantothenic Acid (mg)', 'mg'],
    ['Vitamin B6', 'Vitamin B6 (mg)', 'mg'],
    ['Vitamin B7 (Biotin)', 'Biotin (mcg)', 'mcg'],
    ['Vitamin B9 (Folate)', 'Folate (mcg DFE)', 'mcg DFE'],
    ['Vitamin E', 'Vitamin E (mg)', 'mg'],
    ['Vitamin K', 'Vitamin K (mcg)', 'mcg'],
  ];
  const highlightedMinerals = [
    ['Calcium', 'Calcium (mg)', 'mg'],
    ['Iron', 'Iron (mg)', 'mg'],
    ['Potassium', 'Potassium (mg)', 'mg'],
    ['Sodium', 'Sodium (mg)', 'mg'],
    ['Magnesium', 'Magnesium (mg)', 'mg'],
    ['Phosphorus', 'Phosphorus (mg)', 'mg'],
    ['Zinc', 'Zinc (mg)', 'mg'],
    ['Copper', 'Copper (mg)', 'mg'],
    ['Manganese', 'Manganese (mg)', 'mg'],
    ['Selenium', 'Selenium (mcg)', 'mcg'],
    ['Iodine', 'Iodine (mcg)', 'mcg'],
  ];
  const micronutrientDefinitions = [...highlightedVitamins, ...highlightedMinerals];
  const macroTotalKeys = ['Total Carbohydrates (g)', 'Total Fat (g)', 'Protein (g)'];
  const macroGoals = [['Carbs', 130], ['Fats', 72], ['Protein', 100]];
  const fibreGoalPerDay = 38;
  const macroDetailKeys = [
    ...macroTotalKeys, 'Saturated Fat + Trans Fat (g)',
    'Sugar (g)', 'Added Sugars (g)', 'Monounsaturated Fat (g)', 'Polyunsaturated Fat (g)', 'Unsaturated Fat (g)',
    'Saturated Fat (g)', 'Trans Fat (g)', 'Plant Protein (g)',
    'Unprocessed Animal Protein (g)', 'Processed Meat Protein (g)',
  ];
  const sweeteners = new Set(['honey', 'maple syrup', 'pure maple syrup', 'sugar', 'table sugar', 'brown sugar', 'corn syrup', 'powdered sugar']);
  const breakfastSweetFoods = new Set([
    'raspberry danish', 'blueberry danish', 'cherry danish', 'lemon danish', 'mini chocolate danish',
    'apple streusel danish', 'cinnamon bun cherry danish', 'blueberry muffin bread', 'blueberry muffins',
    'apple cinnamon muffin', 'basic whole wheat muffin', 'chocolate chunk muffin', 'banana muffins',
    'carrot muffins', 'pancakes', 'chocolate chip pancakes', 'waffles',
  ]);
  const breakfastFlavouredYogurts = new Set(['vanilla yogurt', 'strawberry yogurt']);
  // Prototype baseline for natural sugar in yogurt: USDA SR Legacy NDB 01116, grams per 100 g.
  const plainYogurtSugarPer100Grams = 4.66;
  const breakfastPlainPlants = ['mushrooms', 'red bell peppers', 'red onions', 'spinach', 'parsley', 'tomatoes',
    'banana', 'red delicious apple', 'orange', 'honeydew melon', 'cantaloupe', 'pineapple', 'watermelon', 'sunflower seeds',
    'potatoes', 'green onions', 'paprika', 'black pepper', 'thyme', 'rosemary'];
  const sugarFreeIngredients = new Set(['water', 'ice', 'salt', 'canola oil', 'olive oil', 'vegetable oil']);
  const unsweetenedIngredients = new Set([
    ...breakfastPlainPlants, 'egg', '2% milk', 'skim milk',
  ]);
  const mainMealUnsweetenedIngredients = new Set([
    'bean sprouts', 'beets', 'broccoli', 'cabbage', 'canned chickpeas', 'carrots', 'cauliflower',
    'chili powder', 'chopped lettuce', 'cilantro', 'corn', 'cucumber', 'dill', 'garlic',
    'ginger root', 'green bell peppers', 'hard boiled egg', 'jalapeno', 'leaf lettuce',
    'lime juice', 'no salt added', 'red wine vinegar', 'split peas', 'sweet potatoes',
    'yellow onions', 'yukon gold potatoes',
  ]);
  const proteinFreeIngredients = new Set([...sugarFreeIngredients, ...sweeteners]);
  const proteinSources = {
    'Plant Protein (g)': new Set([
      ...breakfastPlainPlants, 'all purpose flour', 'blueberries', 'cranberries', 'oatmeal',
      'raisins', 'soy milk', 'tofu', 'vegan sausage patty',
      'avocado', 'broccoli', 'carrots', 'cilantro', 'corn', 'garlic', 'ginger', 'ginger root',
      'lemon juice', 'lime juice', 'mint', 'onions', 'red peppers', 'sesame seeds',
      'long grain white rice', 'wheat bulgur', 'pre-fried tofu cubes', 'vegetable blend',
      'soy sauce', 'gf soy sauce', 'cornstarch', 'seasoned rice vinegar', 'sesame oil',
    ]),
    'Unprocessed Animal Protein (g)': new Set(['egg', 'liquid egg white', 'chicken breast', '2% milk', 'skim milk']),
    'Processed Meat Protein (g)': new Set([
      'smoked ham', 'bacon', 'applewood smoked bacon', 'turkey bacon', 'peameal bacon', 'bologna',
      'turkey sausage', 'beef breakfast sausage', 'pork sausage', 'maple pork sausage',
    ]),
  };
  // Health Canada nutrition labelling references.
  // Source: https://www.canada.ca/en/health-canada/services/technical-documents-labelling-requirements/table-daily-values/nutrition-labelling.html
  // Vitamin A uses the earlier reference expressed in RE, matching the source data.
  // https://www.canada.ca/en/health-canada/services/nutrients/vitamin-a.html
  const dailyReferences = {
    'Dietary Fiber (g)': 28, 'Iron (mg)': 18, 'Calcium (mg)': 1300,
    'Vitamin D (mcg)': 20, 'Vitamin A (RE)': 1000, 'Vitamin C (mg)': 90, 'Vitamin B12 (mcg)': 2.4,
    'Thiamine (mg)': 1.2, 'Riboflavin (mg)': 1.3, 'Niacin (mg)': 16,
    'Pantothenic Acid (mg)': 5, 'Vitamin B6 (mg)': 1.7, 'Biotin (mcg)': 30,
    'Folate (mcg DFE)': 400, 'Vitamin E (mg)': 15, 'Vitamin K (mcg)': 120,
    'Potassium (mg)': 3400, 'Sodium (mg)': 2300,
    'Magnesium (mg)': 420, 'Phosphorus (mg)': 1250,
    'Zinc (mg)': 11, 'Copper (mg)': 0.9, 'Manganese (mg)': 2.3, 'Selenium (mcg)': 55, 'Iodine (mcg)': 150,
  };
  const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const parseDate = (value) => new Date(`${value}T12:00:00`);
  const addDays = (date, days) => { const result = new Date(date); result.setDate(result.getDate() + days); return result; };
  const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  let selected = app.dataset.selectedDate;
  let period = 'day';
  let summaryPage = 0;
  let summaryExpanded = false;
  let summaryAnimations = [];
  let summarySlideAnimations = [];
  let summaryIndicatorAnimation;
  let pendingLogKind = null;
  const expandedGroups = new Map();
  const selectedDeletes = new Set();
  let selectingDeletes = false;
  let deleteHold;
  let heldDeleteButton;
  let deleteTrigger;
  const deleteSelection = document.querySelector('.menu-selection').cloneNode(true);
  deleteSelection.className = 'track-selection';
  deleteSelection.setAttribute('aria-label', 'Delete item selection');
  deleteSelection.querySelectorAll('[class]').forEach((element) => {
    element.setAttribute('class', element.getAttribute('class').replaceAll('menu-selection', 'track-selection'));
  });
  const trackHeader = content.querySelector('.track-header');
  const dateRow = content.querySelector('.track-date-row');
  const report = content.querySelector('.track-report');
  function syncDateBarSticky() {
    const reportTop = report.getBoundingClientRect().top + parseFloat(getComputedStyle(report).paddingTop);
    dateRow.classList.toggle('is-stuck', !report.hidden && content.scrollTop > 0
      && reportTop <= content.getBoundingClientRect().top);
    if (selectingDeletes) syncDeleteBarPlacement();
  }
  content.addEventListener('scroll', syncDateBarSticky, { passive: true });
  const dateBarResize = new ResizeObserver(syncDateBarSticky);
  dateBarResize.observe(content);
  dateBarResize.observe(trackHeader);
  let replacingDate = false;
  trackHeader.prepend(deleteSelection);
  const deleteCount = deleteSelection.querySelector('.track-selection-count');
  const deleteDone = deleteSelection.querySelector('.track-selection-done');
  deleteDone.querySelector('use').setAttribute('href', '#check');
  const deleteCancel = deleteSelection.querySelector('.track-selection-cancel');
  const deleteId = (entry) => JSON.stringify([entry.date, entry.key]);
  let deleteExitAnimation;
  function syncDeleteBarHeight() {
    if (deleteExitAnimation) return;
    const height = replacingDate ? dateRow.offsetHeight : trackHeader.offsetHeight;
    content.style.setProperty('--track-selection-height', `${height}px`);
  }
  const deleteBarResize = new ResizeObserver(syncDeleteBarHeight);
  deleteBarResize.observe(trackHeader);
  deleteBarResize.observe(dateRow);

  function syncDeleteBarPlacement() {
    replacingDate = selectingDeletes && dateRow.classList.contains('is-stuck');
    content.classList.toggle('is-selecting-date', replacingDate);
    const host = replacingDate ? dateRow : trackHeader;
    if (deleteSelection.parentElement !== host) {
      const focused = deleteSelection.contains(document.activeElement) ? document.activeElement : null;
      if (!deleteSelection.hidden) deleteSelection.classList.add('is-handing-off');
      host.prepend(deleteSelection);
      focused?.focus({ preventScroll: true });
    }
    [...dateRow.children].filter((element) => element !== deleteSelection)
      .forEach((element) => { element.inert = replacingDate; });
    syncDeleteBarHeight();
  }

  function syncDeleteSelection() {
    if (!deleteExitAnimation) {
      deleteCount.textContent = `${selectedDeletes.size} Selected`;
      deleteDone.disabled = selectedDeletes.size === 0;
      deleteDone.setAttribute('aria-label', `Delete ${selectedDeletes.size} selected items`);
    }
    content.querySelectorAll('.track-delete').forEach((button) => {
      const checked = selectedDeletes.has(button.dataset.deleteId);
      button.closest('.track-food').querySelector('.track-edit').disabled = selectingDeletes;
      const name = button.dataset.entryName;
      button.setAttribute('aria-label', selectingDeletes ? `${checked ? 'Deselect' : 'Select'} ${name}` : `Delete ${name}`);
      if (selectingDeletes) button.setAttribute('aria-pressed', String(checked));
      else button.removeAttribute('aria-pressed');
      button.querySelector('use').setAttribute('href', '#delete');
    });
  }

  function cancelDeleteHold() {
    clearTimeout(deleteHold?.timer);
    deleteHold = undefined;
  }

  function setDeleteSelection(enabled, restoreFocus = false) {
    cancelDeleteHold();
    const fadeOut = !enabled && selectingDeletes && !content.hidden
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bar = deleteSelection.querySelector('.track-selection-bar');
    const outgoingOpacity = getComputedStyle(bar).opacity;
    deleteExitAnimation?.cancel();
    deleteExitAnimation = undefined;
    deleteSelection.classList.remove('is-closing');
    deleteSelection.inert = false;
    deleteSelection.removeAttribute('aria-hidden');
    selectingDeletes = enabled;
    selectedDeletes.clear();
    content.classList.toggle('is-selecting', enabled);
    deleteSelection.classList.remove('is-handing-off');
    syncDateBarSticky();
    if (fadeOut) {
      replacingDate = false;
      content.classList.remove('is-selecting-date');
      [...dateRow.children].filter((element) => element !== deleteSelection)
        .forEach((element) => { element.inert = false; });
      deleteSelection.classList.add('is-closing');
      deleteSelection.inert = true;
      deleteSelection.setAttribute('aria-hidden', 'true');
      const animation = bar.animate([{ opacity: outgoingOpacity }, { opacity: 0 }], {
        duration: 180, easing: 'ease-out', fill: 'forwards',
      });
      deleteExitAnimation = animation;
      animation.finished.then(() => {
        if (deleteExitAnimation !== animation) return;
        deleteSelection.hidden = true;
        deleteExitAnimation = undefined;
        animation.cancel();
        deleteSelection.classList.remove('is-closing');
        deleteSelection.inert = false;
        deleteSelection.removeAttribute('aria-hidden');
        syncDeleteBarPlacement();
        syncDeleteSelection();
      }, () => {});
    } else {
      deleteSelection.hidden = true;
      syncDeleteBarPlacement();
      deleteSelection.hidden = !enabled;
    }
    [...trackHeader.children].filter((element) => element !== deleteSelection && element.id !== 'track-title')
      .forEach((element) => { element.inert = enabled; });
    syncDeleteSelection();
    if (restoreFocus) {
      const target = deleteTrigger?.isConnected ? deleteTrigger : content.querySelector('.track-delete, .track-add');
      target?.focus({ preventScroll: true });
    }
  }
  deleteCancel.addEventListener('click', () => setDeleteSelection(false, true));
  deleteDone.addEventListener('click', () => {
    if (!selectingDeletes || !selectedDeletes.size) return;
    reportDates().forEach((date) => {
      for (const entry of reportEntries(date)) {
        const datedEntry = { ...entry, date };
        if (selectedDeletes.has(deleteId(datedEntry))) setReportQuantity(datedEntry, 0);
      }
    });
    persistEntries();
    setDeleteSelection(false);
    render();
    content.querySelector('.track-delete, .track-add')?.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selectingDeletes && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      setDeleteSelection(false, true);
    }
  });
  content.addEventListener('pointerdown', (event) => {
    cancelDeleteHold();
    heldDeleteButton = undefined;
    const button = event.target.closest('.track-delete');
    if (!button || event.button !== 0 || !event.isPrimary || selectingDeletes) return;
    deleteHold = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      timer: setTimeout(() => {
        cancelDeleteHold();
        if (!button.isConnected || content.hidden) return;
        deleteTrigger = button;
        setDeleteSelection(true);
        selectedDeletes.add(button.dataset.deleteId);
        syncDeleteSelection();
        heldDeleteButton = button;
      }, 500),
    };
  });
  window.addEventListener('pointermove', (event) => {
    if (deleteHold?.id === event.pointerId
      && Math.hypot(event.clientX - deleteHold.x, event.clientY - deleteHold.y) > 10) cancelDeleteHold();
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, (event) => {
    if (deleteHold?.id === event.pointerId) cancelDeleteHold();
  }));
  window.addEventListener('blur', cancelDeleteHold);
  content.addEventListener('scroll', cancelDeleteHold, { passive: true });
  content.addEventListener('click', (event) => {
    if (!heldDeleteButton || event.detail === 0) return;
    heldDeleteButton = undefined;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  let logs = {};
  const preloadedEntries = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      logs = saved;
      for (const log of Object.values(logs)) {
        if (Array.isArray(log?.entries)) log.entries = log.entries.filter((entry) => entry?.key !== 'sample-avocado');
      }
    }
  } catch {}

  function dayLog(date) {
    if (!logs[date] || !Array.isArray(logs[date].entries)) logs[date] = { entries: [], note: '' };
    return logs[date];
  }

  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(logs)); return true; }
    catch { status.textContent = 'Changes are available for this visit. Browser storage is unavailable.'; return false; }
  }

  function notifyEntriesChange() {
    document.dispatchEvent(new Event('nutrition:trackentrieschange'));
  }

  function persistEntries() {
    persist();
    notifyEntriesChange();
  }

  function reportEntries(date) {
    const log = logs[date];
    const entries = Array.isArray(log?.entries) ? log.entries : [];
    const preloaded = (preloadedEntries.get(date) || []).map((entry) => ({
      ...entry,
      quantity: log?.preloadedQuantities?.[entry.key] ?? entry.quantity,
    }));
    return [...entries, ...preloaded.filter((entry) => entry.quantity > 0)];
  }

  function setReportQuantity({ date, key, preloaded }, amount) {
    const log = dayLog(date);
    if (preloaded) {
      log.preloadedQuantities ||= {};
      log.preloadedQuantities[key] = amount;
    } else if (amount === 0) {
      log.entries = log.entries.filter((entry) => entry.key !== key);
    } else {
      const entry = log.entries.find((item) => item.key === key);
      if (entry) entry.quantity = amount;
    }
  }

  window.nutritionTrack = {
    getPendingKind: () => pendingLogKind,
    getQuantity: (date, key) => dayLog(date).entries.find((entry) => entry.key === key)?.quantity || 0,
    getEntries: (date) => structuredClone(dayLog(date).entries),
    hasEntries: (date) => reportEntries(date).some((entry) => entry.quantity > 0),
    getIntakeProgress(date) {
      const entries = reportEntries(date);
      const totals = macroTotals(entries);
      const nutrients = macroGoals.map(([label, goal], index) => ({
        label, goal, key: macroTotalKeys[index], total: totals[index],
      }));
      const fibre = entries.reduce((total, entry) => total + (entry.fibre ?? 0) * entry.quantity, 0);
      nutrients.push({ label: 'Fibre', key: 'Dietary Fiber (g)', goal: fibreGoalPerDay, total: fibre });
      return { hasEntries: entries.length > 0, nutrients };
    },
  };

  function reportDates() {
    const date = parseDate(selected);
    const start = period === 'week' ? addDays(date, -((date.getDay() + 6) % 7)) : date;
    return Array.from({ length: period === 'week' ? 7 : 1 }, (_, index) => dateKey(addDays(start, index)));
  }

  const number = (value) => Number.isFinite(value) ? Number(value.toFixed(1)).toLocaleString('en-US') : '\u2014';
  function nutrient(food, name) {
    return Number(food.nutrition?.nutrients?.find((row) => row[0] === name)?.[1]) || 0;
  }

  function nutrientValue(food, name) {
    const raw = food.nutrition?.nutrients?.find((row) => row[0] === name)?.[1];
    if (raw == null || String(raw).trim() === '' || raw === '-') return null;
    const value = Number(String(raw).replace(/\+$/, ''));
    return Number.isFinite(value) ? value : null;
  }

  function vitaminDMicrograms(food) {
    const micrograms = nutrientValue(food, 'Vitamin D (mcg)');
    if (micrograms !== null) return micrograms;
    const internationalUnits = nutrientValue(food, 'Vitamin D (IU)');
    return internationalUnits === null ? null : internationalUnits / 40;
  }

  const gramsPerMassUnit = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592, ounce: 28.3495 };
  const millilitresPerVolumeUnit = { mL: 1, L: 1000, tsp: 5, tbsp: 15, cup: 240 };

  function portionGrams(portion, reference) {
    const match = portion?.match(/^(?:(\d+(?:\.\d+)?)\s+)?(\S+)$/);
    if (!match) return;
    const [, amount = '1', unit] = match;
    const gramsPerUnit = gramsPerMassUnit[unit] ?? reference?.gramsPerUnit?.[unit] ??
      (millilitresPerVolumeUnit[unit] * reference?.gramsPerCup / 240);
    return Number(amount) * gramsPerUnit;
  }

  function micronutrientsFor(food, portion = food.nutrition?.portion) {
    const facts = food.nutrition;
    const reference = window.diningMicronutrientReferences.get(facts?.name);
    const matched = food.diningCommonsMeal && reference && reference.ingredient === facts?.ingredients
      ? reference : undefined;
    if (portion === 'serving') portion = facts?.portion;
    const grams = portionGrams(portion, matched);
    const reportedGrams = portionGrams(facts?.portion, matched);
    const scale = portion === facts?.portion ? 1 : grams / reportedGrams;
    const nutrients = Object.fromEntries(micronutrientDefinitions.map(([, key]) => {
      const amount = key === 'Vitamin D (mcg)' ? vitaminDMicrograms(food) : nutrientValue(food, key);
      return [key, amount !== null && Number.isFinite(scale) ? amount * scale : null];
    }));
    const estimates = matched && grams > 0 ? Object.fromEntries(Object.entries(matched.per100Grams)
      .filter(([key]) => nutrients[key] === null)
      .map(([key, amount]) => [key, amount * grams / 100])) : {};
    return { nutrients, micronutrientEstimates: estimates };
  }

  function deriveSugarAndFat(food, values) {
    const meal = food.diningCommonsMeal;
    if (!['Breakfast', 'Lunch', 'Dinner'].includes(meal)) return {};
    const breakfast = meal === 'Breakfast';

    const derived = {};
    const fat = nutrientValue(food, 'Total Fat (g)');
    const saturated = values['Saturated Fat (g)'];
    const trans = values['Trans Fat (g)'];
    // Estimate the remainder only when total, saturated, and trans fat were each reported.
    if (values['Unsaturated Fat (g)'] === null &&
        (values['Monounsaturated Fat (g)'] === null || values['Polyunsaturated Fat (g)'] === null) &&
        [fat, saturated, trans].every((value) => Number.isFinite(value) && value >= 0) &&
        fat >= saturated + trans) {
      derived['Unsaturated Fat (g)'] = fat - saturated - trans;
    }

    const ingredient = food.nutrition?.ingredients?.trim().toLowerCase();
    const ingredients = ingredient?.split(',').map((part) => part.trim()) || [];
    const sugar = values['Sugar (g)'];
    if (values['Added Sugars (g)'] === null && Number.isFinite(sugar) && sugar >= 0) {
      const sugarSources = ingredients.filter((part) => part && !sugarFreeIngredients.has(part));
      const foodName = food.nutrition?.name?.trim().toLowerCase();
      // Reviewed sweet baked goods use total sugar as a rough added-sugar estimate for the prototype.
      if ((sugarSources.length && sugarSources.every((part) => sweeteners.has(part))) ||
          (breakfast && breakfastSweetFoods.has(foodName))) {
        derived['Added Sugars (g)'] = sugar;
      } else if (sugar === 0 || (sugarSources.length && sugarSources.every((part) =>
        unsweetenedIngredients.has(part) || (!breakfast && mainMealUnsweetenedIngredients.has(part))))) {
        derived['Added Sugars (g)'] = 0;
      } else if (breakfast && breakfastFlavouredYogurts.has(foodName)) {
        const portion = food.nutrition.portion?.match(/^(\d+(?:\.\d+)?)\s*g$/i);
        if (portion) {
          const naturalSugar = Number(portion[1]) * plainYogurtSugarPer100Grams / 100;
          derived['Added Sugars (g)'] = Math.max(0, sugar - naturalSugar);
        }
      } else if (breakfast && food.nutrition?.name === 'Waffles with Maple Syrup' && food.nutrition.portion === '2 each' &&
          ingredient === 'belgian waffle, maple syrup') {
        // Compare the two-waffle recipe with two plain Belgian waffles. The records agree on
        // fat and protein. The sugar difference is attributed to syrup before the remaining sugar is split.
        const plainWaffle = { nutrition: window.nutritionFacts.records['6e839aa0f081983a'] };
        const plainSugar = nutrientValue(plainWaffle, 'Sugar (g)');
        const matchesBase = ['Total Fat (g)', 'Protein (g)'].every((key) => {
          const amount = nutrientValue(plainWaffle, key);
          return amount !== null && nutrientValue(food, key) === 2 * amount;
        });
        if (matchesBase && plainSugar !== null && sugar >= 2 * plainSugar) {
          derived['Sugar from Syrup (g)'] = sugar - 2 * plainSugar;
        }
      }
    }
    return derived;
  }

  function deriveMacroDetails(food, values) {
    const derived = deriveSugarAndFat(food, values);
    const protein = nutrientValue(food, 'Protein (g)');
    if (protein === null || protein < 0) return derived;

    const keys = Object.keys(proteinSources);
    const ingredients = food.nutrition?.ingredients?.toLowerCase().split(',')
      .map((part) => part.trim()).filter((part) => part && !proteinFreeIngredients.has(part)) || [];
    // A vegan menu label covers the entire dish. For unlabeled dishes, every potential
    // protein source must be identifiable before we attribute the total.
    const source = food.diets?.includes('vegan') ? 'Plant Protein (g)'
      : ingredients.length && keys.find((key) => ingredients.every((part) => proteinSources[key].has(part)));
    if (protein > 0 && !source) return derived;
    const amount = (key) => key === source ? protein : 0;
    if (keys.some((key) => values[key] !== null && values[key] !== amount(key))) return derived;
    for (const key of keys) {
      if (values[key] === null) derived[key] = amount(key);
    }
    return derived;
  }

  function readMacroDetails(food) {
    return Object.fromEntries(macroDetailKeys.map((name) => {
      if (name === 'Sugar (g)') return [name, nutrientValue(food, name) ?? nutrientValue(food, 'Sugars (g)')];
      // The report uses a trailing plus for some combined values. Keep those out of exact sums.
      if (name === 'Saturated Fat + Trans Fat (g)') {
        const raw = food.nutrition?.nutrients?.find((row) => row[0] === name)?.[1];
        if (String(raw).trim().endsWith('+')) return [name, null];
      }
      return [name, nutrientValue(food, name)];
    }));
  }

  function matchingDiningFood(entry) {
    const { meal } = entry;
    if (!Object.hasOwn(window.nutritionMenus, meal) ||
        typeof entry.key !== 'string' || !entry.key.startsWith(`${meal}:`) || !entry.key.endsWith(':each')) {
      return;
    }

    // Recalculate older logs only when their original menu portion can be verified.
    const station = entry.key.split(':')[1];
    const { menu } = window.resolveNutritionMenu(meal, entry.date);
    if (!menu) return;
    const candidates = station === 'drink-station' ? window.nutritionDrinkStation?.entries : menu.stations[station];
    const catalog = window.nutritionMenus[meal].catalog;
    const matches = (candidates || []).flatMap((item) => {
      const sourceName = catalog[item.food]?.sourceName;
      if (!sourceName || entry.key !== [meal, station, sourceName, item.serving, 'each'].join(':')) return [];
      const sourceDate = menu.stationSourceDates?.[station] || menu.sourceDate || entry.date;
      const lookup = JSON.stringify([sourceDate, meal, station, item.food, item.serving]);
      const id = item.nutritionId || window.nutritionFacts.bindings[lookup];
      return id ? [{ id, diets: item.diets }] : [];
    });
    const id = matches[0]?.id;
    if (!id || matches.some((match) => match.id !== id)) return;
    const nutrition = window.nutritionFacts.records[id];
    const diets = matches.every((match) => match.diets?.includes('vegan')) ? ['vegan'] : [];
    const food = { nutrition, diningCommonsMeal: meal, diets };
    if (nutrition && Number(nutrition.calories) === entry.calories &&
        macroTotalKeys.every((key, index) => nutrient(food, key) === entry.macros?.[index])) return food;
  }

  function recoverMacroDetails(entry) {
    if (Object.hasOwn(entry.nutrients || {}, macroTotalKeys[0])) return entry.nutrients;
    const food = matchingDiningFood(entry);
    if (!food) return entry.nutrients;
    const details = readMacroDetails(food);
    for (const name of macroDetailKeys) {
      if (Number.isFinite(entry.nutrients?.[name])) details[name] = entry.nutrients[name];
    }
    return { ...entry.nutrients, ...details, ...deriveMacroDetails(food, details) };
  }

  function recoverMicronutrients(entry) {
    if (entry.micronutrientEstimates) return entry;
    const food = matchingDiningFood(entry);
    if (!food) return entry;
    const { nutrients, micronutrientEstimates } = micronutrientsFor(food);
    for (const [key, value] of Object.entries(entry.nutrients || {})) {
      if (Number.isFinite(value)) nutrients[key] = value;
    }
    return { ...entry, nutrients, micronutrientEstimates };
  }

  function renderMacroDetails(entries, days) {
    const sugarKey = 'Sugar (g)';
    const foods = entries.map((entry) => {
      const nutrients = recoverMacroDetails(entry) || {};
      const [carbs, fat, protein] = macroTotalKeys.map((key, index) =>
        Object.hasOwn(nutrients, key) ? nutrients[key] : entry.macros[index]);
      const fibre = entry.fibre;
      const sugar = nutrients[sugarKey];
      const reportedAddedSugar = nutrients['Added Sugars (g)'];
      const syrupSugar = nutrients['Sugar from Syrup (g)'] ?? 0;
      // When the split is unknown, count any known syrup first and divide the remaining
      // sugar equally. This fallback applies only to the report, keeping the food record intact.
      const addedSugar = reportedAddedSugar ?? (Number.isFinite(sugar) && sugar >= syrupSugar
        ? syrupSugar + (sugar - syrupSugar) / 2 : null);
      // Calculate natural sugar per food so the inputs always cover the same portion.
      const naturalSugar = Number.isFinite(sugar) && Number.isFinite(addedSugar) && addedSugar <= sugar
        ? sugar - addedSugar : null;
      const mono = nutrients['Monounsaturated Fat (g)'];
      const poly = nutrients['Polyunsaturated Fat (g)'];
      const unsaturatedFat = nutrients['Unsaturated Fat (g)'] ??
        (Number.isFinite(mono) && Number.isFinite(poly) ? mono + poly : null);
      const saturated = nutrients['Saturated Fat (g)'];
      const trans = nutrients['Trans Fat (g)'];
      const combined = nutrients['Saturated Fat + Trans Fat (g)'];
      const combinedFat = Number.isFinite(combined) && Number.isFinite(fat) && combined <= fat && saturated == null && trans == null
        ? combined : null;
      const otherCarbs = [carbs, fibre, sugar].every(Number.isFinite) && fibre + sugar <= carbs
        ? carbs - fibre - sugar : null;
      return { quantity: entry.quantity, nutrients: {
        ...nutrients, 'Natural Sugar (g)': naturalSugar, 'Added Sugars (g)': addedSugar,
        'Unsaturated Fat (g)': unsaturatedFat, 'Saturated Fat + Trans Fat (g)': combinedFat,
        'Total Carbohydrates (g)': carbs, 'Total Fat (g)': fat, 'Protein (g)': protein,
        'Dietary Fiber (g)': fibre, 'Other Carbohydrates (g)': otherCarbs,
      } };
    });
    function amount(key) {
      let subtotal = 0;
      let available = foods.length === 0;
      for (const { quantity, nutrients } of foods) {
        const value = nutrients[key];
        if (Number.isFinite(value)) {
          subtotal += value * quantity;
          available = true;
        } else if (key === 'Added Sugars (g)' && Number.isFinite(nutrients['Sugar from Syrup (g)'])) {
          subtotal += nutrients['Sugar from Syrup (g)'] * quantity;
          available = true;
        }
      }
      return { subtotal, available };
    }
    function grams({ subtotal, available }) {
      return available ? `${number(subtotal)} g` : 'Data Unavailable';
    }
    function legendRow({ name, colour, unprocessedShare }, value) {
      const definition = value === null ? '<dd hidden></dd>' : `<dd>${value}</dd>`;
      const swatchStyle = unprocessedShare === undefined ? '' : ` style="--unprocessed-meat-share: ${unprocessedShare}%"`;
      return `<div class="track-macro-tone-${colour}"${swatchStyle}><dt>${name}</dt>${definition}</div>`;
    }
    function composition(label, totalKey, parts, { showWeights = false, showEmptyBar = false, groupLegend } = {}) {
      const rows = parts.map(([name, key, colour, optional]) => ({ name, key, colour, optional, ...amount(key) }));
      const chartRows = rows.filter((row) => row.subtotal > 0);
      const chartTotal = chartRows.reduce((sum, row) => sum + row.subtotal, 0);
      const segments = chartRows.map(({ name, colour, subtotal }) =>
        `<span class="track-macro-tone-${colour}" title="${name}" style="width: ${subtotal / chartTotal * 100}%"></span>`).join('');
      const visibleRows = rows.filter((row) => !row.optional || row.subtotal > 0);
      const legend = groupLegend ? groupLegend(visibleRows) : visibleRows;
      return `
        <div class="track-macro-composition">
          <div class="track-macro-detail-line">
            <h4>${label}</h4>
            ${showWeights ? `<span class="track-macro-composition-total">${grams(amount(totalKey))}</span>` : ''}
          </div>
          ${segments || showEmptyBar ? `<div class="track-macro-bar" aria-hidden="true">${segments}</div>` : ''}
          <dl class="track-macro-detail-parts">
            ${legend.map((row) => legendRow(row, showWeights && row.key !== sugarKey ? grams(row) : null)).join('')}
          </dl>
        </div>`;
    }
    const fibreGoal = fibreGoalPerDay * days;
    const fibre = amount('Dietary Fiber (g)');
    const fibreProgress = Math.max(0, Math.min(100, fibre.subtotal / fibreGoal * 100));
    return `
      <div class="track-macro-breakdown">
        <section class="track-macro-detail">
          <h3>Carbohydrates</h3>
          ${/* Please do not delete. Keep this breakdown available to restore.
          composition('Total carbohydrates', 'Total Carbohydrates (g)', [
            ['Fibre', 'Dietary Fiber (g)', 'preferred'],
            ['Sugars', sugarKey, 'moderate'],
            ['Other carbohydrates', 'Other Carbohydrates (g)', 'related'],
          ], { showWeights: true })
          */ ''}
          <div class="track-macro-fibre">
            <dl class="track-macro-detail-line"><dt>Fibre goal</dt><dd>${grams(fibre)} / ${number(fibreGoal)} g</dd></dl>
            <div class="track-macro-bar" aria-hidden="true">
              <span class="track-macro-tone-preferred" style="width: ${fibreProgress}%"></span>
            </div>
          </div>
          ${composition('Sugar Breakdown', sugarKey, [
            ['Naturally occurring', 'Natural Sugar (g)', 'preferred'],
            ['Added sugars', 'Added Sugars (g)', 'moderate'],
          ], { showEmptyBar: true })}
        </section>
        <section class="track-macro-detail">
          <h3>Fats</h3>
          ${composition('Fat Breakdown', 'Total Fat (g)', [
            ['Unsaturated fat', 'Unsaturated Fat (g)', 'preferred'],
            ['Saturated fat', 'Saturated Fat (g)', 'moderate'],
            ['Saturated + trans fat', 'Saturated Fat + Trans Fat (g)', 'moderate', true],
            ['Trans fat', 'Trans Fat (g)', 'limit'],
          ])}
        </section>
        <section class="track-macro-detail">
          <h3>Proteins</h3>
          ${composition('Protein sources', 'Protein (g)', [
            ['Plant protein', 'Plant Protein (g)', 'preferred'],
            ['Unprocessed animal protein', 'Unprocessed Animal Protein (g)', 'related'],
            ['Processed meat protein', 'Processed Meat Protein (g)', 'limit'],
          ], {
            groupLegend: ([plant, unprocessed, processed]) => {
              const unprocessedGrams = Math.max(0, unprocessed.subtotal);
              const subtotal = unprocessedGrams + Math.max(0, processed.subtotal);
              return [plant, {
                name: 'Meat protein',
                colour: 'meat-protein',
                subtotal,
                available: unprocessed.available || processed.available,
                unprocessedShare: subtotal > 0 ? unprocessedGrams / subtotal * 100 : undefined,
              }];
            },
          })}
        </section>
      </div>`;
  }

  function renderHighlights(entries, definitions, days) {
    return definitions.map(([label, key, unit]) => {
      let total = 0;
      let known = 0;
      entries.forEach((entry) => {
        const reported = entry.nutrients?.[key];
        const value = Number.isFinite(reported) ? reported : entry.micronutrientEstimates?.[key];
        if (Number.isFinite(value)) {
          total += value * entry.quantity;
          known++;
        }
      });
      const missing = known < entries.length;
      const available = known > 0;
      const goal = dailyReferences[key] * days;
      const hasGoal = Number.isFinite(goal);
      const sodium = key === 'Sodium (mg)';
      const progress = Math.max(0, Math.min(100, total / goal * 100));
      const unavailable = entries.length ? 'Data unavailable' : '\u2014';
      const displayTotal = total > 0 && total < 0.1
        ? total.toLocaleString('en-US', { maximumSignificantDigits: 2 }) : number(total);
      const amount = available
        ? `${displayTotal}${!missing && hasGoal ? ` / ${number(goal)}` : ''} ${unit}`
        : unavailable;
      const bar = available && hasGoal
        ? `<div class="track-highlight-bar${sodium && total > goal ? ' is-over' : ''}" style="--progress: ${progress}%" role="progressbar" aria-label="${label}${sodium ? ' limit' : ''}" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(goal, Math.max(0, total))}" aria-valuetext="${amount}"><span></span></div>`
        : available ? '' : '<div class="track-highlight-bar is-unavailable" aria-hidden="true"></div>';
      return `<div class="track-highlight"><div class="track-highlight-heading"><span>${label}</span><strong>${amount}</strong></div>${bar}</div>`;
    }).join('');
  }

  function syncPeriodIndicator() {
    const label = periodTabs.querySelector('[aria-pressed="true"] span').getBoundingClientRect();
    const tabs = periodTabs.getBoundingClientRect();
    if (!tabs.width || !label.width) return;
    periodTabs.style.setProperty('--indicator-x', `${label.left - tabs.left - 8}px`);
    periodTabs.style.setProperty('--indicator-width', `${label.width + 16}px`);
  }
  new ResizeObserver(syncPeriodIndicator).observe(periodTabs);
  document.fonts.ready.then(syncPeriodIndicator);

  function startAdd(kind, meal, trigger) {
    pendingLogKind = kind;
    if (kind === 'drink' || kind === 'snack') {
      document.dispatchEvent(new CustomEvent('nutrition:openaddtray', {
        detail: { meal: kind === 'snack' ? 'Snack' : meal || 'All', kind, trigger: trigger || document.querySelector('.add-button') },
      }));
      return;
    }
    location.hash = 'menu';
    if (meal) document.querySelector(`#meal-picker-menu [data-meal="${meal}"]`)?.click();
  }
  document.addEventListener('nutrition:startadd', (event) => startAdd(event.detail.kind, undefined, event.detail.trigger));
  document.addEventListener('nutrition:openmeal', (event) => {
    pendingLogKind = event.detail.kind || null;
  });
  document.addEventListener('nutrition:mealpickerclose', () => { pendingLogKind = null; });
  const entryKind = (entry) => entry.kind || (entry.meal === 'Snack' ? 'snack' : entry.meal === 'Drink' ? 'drink' : 'meal');
  const foodOrder = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

  function renderEntries(target, entries, kind) {
    target.replaceChildren();
    const groups = new Map();
    if (kind === 'meal') ['Breakfast', 'Lunch', 'Dinner'].forEach((meal) => groups.set(meal, []));
    else groups.set(kind === 'snack' ? 'Snacks' : 'Drinks', []);
    entries.forEach((entry) => {
      const label = `${period === 'week' ? `${dateFormat.format(parseDate(entry.date))} · ` : ''}${kind === 'meal' ? entry.meal : kind === 'snack' ? 'Snacks' : 'Drinks'}`;
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(entry);
    });
    groups.forEach((items, label) => {
      items.sort((a, b) =>
        foodOrder.compare(a.ingredientGroup?.name || a.name, b.ingredientGroup?.name || b.name)
        || foodOrder.compare(a.name, b.name)
        || foodOrder.compare(a.key, b.key));
      const group = document.createElement('div');
      group.className = 'track-meal-group';
      const groupKey = `${selected}-${kind}-${label}`;
      group.dataset.trackGroup = groupKey;
      const isExpanded = expandedGroups.get(groupKey) ?? items.length > 0;
      const panelId = `track-items-${kind}-${groups.size}-${[...groups.keys()].indexOf(label)}`;
      const header = document.createElement('div');
      header.className = 'track-meal-header';
      const heading = document.createElement(kind === 'meal' ? 'h3' : 'h2');
      if (kind !== 'meal') heading.id = `track-${kind === 'snack' ? 'snacks' : 'drinks'}-title`;
      const toggle = document.createElement('button');
      toggle.className = 'track-meal-toggle';
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', String(isExpanded));
      toggle.setAttribute('aria-controls', panelId);
      const title = document.createElement('span');
      title.textContent = label;
      toggle.append(title);
      toggle.insertAdjacentHTML('beforeend', '<svg class="icon" aria-hidden="true"><use href="#expand-more"/></svg>');
      heading.append(toggle);
      const add = document.createElement('button');
      add.className = 'track-add';
      add.type = 'button';
      add.setAttribute('aria-label', `Add to ${label}`);
      add.setAttribute('aria-haspopup', 'dialog');
      add.setAttribute('aria-controls', 'add-meal-dialog');
      add.setAttribute('aria-expanded', 'false');
      add.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#plus"/></svg>';
      add.addEventListener('click', () => {
        pendingLogKind = kind;
        document.dispatchEvent(new CustomEvent('nutrition:openaddtray', {
          detail: { meal: kind === 'meal' ? label : 'All', kind, trigger: add },
        }));
      });
      header.append(heading, add);
      const itemsPanel = document.createElement('div');
      itemsPanel.id = panelId;
      itemsPanel.className = 'track-meal-items';
      itemsPanel.hidden = !isExpanded;
      itemsPanel.inert = !isExpanded;
      let panelAnimation;
      toggle.addEventListener('click', () => {
        const expanded = toggle.getAttribute('aria-expanded') === 'true';
        const startHeight = itemsPanel.getBoundingClientRect().height;
        const startOpacity = itemsPanel.hidden ? 0 : getComputedStyle(itemsPanel).opacity;
        panelAnimation?.cancel();
        expandedGroups.set(groupKey, !expanded);
        toggle.setAttribute('aria-expanded', String(!expanded));
        itemsPanel.inert = expanded;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          itemsPanel.hidden = expanded;
          return;
        }
        itemsPanel.hidden = false;
        const animation = itemsPanel.animate([
          { height: `${startHeight}px`, opacity: startOpacity, overflow: 'hidden' },
          { height: expanded ? '0px' : `${itemsPanel.scrollHeight}px`, opacity: expanded ? 0 : 1, overflow: 'hidden' },
        ], { duration: 240, easing: 'cubic-bezier(.2, 0, 0, 1)', fill: 'both' });
        panelAnimation = animation;
        animation.onfinish = () => {
          if (panelAnimation !== animation) return;
          itemsPanel.hidden = expanded;
          animation.cancel();
          panelAnimation = null;
        };
      });
      group.append(header, itemsPanel);
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'track-empty';
        empty.textContent = kind === 'meal'
          ? `No foods logged for ${label.toLowerCase()} yet.`
          : `No ${label.toLowerCase()} logged yet.`;
        itemsPanel.append(empty);
      }
      const ingredientCards = new Map();
      items.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'menu-food track-food';
        if (entry.image && /^[\w.-]+$/.test(entry.image)) {
          const photo = document.createElement('img');
          photo.src = `assets/foods/${entry.image}`;
          photo.alt = '';
          row.append(photo);
        } else {
          const placeholder = document.createElement('span');
          placeholder.className = 'food-thumbnail food-thumbnail--placeholder';
          placeholder.setAttribute('aria-hidden', 'true');
          const icon = entry.category === 'Smoothies' ? 'drink' : entry.category === 'Bakery' ? 'cookie' : 'plate';
          placeholder.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${icon}"/></svg>`;
          row.append(placeholder);
        }
        const text = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = entry.name;
        const sizeSuffix = ` · ${entry.serving.split(',')[0].trim()}`;
        if ((entry.ingredientGroup?.location === 'Starbucks' || entry.key?.includes(':starbucks-'))
          && entry.serving.includes(',') && entry.name.endsWith(sizeSuffix)) {
          name.textContent = entry.name.slice(0, -sizeSuffix.length);
        }
        const serving = document.createElement('span');
        serving.className = 'track-food-serving';
        serving.textContent = entry.quantity === 1 ? entry.serving : `${number(entry.quantity)} servings · ${entry.serving}`;
        text.append(name, serving);
        row.append(text);
        const button = document.createElement('button');
        button.className = 'food-quantity track-edit';
        button.type = 'button';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', 'portion-dialog');
        button.setAttribute('aria-label', `Edit ${entry.name} quantity, ${entry.quantity} servings`);
        const amount = document.createElement('span');
        amount.className = 'food-quantity-value';
        amount.textContent = number(entry.quantity);
        amount.classList.toggle('food-quantity-value--compact', amount.textContent.length > 1);
        button.prepend(amount);
        button.addEventListener('click', () => openQuantityEditor(entry, button));
        const remove = document.createElement('button');
        remove.className = 'track-delete';
        remove.type = 'button';
        remove.dataset.deleteId = deleteId(entry);
        remove.dataset.entryName = entry.name;
        remove.setAttribute('aria-label', `Delete ${entry.name}`);
        remove.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#delete"/></svg>';
        remove.addEventListener('click', (event) => {
          if (selectingDeletes) {
            const id = deleteId(entry);
            if (selectedDeletes.has(id)) selectedDeletes.delete(id);
            else selectedDeletes.add(id);
            syncDeleteSelection();
            return;
          }
          const index = [...itemsPanel.querySelectorAll('.track-delete')].indexOf(remove);
          setReportQuantity(entry, 0);
          persistEntries();
          render();
          const updated = document.getElementById(panelId);
          const remaining = updated.querySelectorAll('.track-delete');
          const next = remaining[Math.min(index, remaining.length - 1)];
          (next || updated.previousElementSibling.querySelector('.track-add')).focus({ preventScroll: true });
        });
        row.append(button, remove);
        if (entry.ingredientGroup) {
          const ingredientGroup = entry.ingredientGroup;
          const key = JSON.stringify([entry.date, ingredientGroup.meal || entry.meal, ingredientGroup.station || ingredientGroup.name]);
          let ingredientItems = ingredientCards.get(key);
          if (!ingredientItems) {
            const card = document.createElement('section');
            card.className = 'track-combo';
            const heading = document.createElement('h4');
            heading.className = 'track-combo-title';
            heading.textContent = ingredientGroup.name;
            ingredientItems = document.createElement('div');
            ingredientItems.className = 'track-combo-items';
            card.append(heading, ingredientItems);
            ingredientCards.set(key, ingredientItems);
            const slot = document.createElement('div');
            slot.className = 'track-combo-slot';
            slot.append(card);
            itemsPanel.append(slot);
          }
          if (ingredientGroup.location === 'Starbucks') {
            const prefix = `${ingredientGroup.name} · `;
            if (name.textContent.startsWith(prefix)) name.textContent = name.textContent.slice(prefix.length);
            const base = name.textContent === ingredientGroup.name;
            row.dataset.productBase = String(base);
            if (base) ingredientItems.insertBefore(row, ingredientItems.querySelector('[data-product-base="false"]'));
            else ingredientItems.append(row);
            const card = ingredientItems.closest('.track-combo');
            card.setAttribute('aria-label', ingredientGroup.name);
            card.querySelector('.track-combo-title').hidden = Boolean(ingredientItems.querySelector('[data-product-base="true"]'));
          } else ingredientItems.append(row);
        } else itemsPanel.append(row);
      });
      target.append(group);
    });
    syncDeleteSelection();
  }

  function syncSummaryIndicator(animate) {
    const pages = document.querySelector('.track-summary-pages');
    const indicator = document.querySelector('.track-summary-indicator');
    const bounds = indicator.getBoundingClientRect();
    const parent = pages.getBoundingClientRect();
    const start = bounds.left - parent.left - parent.width / 2;
    const target = (summaryPage - 1) * 16 - 7.5;
    const left = (value) => `calc(50% + ${value}px)`;
    summaryIndicatorAnimation?.cancel();
    indicator.style.left = left(target);
    indicator.style.width = '15px';
    if (!animate || pages.hidden || !bounds.width || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The leading edge reaches the next dot before the trailing edge catches up.
    const bridgeLeft = Math.min(start, target);
    const bridgeRight = Math.max(start + bounds.width, target + 15);
    const animation = indicator.animate([
      { left: left(start), width: `${bounds.width}px`, offset: 0 },
      { left: left(bridgeLeft), width: `${bridgeRight - bridgeLeft}px`, offset: .5 },
      { left: left(target), width: '15px', offset: 1 },
    ], { duration: 360, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' });
    summaryIndicatorAnimation = animation;
    animation.onfinish = () => {
      if (summaryIndicatorAnimation !== animation) return;
      animation.cancel();
      summaryIndicatorAnimation = null;
    };
  }

  function macroTotals(entries) {
    const totals = [0, 0, 0];
    for (const entry of entries) {
      entry.macros.forEach((value, index) => { totals[index] += value * entry.quantity; });
    }
    return totals;
  }

  function macroRings(entries) {
    const totals = macroTotals(entries);
    return macroGoals.map(([label, goal], index) => {
      const total = Number(totals[index].toFixed(1));
      const value = number(total);
      const progress = Math.min(100, total / goal * 100);
      const reachedGoal = total >= goal;
      const check = reachedGoal ? `<svg class="macro-goal-check" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m4.5 11.5 5 5 10-10"/>
      </svg>` : '';
      return `<div class="macro">
        <div class="macro-ring" style="--progress: ${progress}%" role="img" aria-label="${label}: ${value} of ${goal} grams${reachedGoal ? ', goal reached' : ''}">
          <span>${value}g<small>of ${goal}g</small></span>
          ${check}
        </div>
        <span>${label}</span>
      </div>`;
    }).join('');
  }

  function render(animateIndicator = false) {
    summarySlideAnimations.forEach((animation) => animation.cancel());
    summarySlideAnimations = [];
    summaryAnimations.forEach((animation) => animation.cancel());
    summaryAnimations = [];
    const isWeek = period === 'week';
    content.querySelector('.track-report').hidden = isWeek;
    content.querySelector('.track-week-placeholder').hidden = !isWeek;
    periodTabs.querySelectorAll('[data-period]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.period === period)));
    syncPeriodIndicator();
    const rings = macroRings(reportEntries(selected));
    homeMacros.innerHTML = rings;
    if (isWeek) return;
    const dates = reportDates();
    const entries = dates.flatMap((date) => reportEntries(date).map((entry) => ({ ...entry, date })));
    const format = (date) => dateFormat.format(parseDate(date));
    document.querySelector('#track-report-date').textContent = period === 'day' ? `Report for ${format(selected)}` : `${format(dates[0])} – ${format(dates[6])}`;
    ['previous', 'next'].forEach((direction) => document.querySelector(`.track-${direction}`).setAttribute('aria-label', `${direction === 'previous' ? 'Previous' : 'Next'} ${period}`));
    document.querySelector('#track-macro-title').textContent = ['Your Macro Nutrients', 'Your Vitamins', 'Your Minerals'][summaryPage];
    const macros = document.querySelector('.track-macros');
    macros.innerHTML = rings;
    macros.style.visibility = summaryPage === 0 ? 'visible' : 'hidden';
    macros.setAttribute('aria-hidden', String(summaryPage !== 0));
    macros.inert = summaryPage !== 0;
    const alternate = document.querySelector('.track-summary-alt');
    alternate.hidden = summaryPage === 0;
    const vitamins = summaryPage === 1;
    const definitions = vitamins ? highlightedVitamins : highlightedMinerals;
    const highlights = summaryPage === 0 ? [] : entries.map(recoverMicronutrients);
    alternate.innerHTML = summaryPage === 0 ? '' : renderHighlights(highlights, definitions.slice(0, 4), dates.length);
    const details = document.querySelector('#track-nutrient-details');
    details.innerHTML = summaryPage === 0
      ? renderMacroDetails(entries, dates.length)
      : renderHighlights(highlights, definitions.slice(4), dates.length);
    details.hidden = !summaryExpanded;
    details.inert = !summaryExpanded;
    document.querySelector('.track-summary-pages').hidden = summaryExpanded;
    const more = document.querySelector('.track-more');
    more.setAttribute('aria-expanded', String(summaryExpanded));
    more.querySelector('span').textContent = summaryExpanded ? 'Less' : ['More', 'All vitamins', 'All minerals'][summaryPage];
    document.querySelector('.track-summary-previous').disabled = summaryPage === 0;
    document.querySelector('.track-summary-next').disabled = summaryPage === 2;
    document.querySelectorAll('.track-summary-pages span').forEach((dot, index) => dot.classList.toggle('is-active', index === summaryPage));
    syncSummaryIndicator(animateIndicator);
    const meals = entries.filter((entry) => entryKind(entry) === 'meal');
    renderEntries(document.querySelector('.track-meal-list'), meals, 'meal');
    renderEntries(document.querySelector('.track-snack-list'), entries.filter((entry) => entryKind(entry) === 'snack'), 'snack');
    renderEntries(document.querySelector('.track-drink-list'), entries.filter((entry) => entryKind(entry) === 'drink'), 'drink');
    if (!notesDialog.open) note.value = dayLog(selected).note || '';
    const hasNote = Boolean(dayLog(selected).note?.trim());
    notesPreview.textContent = hasNote ? 'View note' : 'Add a note';
    notesTrigger.querySelector('use').setAttribute('href', hasNote ? '#edit' : '#plus');
    notesTrigger.setAttribute('aria-label', `${dayLog(selected).note?.trim() ? 'Edit' : 'Write'} notes for ${format(selected)}`);
    document.querySelector('#track-notes-title').textContent = period === 'week' ? `Notes · ${format(selected)}` : 'Notes';
  }

  let periodAnimation;
  let dateAnimation;
  function renderDateChange() {
    dateAnimation?.cancel();
    periodAnimation?.cancel();
    if (content.hidden || period === 'week' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      render();
      return;
    }
    const report = content.querySelector('.track-report');
    const outgoing = report.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 90, easing: 'ease-out', fill: 'forwards',
    });
    dateAnimation = outgoing;
    outgoing.onfinish = () => {
      if (dateAnimation !== outgoing) return;
      render();
      outgoing.cancel();
      dateAnimation = report.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 120, easing: 'ease-out',
      });
    };
  }
  function selectPeriod(next) {
    if (next === period) return;
    setDeleteSelection(false);
    periodTabs.classList.add('is-switching');
    const direction = next === 'week' ? 1 : -1;
    period = next;
    document.dispatchEvent(new CustomEvent('nutrition:periodchange'));
    periodAnimation?.cancel();
    dateAnimation?.cancel();
    render();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      periodAnimation = content.querySelector(period === 'week' ? '.track-week-placeholder' : '.track-report').animate([
        { opacity: .6, transform: `translateX(${direction * 24}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 240, easing: 'cubic-bezier(.2, 0, 0, 1)' });
    }
  }
  content.querySelectorAll('[data-period]').forEach((button) => button.addEventListener('click', () => selectPeriod(button.dataset.period)));

  function stepReportDate(direction) {
    const step = direction === 'previous' ? -1 : 1;
    const date = dateKey(addDays(parseDate(selected), step * (period === 'week' ? 7 : 1)));
    document.dispatchEvent(new CustomEvent('nutrition:selectdate', { detail: { date } }));
  }
  ['previous', 'next'].forEach((direction) => document.querySelector(`.track-${direction}`).addEventListener('click', () => stepReportDate(direction)));

  // Keep vertical touch scrolling native; emulate vertical drags only for a mouse.
  let trackSwipe;
  let suppressSwipeClick = false;
  content.addEventListener('pointerdown', (event) => {
    suppressSwipeClick = false;
    if (!event.isPrimary) { trackSwipe = null; return; }
    if (event.button !== 0 || event.target.closest('input, textarea, select, [contenteditable="true"], .calendar-dropdown')) return;
    trackSwipe = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      mouse: event.pointerType === 'mouse',
      scrollTop: content.scrollTop, axis: null,
      summary: Boolean(event.target.closest('.track-macro-card')),
    };
  });
  content.addEventListener('pointermove', (event) => {
    if (!trackSwipe || event.pointerId !== trackSwipe.id) return;
    const dx = event.clientX - trackSwipe.x;
    const dy = event.clientY - trackSwipe.y;
    if (!trackSwipe.axis) {
      const horizontal = Math.abs(dx);
      const vertical = Math.abs(dy);
      if (horizontal >= 12 && horizontal > vertical) trackSwipe.axis = 'horizontal';
      else if (vertical >= 6 && vertical >= horizontal) trackSwipe.axis = 'vertical';
      else return;
      if (trackSwipe.axis === 'vertical' && !trackSwipe.mouse) return;
      content.setPointerCapture(event.pointerId);
    }
    if (trackSwipe.axis === 'vertical' && !trackSwipe.mouse) return;
    if (event.cancelable) event.preventDefault();
    if (trackSwipe.axis === 'vertical') content.scrollTop = trackSwipe.scrollTop - dy;
  });
  function finishTrackSwipe(event) {
    if (!trackSwipe || event.pointerId !== trackSwipe.id) return;
    const swipe = trackSwipe;
    trackSwipe = null;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    suppressSwipeClick = Boolean(swipe.axis) || Math.max(Math.abs(dx), Math.abs(dy)) >= 8;
    if (content.hasPointerCapture(event.pointerId)) content.releasePointerCapture(event.pointerId);
    if (event.type === 'pointerup' && swipe.axis === 'horizontal' && Math.abs(dx) >= 28) {
      const direction = dx < 0 ? 'next' : 'previous';
      if (swipe.summary) selectSummary(direction);
      else if (!report.hidden) stepReportDate(direction);
    }
  }
  content.addEventListener('pointerup', finishTrackSwipe);
  content.addEventListener('pointercancel', finishTrackSwipe);
  content.addEventListener('lostpointercapture', (event) => {
    if (event.target === content) trackSwipe = null;
  });
  content.addEventListener('click', (event) => {
    if (!suppressSwipeClick || event.detail === 0) return;
    suppressSwipeClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  function selectSummary(direction) {
    const step = direction === 'previous' ? -1 : 1;
    const next = Math.max(0, Math.min(2, summaryPage + step));
    if (next === summaryPage) return;
    const body = document.querySelector('.track-summary-overview');
    const title = document.querySelector('#track-macro-title');
    const outgoingOpacity = getComputedStyle(body).opacity;
    summarySlideAnimations.forEach((animation) => animation.cancel());
    summarySlideAnimations = [];
    summaryPage = next;
    summaryExpanded = false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      render();
      return;
    }
    const outgoing = [body, title].map((element) => element.animate([
      { opacity: outgoingOpacity, transform: 'translateX(0)' },
      { opacity: 0, transform: `translateX(${-step * 8}px)` },
    ], { duration: 100, easing: 'ease-out', fill: 'both' }));
    summarySlideAnimations = outgoing;
    outgoing[0].onfinish = () => {
      if (!summarySlideAnimations.includes(outgoing[0])) return;
      render(true);
      const incoming = [body, title].map((element) => element.animate([
        { opacity: 0, transform: `translateX(${step * 8}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 240, easing: 'cubic-bezier(.2, 0, 0, 1)', fill: 'both' }));
      summarySlideAnimations = incoming;
      summarySlideAnimations.forEach((animation) => {
        animation.onfinish = () => {
          if (!summarySlideAnimations.includes(animation)) return;
          animation.cancel();
          summarySlideAnimations = summarySlideAnimations.filter((current) => current !== animation);
        };
      });
    };
  }
  ['previous', 'next'].forEach((direction) => document.querySelector(`.track-summary-${direction}`).addEventListener('click', () => selectSummary(direction)));
  function toggleSummary() {
    const details = document.querySelector('#track-nutrient-details');
    const pages = document.querySelector('.track-summary-pages');
    const elements = [details, pages];
    const starts = elements.map((element) => ({
      height: element.hidden ? 0 : element.getBoundingClientRect().height,
      margin: element.hidden ? '0px' : getComputedStyle(element).marginTop,
      opacity: element.hidden ? 0 : getComputedStyle(element).opacity,
      transform: element.hidden ? 'scale(.65)' : getComputedStyle(element).transform,
    }));
    summaryAnimations.forEach((animation) => animation.cancel());
    summaryAnimations = [];
    summaryExpanded = !summaryExpanded;
    details.inert = !summaryExpanded;
    const more = document.querySelector('.track-more');
    more.setAttribute('aria-expanded', String(summaryExpanded));
    more.querySelector('span').textContent = summaryExpanded ? 'Less' : ['More', 'All vitamins', 'All minerals'][summaryPage];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    elements.forEach((element, index) => {
      const visible = index === 0 ? summaryExpanded : !summaryExpanded;
      if (reducedMotion) {
        element.hidden = !visible;
        return;
      }
      element.hidden = false;
      const frames = index === 1 ? [
        { height: `${starts[index].height}px`, marginTop: starts[index].margin, opacity: starts[index].opacity, transform: starts[index].transform, overflow: 'hidden', offset: 0 },
        { height: visible ? `${element.scrollHeight}px` : `${starts[index].height}px`, marginTop: visible ? '16px' : starts[index].margin, opacity: 0, transform: 'scale(.65)', overflow: 'hidden', offset: visible ? .55 : .45 },
        { height: visible ? `${element.scrollHeight}px` : '0px', marginTop: visible ? '16px' : '0px', opacity: visible ? 1 : 0, transform: visible ? 'scale(1)' : 'scale(.65)', overflow: 'hidden', offset: 1 },
      ] : [
        { height: `${starts[index].height}px`, marginTop: starts[index].margin, opacity: starts[index].opacity, overflow: 'hidden' },
        { height: visible ? `${element.scrollHeight}px` : '0px', marginTop: visible ? '16px' : '0px', opacity: visible ? 1 : 0, overflow: 'hidden' },
      ];
      const animation = element.animate(frames, { duration: 280, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' });
      summaryAnimations.push(animation);
      animation.onfinish = () => {
        if (!summaryAnimations.includes(animation)) return;
        element.hidden = !visible;
        animation.cancel();
        summaryAnimations = summaryAnimations.filter((current) => current !== animation);
      };
    });
  }
  document.querySelector('.track-more').addEventListener('click', toggleSummary);
  document.querySelectorAll('[data-track-add]').forEach((button) => {
    button.addEventListener('click', () => startAdd(button.dataset.trackAdd));
  });
  window.addEventListener('hashchange', () => {
    setDeleteSelection(false);
    periodTabs.classList.remove('is-switching');
    if (location.hash !== '#menu') pendingLogKind = null;
  });
  notesTrigger.addEventListener('click', () => {
    if (notesDialog.open || closingNotes) return;
    notesDate = selected;
    note.value = dayLog(notesDate).note || '';
    note.setAttribute('aria-label', `Notes for ${dateFormat.format(parseDate(notesDate))}`);
    document.querySelector('#track-note-editor-title').textContent = `Notes \u00b7 ${dateFormat.format(parseDate(notesDate))}`;
    status.textContent = '';
    notesDialog.showModal();
    notesTrigger.setAttribute('aria-expanded', 'true');
    note.focus({ preventScroll: true });
  });
  async function closeNotes() {
    if (!notesDialog.open || closingNotes) return;
    closingNotes = true;
    notesDialog.classList.add('is-closing');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await Promise.all(notesDialog.getAnimations().map((animation) => animation.finished.catch(() => {})));
    }
    notesDialog.close();
    notesDialog.classList.remove('is-closing');
    closingNotes = false;
  }
  notesDialog.querySelector('.track-notes-close').addEventListener('click', closeNotes);
  notesDialog.querySelector('.track-notes-save').addEventListener('click', () => {
    dayLog(notesDate || selected).note = note.value;
    status.textContent = persist() ? 'Saved' : status.textContent;
    closeNotes();
  });
  notesDialog.addEventListener('cancel', (event) => { event.preventDefault(); closeNotes(); });
  notesDialog.addEventListener('close', () => {
    notesTrigger.setAttribute('aria-expanded', 'false');
    render();
    if (!content.hidden) notesTrigger.focus({ preventScroll: true });
  });
  note.addEventListener('input', () => {
    dayLog(notesDate || selected).note = note.value;
    status.textContent = persist() ? 'Saved' : status.textContent;
  });
  document.addEventListener('nutrition:datechange', (event) => {
    const changed = selected !== event.detail.date;
    if (changed) setDeleteSelection(false);
    selected = event.detail.date;
    status.textContent = '';
    if (changed) renderDateChange();
    else render();
  });
  document.addEventListener('nutrition:viewtracked', (event) => {
    const { date, groups } = event.detail;
    const groupKeys = groups.map(({ kind, meal }) => `${date}-${kind}-${kind === 'meal' ? meal : kind === 'snack' ? 'Snacks' : 'Drinks'}`);
    groupKeys.forEach((key) => expandedGroups.set(key, true));
    if (period !== 'day') selectPeriod('day');
    document.dispatchEvent(new CustomEvent('nutrition:selectdate', { detail: { date } }));
    dateAnimation?.cancel();
    render();
    const reveal = () => requestAnimationFrame(() => {
      const group = [...content.querySelectorAll('.track-meal-group')].find((element) => element.dataset.trackGroup === groupKeys[0]);
      if (!group) return;
      group.querySelector('.track-meal-toggle').focus({ preventScroll: true });
      group.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    if (location.hash === '#track') reveal();
    else {
      window.addEventListener('hashchange', reveal, { once: true });
      location.hash = 'track';
    }
  });
  function createLogEntry(key, food, amount, kind) {
    const macroDetails = readMacroDetails(food);
    const estimated = deriveMacroDetails(food, macroDetails);
    // The default serving uses the published portion. The portion picker can also log a custom unit.
    const portion = food.diningCommonsMeal && !key.endsWith(':each') ? food.serving : food.nutrition?.portion;
    const { nutrients, micronutrientEstimates } = micronutrientsFor(food, portion);
    return { key, name: food.name, image: food.image, meal: food.meal, category: food.category,
      kind, serving: food.serving, quantity: amount, ingredientGroup: food.ingredientGroup,
      macros: macroTotalKeys.map((name) => nutrient(food, name)),
      calories: Number(food.nutrition?.calories) || 0, fibre: nutrientValue(food, 'Dietary Fiber (g)'),
      nutrients: { ...nutrients, ...macroDetails, ...estimated }, micronutrientEstimates,
      estimatedMacroDetails: Object.keys(estimated),
    };
  }

  document.addEventListener('nutrition:logchange', (event) => {
    const { date, key, food, quantity: amount, kind } = event.detail;
    const log = dayLog(date);
    if (!food) {
      const entry = log.entries.find((item) => item.key === key);
      if (entry) {
        entry.quantity = amount;
        persistEntries();
        render();
      }
      return;
    }
    const logKind = kind || pendingLogKind || (/smoothie|beverage|drink/i.test(food.category || '') ? 'drink' : food.meal === 'Snack' ? 'snack' : food.meal === 'Drink' ? 'drink' : 'meal');
    const wasEmpty = !log.entries.some((entry) => entryKind(entry) === logKind
      && (logKind !== 'meal' || entry.meal === food.meal));
    if (amount > 0 && wasEmpty) {
      const label = logKind === 'meal' ? food.meal : logKind === 'snack' ? 'Snacks' : 'Drinks';
      expandedGroups.set(`${date}-${logKind}-${label}`, true);
    }
    log.entries = log.entries.filter((entry) => entry.key !== key);
    if (amount > 0) log.entries.push(createLogEntry(key, food, amount, logKind));
    persistEntries();
    render();
  });
  function openQuantityEditor(entry, trigger) {
    function saveQuantity(quantity) {
      setReportQuantity(entry, quantity);
      persistEntries();
      render();
    }
    window.openNutritionQuantityEditor({
      name: entry.name, quantity: entry.quantity, trigger, fixedServing: entry.serving,
      min: 0.25, max: Math.max(99, entry.quantity), step: 0.25,
      onSave: saveQuantity,
      onRemove: () => saveQuantity(0),
      focusFallback: () => {
        const row = [...content.querySelectorAll('.track-delete')]
          .find((button) => button.dataset.deleteId === deleteId(entry))?.closest('.track-food');
        const target = row?.querySelector('.track-edit') || content.querySelector('.track-add:not([hidden]), .track-empty-card');
        target?.focus({ preventScroll: true });
      },
    });
  }

  function loadPreloadedEntries() {
    for (const [date, meals] of Object.entries(window.nutritionPreloadedMeals || {})) {
      const entries = [];
      for (const [meal, foods] of Object.entries(meals)) {
        const catalog = window.nutritionMenus[meal]?.catalog;
        for (const { name, station, serving, sourceDate = date } of foods) {
          const { menu } = window.resolveNutritionMenu(meal, sourceDate);
          const item = menu?.stations[station]?.find((entry) =>
            catalog?.[entry.food]?.name === name && entry.serving === serving);
          if (!item) {
            console.warn('Preloaded meal item could not be matched:', date, meal, name, serving);
            continue;
          }
          const details = catalog[item.food];
          const photo = window.nutritionFoodPhotos?.[details.sourceName];
          const food = {
            name, meal, serving, image: photo?.image || details.image,
            category: item.category || details.category, diningCommonsMeal: meal,
            nutrition: window.resolveDiningNutrition(menu, meal, station, item),
          };
          const key = `preloaded:${meal}:${station}:${item.food}:${serving}:each`;
          entries.push({ ...createLogEntry(key, food, 1, 'meal'), preloaded: true });
        }
      }
      if (entries.length) preloadedEntries.set(date, entries);
    }
  }

  loadPreloadedEntries();
  render();
  notifyEntriesChange();
})();
