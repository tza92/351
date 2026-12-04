(() => {
  const app = document.querySelector('.app');
  const homeHeader = document.querySelector('.today-header');
  const homeContent = document.querySelector('.dashboard');
  const menuContent = document.querySelector('.menu-content');
  const trackContent = document.querySelector('.track-content');
  const socialContent = document.querySelector('.social-content');
  const mealSheet = document.querySelector('#add-meal-dialog');
  const selectionButton = mealSheet.querySelector('.add-meal-select');
  const selectionDone = mealSheet.querySelector('.add-meal-selection-done');
  const selectionCount = mealSheet.querySelector('.add-meal-selected-count');
  const menuSelection = document.createElement('div');
  menuSelection.className = 'menu-selection';
  menuSelection.hidden = true;
  menuSelection.setAttribute('role', 'group');
  menuSelection.setAttribute('aria-label', 'Item selection');
  menuSelection.innerHTML = `<div class="menu-selection-bar"><span class="menu-selection-count" role="status" aria-live="polite" aria-atomic="true">0 New Selected</span><button class="menu-selection-cancel track-notes-close" type="button" aria-label="Cancel selection"><svg class="icon" aria-hidden="true"><use href="#close"/></svg></button><button class="menu-selection-done track-notes-close" type="button" aria-label="Add selected items" disabled><svg class="icon" aria-hidden="true"><use href="#check"/></svg></button></div>`;
  // Reuse the tray's close artwork; its icon is an inline path rather than a symbol.
  menuSelection.querySelector('.menu-selection-cancel').replaceChildren(mealSheet.querySelector('.add-meal-close svg').cloneNode(true));
  menuContent.prepend(menuSelection);
  const menuSelectionCount = menuSelection.querySelector('.menu-selection-count');
  const menuSelectionDone = menuSelection.querySelector('.menu-selection-done');
  const menuSelectionCancel = menuSelection.querySelector('.menu-selection-cancel');
  const mealCloseButton = mealSheet.querySelector('.add-meal-close');
  const search = document.querySelector('#menu-search');
  const searchForm = search.closest('form');
  const clearSearch = searchForm.querySelector('.menu-search-clear');
  const submitSearch = searchForm.querySelector('.menu-search-submit');
  const list = document.querySelector('.menu-foods');
  const empty = document.querySelector('.menu-empty');
  const notice = document.querySelector('.menu-notice');
  const backToTop = document.querySelector('.menu-back-to-top');
  const portionDialog = document.querySelector('#portion-dialog');
  const nutritionDialog = document.querySelector('#nutrition-dialog');
  let lastNutritionButton;
  let nutritionFood;
  const favouriteButton = nutritionDialog.querySelector('.nutrition-favourite');
  const favourites = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem('nutrition-favourites') || '[]');
    if (Array.isArray(saved)) saved.filter((name) => typeof name === 'string').forEach((name) => favourites.add(name));
  } catch {}
  const portionUnit = document.querySelector('#portion-unit');
  const unitDialog = document.querySelector('#portion-unit-dialog');
  const unitToggle = document.querySelector('#portion-unit-toggle');
  const unitOptions = document.querySelector('#portion-unit-options');
  const unitButtons = [...unitOptions.querySelectorAll('[data-unit]')];
  const quantityInput = document.querySelector('#quantity-input');
  const quantityDecrease = portionDialog.querySelector('.quantity-decrease');
  const quantityIncrease = portionDialog.querySelector('.quantity-increase');
  const portionRemove = portionDialog.querySelector('.portion-remove');
  const { min: quantityMin, max: quantityMax, step: quantityStep } = quantityInput;
  let quantityEdit;
  const mealToggle = document.querySelector('.meal-picker-toggle');
  const mealMenu = document.querySelector('#meal-picker-menu');
  const mealOptions = [...mealMenu.querySelectorAll('[data-meal]')];
  const venueMenuOptions = mealMenu.querySelector('#menu-venue-options');
  const activeMenuOptions = () => selectedLocation === 'Dining Commons' ? diningMenuOptions : selectedLocation === 'Vending Machines' ? vendingMenuOptions : venueMenuOptions;
  const vendingMenuOptions = mealMenu.querySelector('#menu-vending-options');
  const diningMenuOptions = mealMenu.querySelector('#menu-dining-options');
  const otherMenuToggle = mealMenu.querySelector('.menu-other-toggle');
  const otherMenuOptions = mealMenu.querySelector('#menu-other-options');
  const visibleMenuOptions = () => [...mealMenu.querySelectorAll('button')].filter((button) => !button.closest('[hidden]'));
  const stationPicker = document.querySelector('.menu-stations');
  const filterDialog = document.querySelector('#menu-filter-dialog');
  const filterForm = filterDialog.querySelector('form');
  let menuFilters = { diet: 'any', meats: [], items: [] };
  const breakfastStations = [
    { id: 'rise-and-dine', name: 'Rise and Dine' },
    { id: 'create', name: 'Create' },
    { id: 'leaf-market', name: 'Leaf Market' },
    { id: 'drink-station', name: 'Drink Station' },
  ];
  const mainMealStations = [
    { id: 'global-eats', name: 'Global Eats' },
    { id: 'sprout', name: 'The Sprout' },
    { id: 'spoons-and-ladles', name: 'Spoons and Ladles' },
    { id: 'stacks', name: 'The Stacks' },
    { id: 'hot-plate', name: 'The Hot Plate (Teppanyaki)' },
    { id: 'yin-and-yum', name: 'Yin and Yum' },
    { id: 'fresh-bowl', name: 'Fresh Bowl' },
    { id: 'nori', name: 'Nori' },
    { id: 'leaf-market', name: 'Leaf Market' },
    { id: 'grill-house', name: 'Grill House' },
    { id: 'create', name: 'Create' },
    { id: 'al-forno', name: 'Al Forno' },
    { id: 'sweet-treats', name: 'Sweet Treats' },
    { id: 'drink-station', name: 'Drink Station' },
  ];
  const stationsByMeal = {
    Breakfast: breakfastStations,
    Lunch: mainMealStations,
    Dinner: mainMealStations,
    All: [...new Map([...breakfastStations, ...mainMealStations].filter((item) => item.id !== 'drink-station').map((item) => [item.id, item])).values(),
      { id: 'drink-station', name: 'Drink Station' }],
  };
  let selectedMeal = 'Breakfast';
  let mealDestination = selectedMeal;
  let drinkMenu = false;
  let snackMenu = false;
  let menuBeforeDrinks;

  function isDrink(food) {
    return food.isBeverage || food.station === 'drink-station' || /smoothie|beverage|drink/i.test(food.category || '');
  }

  function matchesMenuKind(food) {
    return drinkMenu ? isDrink(food) : !snackMenu || !isDrink(food);
  }

  function venueCatalogue(location = selectedLocation) {
    return location === 'Starbucks' ? window.nutritionStarbucks
      : location === 'Tim Hortons' ? window.nutritionTimHortons : undefined;
  }

  function hasVenueNutrition(food) {
    return Boolean(food.nutrition?.starbucks || food.nutrition?.timHortons);
  }

  function foodDestination(food) {
    const meal = food.logMeal || food.meal;
    return { meal, kind: meal === 'Snack' ? 'snack' : meal === 'Drink' ? 'drink'
      : hasVenueNutrition(food) ? 'meal' : undefined };
  }

  function syncMealHeading() {
    const vending = selectedLocation === 'Vending Machines';
    const label = vending ? drinkMenu ? 'Vending Drinks' : 'Vending Menu' : selectedLocation !== 'Dining Commons' ? selectedLocation : `${selectedMeal} ${drinkMenu ? 'Drinks' : 'Menu'}`;
    mealToggle.disabled = vending && mealSheet.open;
    document.querySelector('.meal-picker-label').textContent = label;
    mealOptions.forEach((option) => option.setAttribute('aria-checked', String(selectedLocation === 'Dining Commons' && option.dataset.meal === selectedMeal)));
    list.setAttribute('aria-label', snackMenu ? `${selectedLocation} snacks` : vending ? drinkMenu ? 'Vending Machine drinks' : 'Snack Machine snacks and candy' : venueCatalogue() ? `${selectedLocation} ${drinkMenu ? 'drinks' : 'food and drinks'}` : `${selectedMeal} ${drinkMenu ? 'drinks' : 'foods'}`);
    document.title = `${label} · Nutrition`;
  }

  function availableStations() {
    if (selectedLocation === 'Vending Machines') return window.nutritionVending.machines.filter((item) => !drinkMenu
      || window.nutritionVending.products.some((food) => food.station === item.id && isDrink(food)));
    if (venueCatalogue()) return venueCatalogue().categories.filter((item) =>
      (!drinkMenu || item.meal === 'Drink') && (!snackMenu || item.meal !== 'Drink'));
    if (snackMenu) return stationsByMeal[selectedMeal].filter((item) => item.id !== 'drink-station');
    if (!drinkMenu) return stationsByMeal[selectedMeal];
    const stations = stationsByMeal[selectedMeal].filter((item) => item.id !== 'drink-station'
      && visibleMeals().some((meal) => {
        const menu = window.resolveNutritionMenu(meal, selectedDate).menu;
        return menu?.stations[item.id]?.some((entry) => isDrink({
          category: entry.category || window.nutritionMenus[meal].catalog[entry.food]?.category,
        }));
      }));
    return [{ id: 'drink-station', name: 'Drink Station' }, ...stations];
  }

  function visibleMeals() {
    return selectedMeal === 'All' ? ['Breakfast', 'Lunch', 'Dinner'] : [selectedMeal];
  }

  function closeMealMenu(restoreFocus = false) {
    mealMenu.hidden = true;
    mealMenu.getAnimations().forEach((animation) => animation.cancel());
    diningMenuOptions.hidden = false;
    vendingMenuOptions.hidden = true;
    venueMenuOptions.hidden = true;
    otherMenuOptions.hidden = true;
    otherMenuToggle.setAttribute('aria-expanded', 'false');
    mealToggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) mealToggle.focus({ preventScroll: true });
  }

  function openMealMenu() {
    otherMenuToggle.hidden = mealSheet.open;
    const incoming = activeMenuOptions();
    [diningMenuOptions, vendingMenuOptions, venueMenuOptions, otherMenuOptions].forEach((group) => { group.hidden = group !== incoming; });
    mealMenu.hidden = false;
    mealToggle.setAttribute('aria-expanded', 'true');
    (incoming.querySelector('[aria-checked="true"]') || incoming.querySelector('button')).focus({ preventScroll: true });
  }

  mealToggle.addEventListener('click', () => {
    if (mealMenu.hidden) openMealMenu();
    else closeMealMenu();
  });
  mealToggle.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    openMealMenu();
  });
  mealOptions.forEach((option) => option.addEventListener('click', () => {
    selectedMeal = option.dataset.meal;
    if (selectedMeal !== 'All') mealDestination = selectedMeal;
    if (!mealSheet.open) {
      selectedLocation = 'Dining Commons';
      station = 'all';
      updateSheetLocation();
    }
    syncMealHeading();
    closeMealMenu(true);
    renderStations();
    updateFoods();
    filterFoods();
  }));
  function syncOtherMenu() {
    const options = locationOptions.map((locationOption) => otherMenuOptions.querySelector(`[data-menu-location="${locationOption.dataset.location}"]`));
    options.forEach((option) => option.setAttribute('aria-checked', String(option.dataset.menuLocation === selectedLocation)));
    const selected = options.find((option) => option.dataset.menuLocation === selectedLocation);
    otherMenuOptions.replaceChildren(selected, ...options.filter((option) => option !== selected));
  }

  function setMealMenuView(other) {
    mealMenu.getAnimations().forEach((animation) => animation.cancel());
    const previousHeight = mealMenu.getBoundingClientRect().height;
    if (other) syncOtherMenu();
    const incoming = other ? otherMenuOptions : activeMenuOptions();
    [diningMenuOptions, vendingMenuOptions, venueMenuOptions, otherMenuOptions].forEach((group) => { group.hidden = group !== incoming; });
    mealMenu.querySelectorAll('[aria-controls="menu-other-options"]').forEach((toggle) => toggle.setAttribute('aria-expanded', String(other)));
    (other ? incoming.querySelector('[aria-checked="true"]') || incoming.querySelector('button') : incoming.querySelector('[aria-controls="menu-other-options"]')).focus({ preventScroll: true });
    if (!reducedMotion.matches) {
      mealMenu.animate([
        { height: `${previousHeight}px` },
        { height: `${mealMenu.getBoundingClientRect().height}px` },
      ], { duration: 180, easing: 'ease-out' });
      incoming.getAnimations().forEach((animation) => animation.cancel());
      incoming.animate([
        { opacity: 0, transform: 'translateY(-8px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 180, easing: 'ease-out' });
    }
  }
  otherMenuToggle.addEventListener('click', () => setMealMenuView(true));
  mealMenu.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' && !otherMenuOptions.hidden) {
      event.preventDefault();
      setMealMenuView(false);
      return;
    }
    if (event.key === 'ArrowRight' && document.activeElement.matches('[aria-controls="menu-other-options"]')) {
      event.preventDefault();
      setMealMenuView(true);
      return;
    }
    const options = visibleMenuOptions();
    const index = options.indexOf(document.activeElement);
    let next;
    if (event.key === 'ArrowDown') next = (index + 1) % options.length;
    if (event.key === 'ArrowUp') next = (index - 1 + options.length) % options.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = options.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      options[next].focus();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !mealMenu.hidden) {
      event.preventDefault();
      closeMealMenu(true);
    }
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.meal-picker')) closeMealMenu();
  });
  document.addEventListener('focusin', (event) => {
    if (!event.target.closest('.meal-picker')) closeMealMenu();
  });
  const foodState = new Map();
  const collapsedStations = new Set();
  let foods = [];
  let selectingFoods = false;
  const selectedFoods = new Map();
  const expandedMenuProducts = new Set();
  const expandedSheetProducts = new Set();
  const starbucksOptionCounts = new Map();
  for (const food of [...window.nutritionStarbucks.products, ...window.nutritionStarbucksAddins]) {
    const key = starbucksProductKey(food);
    starbucksOptionCounts.set(key, (starbucksOptionCounts.get(key) || 0) + 1);
  }
  let nextProductOptionsId = 0;
  const originalSelections = new Map();
  let selectedDate = app.dataset.selectedDate;
  const menuDate = document.querySelector('.menu-date');
  const sectionTitle = document.querySelector('#menu-section-title');
  const dateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  let station = 'all';
  let noticeTimeout;
  let noticeClearTimeout;
  let currentPage;
  function syncFramePage() {
    const tabSelecting = (currentPage === 'menu' && menuContent.classList.contains('is-selecting'))
      || (currentPage === 'track' && trackContent.classList.contains('is-selecting'));
    document.querySelector('.bottom-nav').inert = tabSelecting
      || Boolean(document.querySelector('#add-tray[open].is-selecting'));
    if (window.parent === window) return;
    const origin = location.protocol === 'file:' ? '*' : location.origin;
    window.parent.postMessage({ type: 'app-page-state', page: currentPage,
      tabSelecting }, origin);
  }
  window.addEventListener('load', syncFramePage);
  new MutationObserver(syncFramePage).observe(trackContent, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(syncFramePage).observe(document.querySelector('#add-tray'), {
    attributes: true, attributeFilter: ['class', 'open'],
  });
  let pageAnimations = [];
  let foodAnimation;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function cancelPageAnimations() {
    pageAnimations.forEach((animation) => animation.cancel());
    pageAnimations = [];
    foodAnimation?.cancel();
  }

  reducedMotion.addEventListener('change', (event) => {
    if (event.matches) cancelPageAnimations();
  });

  function syncBackToTop() {
    const stationHeadingProgress = currentPage === 'menu' && !mealSheet.open && station !== 'all'
      ? Math.min(1, Math.max(0, (menuContent.getBoundingClientRect().top - stationPicker.getBoundingClientRect().bottom) / 44))
      : 0;
    menuContent.style.setProperty('--station-heading-progress', stationHeadingProgress);
    menuContent.classList.toggle('has-scrolled-station-tabs', stationHeadingProgress > 0);
    const menuTop = menuContent.getBoundingClientRect().top;
    menuContent.querySelectorAll('.menu-station-heading').forEach((heading) => {
      const progress = currentPage === 'menu' && !mealSheet.open
        ? heading.classList.contains('is-selected-station') ? stationHeadingProgress
          : Math.min(1, Math.max(0, (menuTop - heading.parentElement.getBoundingClientRect().top) / 44))
        : 0;
      heading.style.setProperty('--heading-bar-progress', progress);
      heading.classList.toggle('has-top-bar', progress > 0);
    });
    const visible = (currentPage === 'menu' || mealSheet.open) && menuContent.scrollTop > 160;
    const covered = app.classList.contains('has-menu-notice');
    if ((!visible || covered) && document.activeElement === backToTop && currentPage === 'menu') {
      (mealSheet.open ? mealSheet.querySelector('.add-meal-location') : document.querySelector('#menu-title')).focus({ preventScroll: true });
    }
    backToTop.hidden = !visible;
    backToTop.inert = covered;
  }

  function setMenuNotice(message = '') {
    clearTimeout(noticeTimeout);
    clearTimeout(noticeClearTimeout);
    if (message) notice.textContent = message;
    app.classList.toggle('has-menu-notice', Boolean(message));
    mealSheet.classList.toggle('has-menu-notice', Boolean(message));
    syncBackToTop();
    if (message) {
      noticeTimeout = setTimeout(() => setMenuNotice(), 1500);
    } else {
      noticeClearTimeout = setTimeout(() => { notice.textContent = ''; }, reducedMotion.matches ? 0 : 150);
    }
  }

  menuContent.addEventListener('scroll', syncBackToTop, { passive: true });
  window.addEventListener('resize', syncBackToTop);
  backToTop.addEventListener('click', () => {
    (mealSheet.open ? mealSheet.querySelector('.add-meal-location') : document.querySelector('#menu-title')).focus({ preventScroll: true });
    menuContent.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    syncBackToTop();
  });

  function showPage(page, focus = false) {
    if (page === currentPage) return;
    if (page !== 'home' && suggestionDialog.open) suggestionDialog.close();
    if (selectingFoods && !mealSheet.open) setSelectionMode(false, false);
    const animate = currentPage !== undefined && !reducedMotion.matches;
    cancelPageAnimations();
    closeMealMenu();
    const menu = page === 'menu';
    const track = page === 'track';
    const social = page === 'social';
    homeHeader.hidden = menu || track || social;
    homeContent.hidden = menu || track || social;
    menuContent.hidden = !menu;
    trackContent.hidden = !track;
    socialContent.hidden = !social;
    app.classList.toggle('is-menu', menu);
    app.classList.toggle('is-track', track);
    app.classList.toggle('is-social', social);
    if (menu && window.nutritionTrack) {
      updateFoods();
      filterFoods();
    }
    document.title = menu ? selectedLocation !== 'Dining Commons' ? `${selectedLocation} · Nutrition` : `${selectedMeal} Menu · Nutrition` : 'Today · Nutrition';
    if (track) document.title = 'Track · Nutrition';
    if (social) document.title = 'Social · Nutrition';
    document.querySelectorAll('[data-page]').forEach((button) => {
      const active = button.dataset.page === page;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    setMenuNotice();
    if (focus && menu) document.querySelector('#menu-title').focus({ preventScroll: true });
    if (focus && track) document.querySelector('#track-title').focus({ preventScroll: true });
    if (focus && social) document.querySelector('#social-title').focus({ preventScroll: true });
    if (animate) {
      const incoming = menu ? [menuContent] : track ? [trackContent] : social ? [socialContent] : [homeContent, homeHeader];
      pageAnimations = incoming.map((element) => element.animate([
        { opacity: 0 },
        { opacity: 1 },
      ], { duration: 120, easing: 'ease-out' }));
    }
    currentPage = page;
    syncFramePage();
    syncBackToTop();
  }

  document.querySelectorAll('[data-page]').forEach((button) => {
    button.addEventListener('click', () => { location.hash = button.dataset.page; });
  });
  document.querySelector('.intake .text-link').addEventListener('click', () => { location.hash = 'menu'; });
  document.querySelector('.meals .text-link').addEventListener('click', () => { location.hash = 'track'; });
  const pageFromHash = () => ['menu', 'track', 'social'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  window.addEventListener('hashchange', () => showPage(pageFromHash(), true));

  // Move the live menu into the sheet so its controls and IDs stay shared.
  const sheetElements = [menuContent, backToTop, notice].map((element) => {
    const placeholder = document.createComment('Menu screen position');
    element.before(placeholder);
    return { element, placeholder };
  });
  let mealSheetTrigger;
  let closingMealSheet = false;
  let selectionConfirmed = false;
  let pageTitleBeforeSheet;
  const locationPicker = mealSheet.querySelector('.add-meal-location');
  const locationTitle = mealSheet.querySelector('.add-meal-location-label');
  const locationMenu = mealSheet.querySelector('#add-meal-location-menu');
  const locationOptions = [...locationMenu.querySelectorAll('[data-location]')];
  let selectedLocation = 'Dining Commons';
  let menuBeforeSheet;
  let ingredientFocus;
  const pickedMeals = new Set();

  function mealPickerReturnContext() {
    if (snackMenu) return { meal: 'Snack', kind: 'snack' };
    const venue = Boolean(venueCatalogue());
    return {
      meal: drinkMenu ? 'All' : selectedLocation === 'Vending Machines' ? 'Snack'
        : venue ? pickedMeals.size === 1 ? [...pickedMeals][0] : 'All' : selectedMeal,
      kind: drinkMenu ? 'drink' : selectedLocation === 'Vending Machines' ? 'snack' : venue ? 'meal' : undefined,
    };
  }

  function starbucksProductKey(food) {
    return JSON.stringify([food.station, food.starbucksAddinFor || food.sourceName]);
  }

  function hasStarbucksOptions(food) {
    return food.nutrition?.starbucks && starbucksOptionCounts.get(starbucksProductKey(food)) > 1;
  }

  function foodIngredientGroup(food) {
    if (hasStarbucksOptions(food)) {
      const name = food.starbucksAddinFor || food.sourceName;
      return { station: `${food.station}:${name}`, name, location: 'Starbucks',
        sourceStation: food.station, kind: foodDestination(food).kind };
    }
    if (!isIngredient(food)) return undefined;
    const stationFoods = foods.filter((item) => item.meal === food.meal && item.station === food.station);
    return { station: food.station, name: ingredientBuilder(food.station, stationFoods).name,
      ...(drinkMenu ? { kind: 'drink' } : {}),
      ...(snackMenu ? { location: 'Dining Commons', meal: food.meal, kind: 'snack' } : {}) };
  }

  function isFocusedIngredient(food) {
    return (!drinkMenu || isDrink(food)) && (!ingredientFocus || (food.meal === ingredientFocus.meal
      && food.station === ingredientFocus.station && isIngredient(food)));
  }

  const locationMeasure = document.createElement('canvas').getContext('2d');
  function fitLocationTitle() {
    if (!mealSheet.open || !locationTitle.clientWidth) return;
    const headingStyle = getComputedStyle(locationPicker.closest('h2'));
    const min = parseFloat(headingStyle.getPropertyValue('--location-font-min'));
    const max = parseFloat(headingStyle.fontSize);
    locationMeasure.font = `${headingStyle.fontWeight} ${max}px ${headingStyle.fontFamily}`;
    const available = locationPicker.closest('h2').clientWidth - 28;
    const width = (text) => locationMeasure.measureText(text).width;
    // Short names share the Dining Commons size; long names shrink before ellipsis.
    const baseline = Math.max(min, Math.min(max, max * (available - 3) / width('Dining Commons')));
    const size = Math.max(min, Math.min(baseline, max * (available - 3) / width(locationTitle.textContent)));
    locationTitle.style.fontSize = `${size}px`;
  }
  new ResizeObserver(fitLocationTitle).observe(locationPicker.closest('.add-meal-location-picker'));
  document.fonts.ready.then(fitLocationTitle);

  function syncMealSelection() {
    const count = [...selectedFoods.keys()].filter((food) => originalSelections.get(food)?.key !== foodLogKey(food)).length;
    const removing = [...originalSelections].some(([food, original]) => !selectedFoods.has(food) || original.key !== foodLogKey(food));
    selectionCount.textContent = `${count} New Selected`;
    menuSelectionCount.textContent = selectionCount.textContent;
    selectionDone.disabled = count === 0 && !removing;
    selectionDone.setAttribute('aria-label', `Confirm ${count} newly selected ${count === 1 ? 'item' : 'items'}`);
    menuSelectionDone.disabled = selectionDone.disabled;
    menuSelectionDone.setAttribute('aria-label', selectionDone.getAttribute('aria-label'));
  }

  function includeAddedSelections() {
    if (!selectingFoods) return;
    foods.forEach((food) => {
      if (food.added <= 0 || originalSelections.has(food) || !isFocusedIngredient(food)) return;
      originalSelections.set(food, { date: selectedDate, key: foodLogKey(food) });
      selectedFoods.set(food, selectedDate);
    });
    syncMealSelection();
  }

  function setSelectionMode(enabled, moveFocus = true) {
    const wasMenuSelecting = menuContent.classList.contains('is-selecting');
    const previousStationTitle = enabled && !mealSheet.open && !wasMenuSelecting
      ? [...list.querySelectorAll('.menu-station-toggle')].find((toggle) => {
        const bounds = toggle.getBoundingClientRect();
        return bounds.top <= 1 && bounds.bottom > 0 && getComputedStyle(toggle).visibility === 'visible';
      })?.querySelector('span').textContent : undefined;
    selectingFoods = enabled;
    selectedFoods.clear();
    originalSelections.clear();
    includeAddedSelections();
    closeLocationMenu();
    closeMealMenu();
    mealSheet.classList.toggle('is-selecting', enabled);
    menuContent.classList.toggle('is-selecting', enabled && !mealSheet.open);
    menuSelection.hidden = !enabled || mealSheet.open;
    const menuSelecting = enabled && !mealSheet.open;
    menuContent.querySelector('.menu-header > .title-row').inert = menuSelecting;
    syncFramePage();
    if (menuSelecting && !wasMenuSelecting && !reducedMotion.matches) {
      const bar = menuSelection.querySelector('.menu-selection-bar');
      const fade = { duration: 180, easing: 'ease-out' };
      if (previousStationTitle) {
        const previous = document.createElement('span');
        previous.className = 'menu-selection-previous-title';
        previous.textContent = previousStationTitle;
        previous.setAttribute('aria-hidden', 'true');
        bar.append(previous);
        previous.animate([{ opacity: 1 }, { opacity: 0 }], fade).finished
          .then(() => previous.remove(), () => previous.remove());
        [menuSelectionCount, menuSelectionDone, menuSelectionCancel].forEach((element) => {
          element.animate([{ opacity: 0 }, { opacity: getComputedStyle(element).opacity }], fade);
        });
      } else {
        bar.animate([{ opacity: 0 }, { opacity: 1 }], fade);
      }
    }
    selectionButton.hidden = enabled;
    selectionButton.setAttribute('aria-pressed', String(enabled));
    selectionCount.hidden = !enabled;
    selectionDone.hidden = !enabled;
    locationPicker.closest('.add-meal-location-picker').hidden = enabled;
    mealSheet.setAttribute('aria-labelledby', enabled ? 'add-meal-selected-count' : 'add-meal-title');
    mealCloseButton.setAttribute('aria-label', enabled ? 'Cancel selection'
      : snackMenu ? 'Close snack menu' : 'Close meal menu');
    syncMealSelection();
    foods.forEach((food) => {
      const button = list.querySelector(`[data-food-id="${food.id}"] .food-add`);
      if (button) syncFoodAddButton(button, food);
    });
    if (moveFocus) {
      const target = enabled ? list.querySelector('.food-add:not(:disabled)') || mealCloseButton
        : mealSheet.open ? selectionButton : list.querySelector('.food-add') || search;
      target.focus({ preventScroll: true });
    }
  }

  selectionButton.addEventListener('click', () => {
    if (mealSheet.open && !closingMealSheet) setSelectionMode(true);
  });
  menuSelectionCancel.addEventListener('click', () => setSelectionMode(false));
  menuSelectionDone.addEventListener('click', () => selectionDone.click());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selectingFoods && !mealSheet.open && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      setSelectionMode(false);
    }
  });
  selectionDone.addEventListener('click', () => {
    if (!selectingFoods || selectionDone.disabled || closingMealSheet) return;
    for (const food of selectedFoods.keys()) pickedMeals.add(foodDestination(food).meal);
    for (const [food, date] of selectedFoods) {
      if (originalSelections.get(food)?.key === foodLogKey(food)) continue;
      const { meal, kind } = foodDestination(food);
      document.dispatchEvent(new CustomEvent('nutrition:mealpicked', { detail: {
        date, key: foodLogKey(food), quantity: food.quantity,
        ...(kind ? { kind } : {}),
        food: { name: food.name, image: food.image, meal, category: food.category, serving: food.serving, nutrition: food.nutrition, ingredientGroup: foodIngredientGroup(food), diningCommonsMeal: food.diningCommonsMeal, diets: food.diets },
      } }));
    }
    for (const [food, { date, key }] of originalSelections) {
      if (selectedFoods.has(food) && key === foodLogKey(food)) continue;
      window.nutritionDraft?.remove(date, key);
      if (window.nutritionTrack?.getQuantity(date, key)) {
        document.dispatchEvent(new CustomEvent('nutrition:logchange', { detail: {
          date, key, quantity: 0, food: { name: food.name, meal: food.meal },
        } }));
      }
    }
    if (mealSheet.open) {
      selectionConfirmed = true;
      closeMealSheet();
    } else {
      setSelectionMode(false, false);
    }
  });

  function closeLocationMenu(restoreFocus = false) {
    locationMenu.hidden = true;
    locationPicker.setAttribute('aria-expanded', 'false');
    if (restoreFocus) locationPicker.focus({ preventScroll: true });
  }
  function openLocationMenu() {
    closeMealMenu();
    locationMenu.hidden = false;
    locationPicker.setAttribute('aria-expanded', 'true');
    locationOptions.find((option) => option.dataset.location === selectedLocation).focus();
  }
  locationPicker.addEventListener('click', () => {
    if (locationMenu.hidden) openLocationMenu();
    else closeLocationMenu();
  });
  locationPicker.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    openLocationMenu();
  });
  function selectLocation(location) {
    selectedLocation = location;
    if (!mealSheet.open && selectedLocation !== 'Dining Commons') drinkMenu = false;
    station = 'all';
    search.value = '';
    menuFilters = { diet: 'any', meats: [], items: [] };
    updateSheetLocation();
    renderStations();
    updateFoods();
    filterFoods();
  }

  const primarySuggestion = document.querySelector('#intake-primary-suggestion');
  const extraSuggestions = document.querySelector('#intake-suggestions');
  const studentRecipeList = document.querySelector('#intake-recipes-panel .suggestion-list');
  const suggestionTemplate = document.querySelector('#intake-menu-item');
  const suggestionDialog = document.querySelector('#suggestion-dialog');
  const suggestionDialogTitle = suggestionDialog.querySelector('h2');
  const suggestionMealChoice = suggestionDialog.querySelector('.suggestion-meal-choice');
  const suggestionMealToggle = suggestionMealChoice.querySelector('.meal-picker-toggle');
  const suggestionMealLabel = suggestionMealToggle.querySelector('.suggestion-meal-label');
  const suggestionMealMenu = suggestionMealChoice.querySelector('.meal-picker-menu');
  const suggestionFoodList = suggestionDialog.querySelector('.suggestion-foods');
  const suggestionFoodRows = new Map();
  const suggestionIngredients = suggestionDialog.querySelector('.suggestion-ingredients');
  const suggestionMethod = suggestionDialog.querySelector('.suggestion-method');
  const intakeCombos = [
    ['Coconut Curry with Rice', 'Spring Vegetable Coconut Green Curry', 'Jasmine Rice'],
    ['Lemon Chicken with Rosemary Potatoes', 'Lemon and Oregano Roast Chicken', 'Rosemary Roasted Potatoes'],
    ['Roast Chicken with Green Beans', ['Lemon and Oregano Roast Chicken', 'Roasted Chicken Breast'], 'Green Beans'],
    ['Lemon Chicken with Garden Salad', 'Lemon Chicken', 'Chopped Romaine', 'Sliced Fresh Cucumbers', 'Sliced Tomato', 'Balsamic Salad Dressing'],
    ['Lemon-Caper Salmon with Greens', 'Roasted Wild Pacific Salmon with Lemon Caper Sauce', ['Green Beans', 'Sesame Bok Choy']],
    ['Four-Bean Chili with Rosemary Potatoes', 'Two Alarm Four Bean Chili', 'Rosemary Roasted Potatoes'],
    ['Eggs with Breakfast Potatoes', 'Fresh Cooked Eggs', ['Shredded Hash Brown Potatoes', 'Hash Brown Patties', 'Country Style Breakfast Potatoes', 'Potato Puffs']],
    ['Eggs with Spinach and Cheddar', ['Scrambled Eggs', 'Fresh Cooked Eggs'], 'Baby Spinach', 'Shredded Cheddar Cheese'],
    ['Scrambled Eggs with Mozzarella', 'Scrambled Eggs', 'Shredded Mozzarella Cheese'],
    ['Breakfast Ham and Eggs', 'Breakfast Ham', 'Fresh Cooked Eggs'],
    ['Ham and Eggs with Melon', 'Breakfast Ham', 'Fresh Cooked Eggs', 'Cubed Honeydew'],
    ['Fruit Snack with Banana and Melon', 'Banana', 'Cubed Honeydew'],
    ['Banana Oatmeal with Sunflower Seeds', 'Oatmeal', 'Banana', 'Unsalted Sunflower Seeds'],
    ['Yogurt with Banana and Granola', ['Vanilla Yogurt', 'Strawberry Yogurt'], 'Banana', 'Plain Granola'],
    ['Grilled Cheese with Tomato Soup', 'Bacon and Tomato Grilled Cheese', 'Cream of Tomato Soup'],
    ['Spaghetti with Marinara and Garlic Bread', 'Spaghetti', 'Marinara Sauce', 'Garlic Bread'],
    ['Egg Salad Sandwich with Soup', 'Egg Salad Sandwich', ['Cream of Tomato Soup', 'Chicken Noodle Soup', 'Minestrone Soup', 'Pasta Bean Soup']],
    ['Chicken Tenders with Roasted Potatoes', 'Chicken Tender Strips', ['Homemade Potato Wedges', 'Spiced Potato Wedges', 'Roasted Peruvian Potatoes']],
    ['Chipotle Chicken Salad', 'Marinated Chipotle Chicken Breast', 'Chopped Romaine', 'Pico de Gallo', 'Guacamole', 'Shredded Cheddar Cheese'],
    ['Turkey and Cheddar Lettuce Wrap', 'Sliced Deli Turkey', 'Mild Cheddar Cheese Slices', 'Leaf Lettuce', 'Sliced Tomato', 'Mustard'],
    ['Roast Beef and Cheddar Lettuce Wrap', 'Deli Roast Beef', 'Mild Cheddar Cheese Slices', 'Leaf Lettuce', 'Sliced Tomato'],
    ['Turkey and Mustard Wrap', 'Sliced Deli Turkey', 'Flour Tortilla Wrap (10-inch)', 'Leaf Lettuce', 'Sliced Tomato', 'Mustard'],
    ['Turkey and Cheddar Wrap', 'Sliced Deli Turkey', 'Mild Cheddar Cheese Slices', 'Flour Tortilla Wrap (10-inch)', 'Leaf Lettuce', 'Sliced Tomato'],
    ['Hummus and Cucumber Wrap', 'Hummus', 'Sliced Fresh Cucumbers', 'Leaf Lettuce', 'Flour Tortilla Wrap (10-inch)'],
    ['Whole Wheat Pita with Hummus', 'Whole Wheat Pita Bread', 'Hummus'],
    ['Jasmine Rice with Roasted Corn Salsa', 'Jasmine Rice', 'Roasted Corn Salsa'],
    ['Sourdough with Hummus and Cucumber', 'Sliced Sourdough Bread', 'Hummus', 'Sliced Fresh Cucumbers'],
    ['Crunchy Romaine with Caesar Dressing', 'Chopped Romaine', 'Sliced Fresh Cucumbers', 'Salted Sunflower Seeds', 'Caesar Salad Dressing'],
    ['Balsamic Salad with Olives', 'Chopped Romaine', 'Sliced Tomato', 'Sliced Black Olives', 'Balsamic Salad Dressing'],
    ['Chicken Burrito Bowl', 'Marinated Chipotle Chicken Breast', 'Cilantro Lime Brown Rice', 'Black Beans', 'Pico de Gallo', 'Shredded Lettuce'],
    ['Black Bean Burrito Bowl', ['Black Beans', 'Spicy Black Beans'], 'Cilantro Lime Brown Rice', 'Roasted Corn Salsa', 'Pico de Gallo', 'Guacamole'],
    ['Chicken Stir-Fry with Rice', ['Teriyaki Chicken Stir-Fry', 'Szechuan Chicken Stir-Fry'], 'Jasmine Rice'],
  ];
  const intakeDishNames = new Set(intakeCombos.flatMap(([, ...parts]) => parts.flat()));
  const studentRecipes = [
    {
      name: 'Coconut Chickpea Curry',
      summary: 'Coconut curry with chickpeas and rice',
      ingredients: ['1 can chickpeas, drained', '½ cup coconut milk', '1 tbsp curry paste', '1 cup baby spinach', '1 cup cooked rice'],
      method: 'Simmer the chickpeas, coconut milk, and curry paste for 8 minutes. Stir in the spinach until wilted and serve over rice.',
    },
    {
      name: 'Smoky BBQ Chicken Wrap',
      summary: 'BBQ chicken with black beans and cabbage',
      ingredients: ['2 large tortillas', '1 cup shredded cooked chicken', '½ cup black beans, drained', '½ cup shredded cabbage', '2 tbsp smoky BBQ sauce'],
      method: 'Warm the chicken and beans in a skillet with the BBQ sauce. Divide between the tortillas, add the cabbage, and roll up.',
    },
    {
      name: 'Creamy Cajun Chicken & Spinach Pasta',
      summary: 'Cajun pasta with chicken and spinach',
      ingredients: ['170 g short pasta', '1 cup sliced cooked chicken', '1 cup baby spinach', '¼ cup cream cheese', '1 tsp Cajun seasoning'],
      method: 'Cook the pasta and save ½ cup of the cooking water before draining. Return the pasta to the pot with the chicken, spinach, cream cheese, and Cajun seasoning. Stir over low heat, adding pasta water as needed, until the sauce coats the pasta.',
    },
  ];

  suggestionDialog.addEventListener('click', (event) => {
    if (event.target !== suggestionDialog) return;
    const bounds = suggestionDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom) suggestionDialog.close();
  });

  function renderSuggestionDishes(dishes) {
    suggestionFoodRows.clear();
    suggestionFoodList.replaceChildren();
    for (const dish of dishes) {
      const food = { ...dish };
      const key = foodLogKey(food);
      food.added = (window.nutritionTrack?.getQuantity(selectedDate, key) || 0)
        + (window.nutritionDraft?.getQuantity(selectedDate, key) || 0);
      const row = createFoodRow(food);
      row.removeAttribute('data-food-id');
      suggestionFoodRows.set(row, food);
      suggestionFoodList.append(row);
    }
  }

  function setSuggestionMealMenu(open, restoreFocus = false) {
    suggestionMealMenu.hidden = !open;
    suggestionMealToggle.setAttribute('aria-expanded', String(open));
    if (open) suggestionMealMenu.querySelector('[aria-checked="true"]').focus({ preventScroll: true });
    else if (restoreFocus) suggestionMealToggle.focus({ preventScroll: true });
  }

  suggestionMealToggle.addEventListener('click', () => setSuggestionMealMenu(suggestionMealMenu.hidden));
  suggestionMealChoice.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !suggestionMealMenu.hidden) {
      event.preventDefault();
      event.stopPropagation();
      setSuggestionMealMenu(false, true);
      return;
    }
    const options = [...suggestionMealMenu.querySelectorAll('button')];
    const index = options.indexOf(document.activeElement);
    const next = {
      ArrowDown: (index + 1) % options.length,
      ArrowUp: (index - 1 + options.length) % options.length,
      Home: 0,
      End: options.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (suggestionMealMenu.hidden) setSuggestionMealMenu(true);
    else options[next].focus();
  });
  ['click', 'focusin'].forEach((type) => suggestionDialog.addEventListener(type, (event) => {
    if (!suggestionMealChoice.contains(event.target)) setSuggestionMealMenu(false);
  }));
  suggestionDialog.addEventListener('close', () => setSuggestionMealMenu(false));

  function openSuggestionDetails({ name, summary, meal, dishes, services = [], ingredients = [], method = '' }) {
    suggestionDialogTitle.textContent = name;
    renderSuggestionDishes(dishes || []);
    suggestionMealChoice.hidden = services.length < 2;
    suggestionMealLabel.textContent = meal || '';
    const options = mealOptions.flatMap((template) => {
      const service = services.find(({ meal }) => meal === template.dataset.meal);
      if (!service) return [];
      const option = template.cloneNode(true);
      option.setAttribute('aria-checked', String(service.meal === meal));
      option.addEventListener('click', () => {
        suggestionMealLabel.textContent = service.meal;
        options.forEach((item) => item.setAttribute('aria-checked', String(item === option)));
        renderSuggestionDishes(service.dishes);
        setSuggestionMealMenu(false, true);
      });
      return [option];
    });
    suggestionMealMenu.replaceChildren(...options);
    suggestionFoodList.hidden = !dishes;
    suggestionDialog.querySelector('.suggestion-description').hidden = Boolean(dishes);
    suggestionDialog.classList.toggle('suggestion-dialog--foods', Boolean(dishes));
    suggestionDialog.querySelector('.suggestion-dialog-highlight').textContent = summary;
    suggestionIngredients.replaceChildren(...ingredients.map((ingredient) => {
      const item = document.createElement('li');
      item.textContent = ingredient;
      return item;
    }));
    suggestionIngredients.hidden = ingredients.length === 0;
    suggestionDialog.querySelector('.suggestion-ingredient-empty').hidden = ingredients.length > 0;
    suggestionMethod.hidden = !method;
    suggestionMethod.querySelector('p').textContent = method;
    suggestionDialog.showModal();
    suggestionDialog.scrollTop = 0;
    suggestionDialogTitle.focus({ preventScroll: true });
  }

  suggestionFoodList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const row = button.closest('.menu-food');
    handleFoodAction(event, button, row, suggestionFoodRows.get(row));
  });

  function createIntakeRow(item) {
    const row = suggestionTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector('h3').textContent = item.name;
    row.querySelector('p').textContent = item.summary;
    const toggle = row.querySelector('.suggestion-menu-item');
    toggle.dataset.suggestionName = item.name;
    toggle.setAttribute('aria-label', `View details for ${item.name}`);
    toggle.addEventListener('click', () => openSuggestionDetails(item));
    return row;
  }

  function availableIntakeCombos(date) {
    return ['Breakfast', 'Lunch', 'Dinner'].flatMap((meal) => {
      const { menu } = window.resolveNutritionMenu(meal, date);
      if (!menu) return [];
      const byName = new Map();
      const catalog = window.nutritionMenus[meal].catalog;
      for (const [station, entries] of Object.entries(menu.stations)) {
        for (const entry of entries) {
          const name = catalog[entry.food]?.name;
          if (!intakeDishNames.has(name)) continue;
          // Some salad bar and breakfast ingredients are published as bulk amounts.
          const serving = entry.serving.match(/^(\d+(?:\.\d+)?)\s*(g|kg|mL|L)$/);
          if (serving && Number(serving[1]) * (['kg', 'L'].includes(serving[2]) ? 1000 : 1) >= 450) continue;
          const current = byName.get(name);
          if (!current || (!current.nutrition && window.resolveDiningNutrition(menu, meal, station, entry))) {
            byName.set(name, createDiningFood(menu, meal, station, entry));
          }
        }
      }
      return intakeCombos.flatMap(([name, ...parts], priority) => {
        const dishes = parts.map((part) => [part].flat().map((choice) => byName.get(choice)).find(Boolean));
        return dishes.every(Boolean) ? [{ name, meal, dishes, priority }] : [];
      });
    });
  }

  const intakeLabels = { Carbs: 'Carb-rich', Fats: 'Fat-rich', Protein: 'Protein-rich', Fibre: 'Fibre-rich' };

  function scoreIntakeCombo({ dishes }, nutrients, hasEntries) {
    let score = 0;
    let bestContribution = 0;
    let reason = '';
    for (const { key, label, goal, total } of nutrients) {
      const isFibre = label === 'Fibre';
      const portions = dishes.map((dish) => {
        const raw = dish.nutrition?.nutrients?.find(([name]) => name === key)?.[1];
        return raw == null || String(raw).trim() === '' ? NaN : Number(String(raw).replace(/\+$/, ''));
      });
      if (!portions.every(Number.isFinite)) {
        if (hasEntries && !isFibre) return null;
        continue;
      }
      const grams = portions.reduce((sum, value) => sum + value, 0);
      const remaining = Math.max(0, goal - total);
      if (!isFibre && remaining === 0 && grams >= goal * 0.15) return null;
      const contribution = Math.min(remaining, grams) / goal * (0.5 + 0.5 * remaining / goal);
      const excess = isFibre ? 0 : Math.max(0, grams - remaining) / goal;
      score += contribution - 0.7 * excess;
      if (grams >= goal * 0.12 && contribution > bestContribution) {
        bestContribution = contribution;
        reason = intakeLabels[label];
      }
    }
    if (!hasEntries) return { score: 0, reason };
    return score >= 0.03 ? { score, reason } : null;
  }

  let renderedIntakeKey;
  function renderIntakeMeals() {
    if (suggestionDialog.open) return;
    const progress = window.nutritionTrack?.getIntakeProgress(selectedDate);
    const goalsMet = progress?.nutrients.every(({ goal, total }) => total >= goal);
    const resultLimit = goalsMet ? 1 : 3;
    const candidates = availableIntakeCombos(selectedDate).flatMap((combo) => {
      const fit = goalsMet ? { score: 0, reason: '' }
        : scoreIntakeCombo(combo, progress?.nutrients || [], progress?.hasEntries);
      return fit ? [{ ...combo, ...fit }] : [];
    });
    candidates.sort((a, b) => b.score - a.score || a.priority - b.priority);
    let ranked = candidates;
    const results = [];
    const usedDishes = new Set();
    const coveredMeals = new Set();
    while (results.length < resultLimit && ranked.length) {
      const uncovered = ranked.filter(({ meal }) => !coveredMeals.has(meal));
      const eligible = uncovered.length ? uncovered : ranked;
      const bestScore = eligible[0].score;
      const distinct = eligible.find(({ score, dishes }) => bestScore - score <= 0.025
        && dishes.every(({ name }) => !usedDishes.has(name)));
      const combo = distinct || eligible[0];
      ranked = ranked.filter(({ name }) => name !== combo.name);
      const services = candidates.filter((candidate) => candidate.name === combo.name && candidate.reason === combo.reason
        && candidate.dishes.every((dish, index) => dish.name === combo.dishes[index].name
          && dish.serving === combo.dishes[index].serving));
      const meals = ['Breakfast', 'Lunch', 'Dinner'].filter((meal) => services.some((service) => service.meal === meal));
      const availability = meals.map((meal) => meal.toLowerCase()).join(' & ');
      const mealLabel = availability.charAt(0).toUpperCase() + availability.slice(1);
      const summary = combo.reason ? `${combo.reason} - ${mealLabel}` : `Available at ${availability}`;
      results.push({ ...combo, services, summary });
      meals.forEach((meal) => coveredMeals.add(meal));
      combo.dishes.forEach(({ name }) => usedDishes.add(name));
    }
    const emptyMessage = goalsMet
      ? 'You’ve reached your intake goals for this day. Explore the menu for more options.'
      : 'No suggested combos for this day. Explore the menu for more options.';
    const key = JSON.stringify([selectedDate, results.length
      ? results.map(({ name, meal, summary }) => [name, meal, summary])
      : emptyMessage]);
    if (key === renderedIntakeKey) return;
    renderedIntakeKey = key;
    const active = document.activeElement;
    const focusedName = active?.dataset.suggestionName;
    const restoreFocus = primarySuggestion.contains(active) || extraSuggestions.contains(active);
    const rows = results.map(createIntakeRow);
    if (!rows.length) {
      const empty = document.createElement('li');
      empty.className = 'suggestion-meal';
      const message = document.createElement('p');
      message.textContent = emptyMessage;
      empty.append(message);
      rows.push(empty);
    }
    primarySuggestion.replaceChildren(...rows.slice(0, 1));
    extraSuggestions.replaceChildren(...rows.slice(1));
    if (restoreFocus) {
      const replacement = rows.map((row) => row.querySelector('.suggestion-menu-item'))
        .find((button) => button?.dataset.suggestionName === focusedName && !button.closest('[inert]'));
      (replacement || primarySuggestion.querySelector('button') || document.querySelector('.more-button'))
        .focus({ preventScroll: true });
    }
  }

  suggestionDialog.addEventListener('close', renderIntakeMeals);
  document.addEventListener('nutrition:trackentrieschange', renderIntakeMeals);

  locationOptions.forEach((option) => {
    option.addEventListener('click', () => {
      selectLocation(option.dataset.location);
      closeLocationMenu(true);
    });
    const menuOption = option.cloneNode(true);
    menuOption.removeAttribute('data-location');
    menuOption.dataset.menuLocation = option.dataset.location;
    menuOption.querySelector('use').setAttribute('href', '#expand-more');
    menuOption.addEventListener('click', () => {
      if (selectedLocation === option.dataset.location) {
        setMealMenuView(false);
        return;
      }
      selectLocation(option.dataset.location);
      if (option.dataset.location === 'Dining Commons') setMealMenuView(false);
      else closeMealMenu(true);
    });
    otherMenuOptions.append(menuOption);
    if (!['Dining Commons', 'Vending Machines'].includes(option.dataset.location)) {
      const venueOption = option.cloneNode(true);
      venueOption.removeAttribute('data-location');
      venueOption.dataset.menuVenue = option.dataset.location;
      venueOption.querySelector('span').textContent = 'All';
      venueOption.hidden = true;
      venueOption.addEventListener('click', () => closeMealMenu(true));
      venueMenuOptions.append(venueOption);
    }
  });
  window.nutritionVending.machines.forEach((machine, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.dataset.menuMachine = machine.id;
    option.setAttribute('role', 'menuitemradio');
    option.setAttribute('aria-checked', String(index === 0));
    option.tabIndex = -1;
    const label = document.createElement('span');
    label.textContent = machine.name;
    option.append(label, locationOptions[0].querySelector('svg').cloneNode(true));
    option.addEventListener('click', () => {
      station = machine.id;
      vendingMenuOptions.querySelectorAll('[data-menu-machine]').forEach((item) => item.setAttribute('aria-checked', String(item === option)));
      renderStations();
      filterFoods();
      closeMealMenu(true);
    });
    vendingMenuOptions.append(option);
  });
  const vendingOther = otherMenuToggle.cloneNode(true);
  vendingOther.className = 'menu-vending-other';
  vendingOther.addEventListener('click', () => setMealMenuView(true));
  vendingMenuOptions.append(vendingOther);
  const venueOther = otherMenuToggle.cloneNode(true);
  venueOther.className = 'menu-venue-other';
  venueOther.addEventListener('click', () => setMealMenuView(true));
  venueMenuOptions.append(venueOther);
  locationMenu.addEventListener('keydown', (event) => {
    const index = locationOptions.indexOf(document.activeElement);
    let next;
    if (event.key === 'ArrowDown') next = (index + 1) % locationOptions.length;
    if (event.key === 'ArrowUp') next = (index - 1 + locationOptions.length) % locationOptions.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = locationOptions.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      locationOptions[next].focus();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !locationMenu.hidden) {
      event.preventDefault();
      closeLocationMenu(true);
    }
  });
  ['click', 'focusin'].forEach((type) => document.addEventListener(type, (event) => {
    if (!event.target.closest('.add-meal-location-picker')) closeLocationMenu();
  }));
  const locationEmpty = document.createElement('p');
  locationEmpty.className = 'add-meal-location-empty';
  locationEmpty.hidden = true;
  locationEmpty.setAttribute('role', 'status');
  menuContent.append(locationEmpty);
  const menuSection = menuContent.querySelector('section');
  const sheetActions = mealSheet.querySelector('.add-meal-actions');
  const mealPicker = mealToggle.closest('.meal-picker');
  const mealPickerPosition = document.createComment('Menu meal picker position');
  mealPicker.before(mealPickerPosition);
  sheetActions.querySelectorAll('[data-meal-action="previous"], [data-meal-action="picture"], [data-meal-action="barcode"]').forEach((button) => {
    button.addEventListener('click', () => setMenuNotice(`${button.textContent.trim()} is coming soon.`));
  });

  function updateSheetLocation() {
    const location = selectedLocation;
    const commons = location === 'Dining Commons';
    const vending = location === 'Vending Machines';
    const available = commons || vending || Boolean(venueCatalogue(location));
    menuContent.classList.toggle('is-vending', vending);
    menuContent.classList.toggle('is-starbucks', location === 'Starbucks');
    backToTop.classList.toggle('is-starbucks', location === 'Starbucks');
    menuContent.classList.toggle('is-static-menu', !commons && available);
    syncMealHeading();
    venueMenuOptions.querySelectorAll('[data-menu-venue]').forEach((option) => {
      option.hidden = option.dataset.menuVenue !== location;
      option.setAttribute('aria-checked', String(!option.hidden));
    });
    locationTitle.textContent = location;
    fitLocationTitle();
    locationOptions.forEach((option) => option.setAttribute('aria-checked', String(option.dataset.location === location)));
    syncOtherMenu();
    menuSection.hidden = !available;
    locationEmpty.hidden = available;
    locationEmpty.textContent = available ? '' : `No menu items available for ${location} yet.`;
    selectionButton.disabled = !available;
    search.placeholder = vending ? drinkMenu ? 'Search drinks' : 'Search snacks and candy' : commons ? drinkMenu ? 'Search drinks' : 'Search dining menu or food' : `Search ${location}`;
    search.setAttribute('aria-label', `Search ${location}`);
    menuContent.scrollTop = 0;
    document.title = `${location} · Nutrition`;
    syncBackToTop();
  }

  document.addEventListener('nutrition:openmeal', (event) => {
    const snack = event.detail.kind === 'snack' || event.detail.meal === 'Snack';
    const requestedMeal = event.detail.ingredientGroup?.location
      ? ['Breakfast', 'Lunch', 'Dinner'].includes(event.detail.meal) ? event.detail.meal : 'All'
      : event.detail.meal;
    const option = mealOptions.find((item) => item.dataset.meal === requestedMeal);
    if ((!snack && !option) || mealSheet.open || closingMealSheet) return;
    if (!snack && event.detail.kind !== 'drink') {
      if (['Breakfast', 'Lunch', 'Dinner'].includes(requestedMeal)) mealDestination = requestedMeal;
      else if (['Breakfast', 'Lunch', 'Dinner'].includes(selectedMeal)) mealDestination = selectedMeal;
    }
    if (selectingFoods) setSelectionMode(false, false);
    expandedSheetProducts.clear();
    menuBeforeSheet = { location: selectedLocation, station, meal: selectedMeal, mealDestination };
    selectedLocation = event.detail.ingredientGroup?.location || (snack ? 'Vending Machines' : 'Dining Commons');
    snackMenu = snack;
    if (snackMenu) selectedMeal = event.detail.ingredientGroup?.meal || 'All';
    drinkMenu = event.detail.kind === 'drink';
    menuBeforeDrinks = drinkMenu ? { meal: selectedMeal, station } : undefined;
    if (drinkMenu) station = 'all';
    selectionConfirmed = false;
    pickedMeals.clear();
    mealSheetTrigger = event.detail.trigger;
    pageTitleBeforeSheet = document.title;
    sheetElements.forEach(({ element }) => mealSheet.append(element));
    menuContent.querySelector('.menu-header').append(sheetActions);
    menuSection.prepend(mealPicker);
    menuContent.hidden = false;
    search.value = '';
    mealCloseButton.setAttribute('aria-label', snack ? 'Close snack menu' : 'Close meal menu');
    mealSheet.showModal();
    if (!snack) option.click();
    station = event.detail.station || 'all';
    menuContent.append(locationEmpty);
    updateSheetLocation();
    renderStations();
    updateFoods();
    filterFoods();
    menuContent.scrollTop = 0;
    syncBackToTop();
    mealSheetTrigger.setAttribute('aria-expanded', 'true');
    locationPicker.focus({ preventScroll: true });
    if (event.detail.selectItems) setSelectionMode(true);
    if (event.detail.ingredientGroup?.location === 'Starbucks') {
      const group = event.detail.ingredientGroup;
      search.value = group.name;
      expandedSheetProducts.add(JSON.stringify([group.sourceStation, group.name]));
      setSelectionMode(true, false);
      filterFoods();
      return;
    }
    if (event.detail.ingredientGroup) {
      const group = event.detail.ingredientGroup;
      ingredientFocus = { ...group, meal: group.meal || event.detail.meal };
      mealSheet.classList.add('is-ingredient-focus');
      setSelectionMode(true, false);
      filterFoods();
      const section = list.querySelector('.is-focused-ingredients');
      if (section) {
        section.scrollIntoView({ block: 'start', behavior: 'instant' });
        section.querySelector('.food-add')?.focus({ preventScroll: true });
      }
    }
  });

  async function closeMealSheet() {
    if (!mealSheet.open || closingMealSheet) return;
    closingMealSheet = true;
    closeLocationMenu();
    closeMealMenu();
    setMenuNotice();
    // Prepare the tray underneath before the outgoing menu reveals it.
    document.dispatchEvent(new CustomEvent('nutrition:mealpickerclosing', {
      detail: { review: selectionConfirmed, ...mealPickerReturnContext(), date: selectedDate },
    }));
    mealSheet.classList.add('is-closing');
    if (!reducedMotion.matches) {
      await Promise.all(mealSheet.getAnimations().map((animation) => animation.finished.catch(() => {})));
    }
    mealSheet.close();
  }
  mealCloseButton.addEventListener('click', () => {
    if (closingMealSheet) return;
    if (ingredientFocus) closeMealSheet();
    else if (selectingFoods) setSelectionMode(false);
    else closeMealSheet();
  });
  mealSheet.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (ingredientFocus) closeMealSheet();
    else if (selectingFoods) setSelectionMode(false);
    else closeMealSheet();
  });
  mealSheet.addEventListener('close', () => {
    const closingContext = mealPickerReturnContext();
    selectedLocation = menuBeforeSheet?.location || 'Dining Commons';
    station = menuBeforeSheet?.station || 'all';
    if (snackMenu) {
      selectedMeal = menuBeforeSheet.meal;
      mealDestination = menuBeforeSheet.mealDestination;
    }
    menuBeforeSheet = undefined;
    snackMenu = false;
    drinkMenu = false;
    if (menuBeforeDrinks) {
      selectedMeal = menuBeforeDrinks.meal;
      station = menuBeforeDrinks.station;
      menuBeforeDrinks = undefined;
    }
    syncMealHeading();
    ingredientFocus = undefined;
    mealSheet.classList.remove('is-ingredient-focus');
    menuContent.querySelector('.menu-header').inert = false;
    closeLocationMenu();
    menuContent.append(locationEmpty);
    mealPickerPosition.after(mealPicker);
    mealSheet.querySelector('.add-meal-heading').after(sheetActions);
    menuSection.hidden = false;
    search.placeholder = 'Search dining menu';
    search.setAttribute('aria-label', 'Search dining menu');
    sheetElements.forEach(({ element, placeholder }) => placeholder.after(element));
    menuContent.hidden = currentPage !== 'menu';
    mealSheet.classList.remove('is-closing');
    closingMealSheet = false;
    setSelectionMode(false, false);
    updateSheetLocation();
    renderStations();
    updateFoods();
    filterFoods();
    document.title = currentPage === 'menu' ? selectedLocation !== 'Dining Commons' ? `${selectedLocation} · Nutrition` : `${selectedMeal} Menu · Nutrition`
      : currentPage === 'track' ? 'Track · Nutrition' : pageTitleBeforeSheet;
    syncBackToTop();
    mealSheetTrigger?.setAttribute('aria-expanded', 'false');
    if (mealSheetTrigger?.closest('dialog')?.open) mealSheetTrigger.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('nutrition:mealpickerclose', {
      detail: { review: selectionConfirmed, ...closingContext, date: selectedDate },
    }));
    selectionConfirmed = false;
  });
  window.addEventListener('hashchange', () => {
    if (mealSheet.open) mealSheet.close();
  });

  function icon(name) {
    return `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
  }

  function createDiningFood(menu, meal, station, entry, logMeal = meal) {
    const details = window.nutritionMenus[meal].catalog[entry.food];
    const photo = window.nutritionFoodPhotos?.[details.sourceName] || {};
    return {
      ...details, ...photo, meal, logMeal, diningCommonsMeal: meal, station,
      category: entry.category || details.category, diets: entry.diets || [], meats: entry.meats || [],
      serving: entry.serving, nutrition: menu ? window.resolveDiningNutrition(menu, meal, station, entry) : undefined,
      source: station === 'drink-station' ? window.nutritionDrinkStation.source : menu.stationSources?.[station] || menu.source,
      quantity: 1, added: 0,
    };
  }

  function updateFoods() {
    const [year, month, day] = selectedDate.split('-').map(Number);
    const dateLabel = dateFormat.format(new Date(year, month - 1, day, 12));
    menuDate.textContent = dateLabel;
    sectionTitle.textContent = drinkMenu
      ? selectedDate === app.dataset.today ? 'From Today’s Drinks' : 'From the Drinks Menu'
      : selectedDate === app.dataset.today ? 'From Today’s Menu' : 'From the Menu';
    foods = [];
    if (selectedLocation === 'Vending Machines' || venueCatalogue()) {
      sectionTitle.textContent = drinkMenu ? 'Drinks' : selectedLocation === 'Vending Machines' ? 'Snacks & Candy'
        : snackMenu ? 'Snacks' : 'Food & Drinks';
      const catalogue = (venueCatalogue() || window.nutritionVending).products;
      const choices = selectedLocation === 'Starbucks' ? [...catalogue, ...window.nutritionStarbucksAddins] : catalogue;
      for (const product of choices) {
        if (!matchesMenuKind(product)) continue;
        const logMeal = snackMenu ? 'Snack' : !drinkMenu && venueCatalogue() && isDrink(product)
          ? selectedMeal === 'All' ? mealDestination : selectedMeal : product.meal;
        const key = `${selectedLocation}:${selectedDate}:${product.productId}:${logMeal}`;
        if (!foodState.has(key)) foodState.set(key, { ...product, logMeal, quantity: 1, added: 0 });
        const food = foodState.get(key);
        food.added = (window.nutritionTrack?.getQuantity(selectedDate, foodLogKey(food)) || 0)
          + (window.nutritionDraft?.getQuantity(selectedDate, foodLogKey(food)) || 0);
        food.id = foods.length;
        foods.push(food);
      }
    }
    for (const meal of selectedLocation === 'Dining Commons' ? visibleMeals() : []) {
      const data = window.nutritionMenus[meal];
      const { menu, projected } = window.resolveNutritionMenu(meal, selectedDate);
      if (menu && projected) sectionTitle.textContent = drinkMenu ? 'Projected Drinks Menu' : 'Projected Menu';
      const stations = { ...menu?.stations };
      if ((menu || drinkMenu) && window.nutritionDrinkStation) {
        stations['drink-station'] = window.nutritionDrinkStation.entries;
      }
      for (const [stationId, entries] of Object.entries(stations)) {
        if (drinkMenu && stationId === 'drink-station' && foods.some((food) => food.station === stationId)) continue;
        entries.forEach((entry) => {
          if (!matchesMenuKind({ station: stationId, category: entry.category || data.catalog[entry.food]?.category })) return;
          const key = `${selectedDate}:${meal}:${stationId}:${entry.food}:${entry.serving}${snackMenu ? ':Snack' : ''}`;
          if (!foodState.has(key)) {
            foodState.set(key, createDiningFood(menu, meal, stationId, entry, snackMenu ? 'Snack' : meal));
          }
          const food = foodState.get(key);
          food.added = (window.nutritionTrack?.getQuantity(selectedDate, foodLogKey(food)) || 0)
            + (window.nutritionDraft?.getQuantity(selectedDate, foodLogKey(food)) || 0);
          food.id = foods.length;
          foods.push(food);
        });
      }
    }
    includeAddedSelections();
    const availableMeats = new Set(foods.flatMap((food) => food.meats).filter((meat) => menuFilters.diet !== 'vegan' && (menuFilters.diet !== 'halal' || meat !== 'pork')));
    menuFilters.meats = menuFilters.meats.filter((meat) => meat === 'any-meat' ? menuFilters.diet === 'any' && availableMeats.size > 0 : availableMeats.has(meat));
    syncFilterButton();
    setMenuNotice();
    menuContent.scrollTop = 0;
    syncBackToTop();
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  }

  function openNutrition(food, button) {
    const facts = food.nutrition;
    nutritionFood = food;
    syncFavouriteButton();
    lastNutritionButton = button;
    nutritionDialog.querySelector('#nutrition-title').textContent = food.name;
    const content = nutritionDialog.querySelector('.nutrition-content');
    if (!facts) {
      content.innerHTML = '<p class="nutrition-note">Nutrition information is unavailable for this menu item.</p>';
    } else {
      const vendingSnack = food.station === 'snack-machine';
      const venueNutrition = hasVenueNutrition(food);
      const available = (value) => value !== null && value !== undefined && String(value).trim() !== '' && !/^[-–—]$/.test(String(value).trim());
      const nutrientRows = facts.nutrients.filter(([name, value]) => name !== 'Calories' && (!vendingSnack || available(value))).map(([name, value, unit]) => {
        const label = name.replace(/\s+\((?:g|mg|IU|RE)\)$/, '');
        const displayValue = String(value).trim().replace(/^(\d+(?:\.\d+)?)\+$/, '$1');
        const amount = available(value) ? `${displayValue}${unit ? ` ${unit}` : ''}` : 'Unavailable';
        return `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(amount)}</td></tr>`;
      }).join('');
      const servingLabel = facts.prototypePackage ? 'Per package' : facts.estimated ? 'Per estimated serving' : 'Per published serving';
      const placeholder = facts.calories === 0 && /chef.?s special/i.test(facts.name);
      content.innerHTML = `
        <section class="nutrition-label" aria-label="Nutrition facts ${servingLabel.toLowerCase()}">
          <h3>Nutrition Facts</h3>
          <p class="nutrition-per-serving">${servingLabel}</p>
          ${!vendingSnack || available(facts.portion) ? `<p class="nutrition-serving"><span>Serving size</span><strong>${escapeHtml(facts.portion)}</strong></p>` : ''}
          ${!vendingSnack || available(facts.calories) ? `<p class="nutrition-calories"><strong>Calories</strong><span${available(facts.calories) ? '' : ' class="nutrition-unavailable"'}>${available(facts.calories) ? escapeHtml(facts.calories) : 'Unavailable'}</span></p>` : ''}
          ${!vendingSnack || nutrientRows ? `<table class="nutrition-table"><caption class="sr-only">Nutrients ${servingLabel.toLowerCase()}</caption><tbody>${nutrientRows || '<tr><td>Nutrition information unavailable.</td></tr>'}</tbody></table>` : ''}
        </section>
        ${placeholder ? '<p class="nutrition-note">This is a generic menu entry. Its published zero values may be placeholders.</p>' : ''}
        ${facts.referenceOnly && !facts.prototypePackage ? `<p class="nutrition-note">Reference serving · ${escapeHtml(facts.market)} label. Vending package size is unverified. Ingredients and allergens have not been verified.</p><p class="nutrition-note"><a href="${escapeHtml(facts.sourceUrl)}" target="_blank" rel="noopener noreferrer">View nutrition source</a></p>` : ''}
        ${facts.prototypePackage ? `<p class="nutrition-note"><a href="${escapeHtml(facts.sourceUrl)}" target="_blank" rel="noopener noreferrer">View nutrition source</a></p>` : ''}
        ${venueNutrition ? `<p class="nutrition-note">${escapeHtml(facts.basis)}${facts.notes ? `. ${escapeHtml(facts.notes)}` : ''}</p>${available(facts.caffeineMg) ? `<p class="nutrition-note">Caffeine: ${escapeHtml(facts.caffeineMg)}${facts.caffeineMaxMg > facts.caffeineMg ? `–${escapeHtml(facts.caffeineMaxMg)}` : ''} mg</p>` : ''}<p class="nutrition-note"><a href="${escapeHtml(facts.sourceUrl)}" target="_blank" rel="noopener noreferrer">View nutrition source</a></p>` : ''}
        ${(!vendingSnack && !venueNutrition) || available(facts.ingredients) ? `<section class="nutrition-ingredients"><h3>Ingredients</h3><p>${escapeHtml(facts.ingredients || 'Unavailable')}</p></section>` : ''}
        ${facts.allergens.length ? `<section class="nutrition-allergens"><h3>Contains</h3><p>${escapeHtml(facts.allergens.join(', '))}</p></section>` : ''}`;
    }
    nutritionDialog.showModal();
    nutritionDialog.scrollTop = 0;
    nutritionDialog.querySelector('#nutrition-title').focus({ preventScroll: true });
  }

  function syncFavouriteButton() {
    const active = favourites.has(nutritionFood.sourceName || nutritionFood.name);
    favouriteButton.setAttribute('aria-pressed', String(active));
    const label = `${active ? 'Unfavourite' : 'Favourite'} ${nutritionFood.name}`;
    favouriteButton.setAttribute('aria-label', label);
    favouriteButton.title = label;
  }

  favouriteButton.addEventListener('click', () => {
    const key = nutritionFood.sourceName || nutritionFood.name;
    if (favourites.has(key)) favourites.delete(key);
    else favourites.add(key);
    try { localStorage.setItem('nutrition-favourites', JSON.stringify([...favourites])); } catch {}
    syncFavouriteButton();
    if (menuFilters.items.includes('favourited')) filterFoods();
  });

  nutritionDialog.querySelector('.nutrition-close').addEventListener('click', () => nutritionDialog.close());
  nutritionDialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const controls = [...nutritionDialog.querySelectorAll('button:not([disabled]), a[href]')];
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === nutritionDialog.querySelector('#nutrition-title'))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  nutritionDialog.addEventListener('click', (event) => {
    if (event.target !== nutritionDialog) return;
    const bounds = nutritionDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) nutritionDialog.close();
  });
  nutritionDialog.addEventListener('close', () => {
    if (lastNutritionButton?.isConnected) lastNutritionButton.focus({ preventScroll: true });
    else search.focus({ preventScroll: true });
  });

  function foodServingLabel(food) {
    const namedMeat = /\b(chicken|turkey|duck|beef|veal|pork|ham|bacon|salami|pepperoni|prosciutto|pancetta|bologna|lamb|mutton|fish|seafood|salmon|tuna|cod|pollock|haddock|trout|halibut|tilapia|shrimp|prawns?|crab|lobster|clams?|mussels?|scallops?|oysters?)\b/i;
    if (!food.meats.length || food.diets.includes('vegan') || namedMeat.test(food.name)) return food.serving;
    const proteins = [
      ['chicken', 'Chicken', /\bchicken\b/i],
      ['turkey', 'Turkey', /\bturkey\b/i],
      ['duck', 'Duck', /\bduck\b/i],
      ['beef', 'Beef', /\b(beef|veal)\b/i],
      ['pork', 'Pork', /\b(pork|ham|bacon|salami|pepperoni|chorizo|prosciutto|pancetta|bologna)\b/i],
      ['lamb', 'Lamb', /\b(lamb|mutton)\b/i],
      ['fish', 'Fish', /\b(fish|salmon|tuna|cod|pollock|haddock|trout|halibut|tilapia|surimi|imitation crab)\b/i],
      ['shellfish', 'Shellfish', /\b(shrimp|prawns?|crab|lobster|clams?|mussels?|scallops?|oysters?)\b/i],
    ];
    for (const ingredient of (food.nutrition?.ingredients || '').split(',')) {
      // A fish sauce, chicken stock, or flavouring does not identify the filling.
      if (/\b(stock|broth|base|sauce|flavou?r|seasoning|concentrate|bouillon|extract|fat|lard|gelatin)\b/i.test(ingredient)) continue;
      const protein = proteins.find(([type, , pattern]) => food.meats.includes(type) && pattern.test(ingredient)
        && !(type === 'shellfish' && /imitation crab/i.test(ingredient)));
      if (protein) return `${protein[1]}, ${food.serving}`;
    }
    return food.serving;
  }

  function syncFoodAddButton(button, food) {
    const selected = selectingFoods && selectedFoods.has(food);
    const existing = selected && originalSelections.get(food)?.key === foodLogKey(food);
    const added = selectingFoods ? selected : food.added > 0;
    const amount = selected ? food.added || food.quantity : food.added;
    const quantity = button.closest('.food-controls').querySelector('.food-quantity');
    const quantityValue = quantity.querySelector('.food-quantity-value');
    const displayedAmount = String(added ? amount : food.quantity);
    quantity.classList.toggle('has-added', added);
    quantity.classList.toggle('is-existing', existing);
    quantityValue.textContent = displayedAmount;
    quantityValue.classList.toggle('food-quantity-value--compact', displayedAmount.length > 1);
    button.classList.toggle('has-added', added);
    button.classList.toggle('is-existing', existing);
    button.setAttribute('aria-pressed', String(added));
    button.disabled = false;
    button.setAttribute('aria-label', selectingFoods
      ? `${selected ? 'Deselect' : 'Select'} ${food.name}`
      : added ? `Remove ${food.name}, ${foodAmountLabel(food, food.added)} added`
      : `Add ${food.name}`);
    if (added || selectingFoods) {
      button.removeAttribute('aria-haspopup');
      button.removeAttribute('aria-controls');
    } else {
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', mealSheet.open ? 'add-meal-dialog' : 'add-tray');
    }
  }

  function foodThumbnailMarkup(food) {
    return `<span class="food-thumbnail${food.image ? '' : ' food-thumbnail--placeholder'}"${food.image ? ` style="--food-image-scale: ${food.imageScale || 1}; --food-image-position: ${food.imagePosition || '50% 50%'}"` : ''}>
      ${food.image ? `<img src="assets/foods/${food.image}" alt="" width="56" height="56" loading="lazy" decoding="async">` : icon(isDrink(food) ? 'drink' : food.category === 'Bakery' ? 'cookie' : 'plate')}
    </span>`;
  }

  function sizeServingLabel(food) {
    return food.serving.split(',').slice(1).join(',').trim();
  }

  function createFoodRow(food, sizeOnly = false) {
    const row = document.createElement('li');
    const addin = Boolean(food.starbucksAddinFor);
    const standaloneStarbucks = !sizeOnly && food.nutrition?.starbucks;
    let name = food.name;
    let serving = foodServingLabel(food);
    if (addin) {
      name = food.addinLabel;
    } else if (sizeOnly) {
      name = food.serving.split(',')[0];
      serving = sizeServingLabel(food);
    } else if (standaloneStarbucks) {
      name = food.sourceName;
      serving = sizeServingLabel(food) || serving;
    }
    row.className = `menu-food${addin ? ' menu-food--addin' : sizeOnly ? ' menu-food--size' : ''}`;
    row.dataset.foodId = food.id;
    row.innerHTML = `
      <button class="food-info" type="button" data-action="nutrition" aria-label="Nutrition facts for ${escapeHtml(food.name)}" aria-haspopup="dialog" aria-controls="nutrition-dialog">
        ${sizeOnly || addin ? '' : foodThumbnailMarkup(food)}
        <span class="food-details">
          <span class="food-name">${escapeHtml(name)}</span>
          <span class="food-serving">${escapeHtml(serving)}</span>
        </span>
      </button>
      <div class="food-controls">
        <button class="food-quantity" type="button" data-action="edit" aria-label="Edit ${escapeHtml(food.name)} quantity, ${foodAmountLabel(food, food.quantity)}" aria-haspopup="dialog" aria-controls="portion-dialog">
          <span class="food-quantity-value">${food.quantity}</span>
        </button>
        <button class="food-add" type="button" data-action="add">${icon('plus')}${icon('check')}</button>
      </div>`;
    syncFoodAddButton(row.querySelector('.food-add'), food);
    return row;
  }

  function createFoodList(items) {
    const rows = document.createElement('ul');
    rows.className = 'menu-food-list';
    const products = new Map();
    const expandedProducts = mealSheet.open ? expandedSheetProducts : expandedMenuProducts;
    items.forEach((food) => {
      if (!hasStarbucksOptions(food)) {
        rows.append(createFoodRow(food));
        return;
      }
      const productName = food.starbucksAddinFor || food.sourceName;
      const key = starbucksProductKey(food);
      if (!products.has(key)) {
        const card = document.createElement('li');
        card.className = 'menu-product-card';
        const heading = document.createElement('div');
        heading.className = 'menu-product-heading';
        const product = food.starbucksAddinFor
          ? foods.find((item) => item.sourceName === productName && item.station === food.station) : food;
        heading.innerHTML = `${foodThumbnailMarkup(product)}<h4 class="menu-product-title">${escapeHtml(productName)}</h4>`;
        const sizes = document.createElement('ul');
        sizes.id = `menu-product-options-${++nextProductOptionsId}`;
        sizes.className = 'menu-product-sizes';
        sizes.setAttribute('aria-label', `${productName} options`);
        sizes.hidden = !expandedProducts.has(key);
        const toggle = document.createElement('button');
        toggle.className = 'menu-product-toggle';
        toggle.type = 'button';
        toggle.setAttribute('aria-label', `${productName} options`);
        toggle.setAttribute('aria-expanded', String(!sizes.hidden));
        toggle.setAttribute('aria-controls', sizes.id);
        toggle.innerHTML = icon('expand-more');
        let sizeAnimation;
        toggle.addEventListener('click', () => {
          const expanding = toggle.getAttribute('aria-expanded') !== 'true';
          const height = sizes.getBoundingClientRect().height;
          const opacity = getComputedStyle(sizes).opacity;
          sizeAnimation?.cancel();
          toggle.setAttribute('aria-expanded', String(expanding));
          if (expanding) expandedProducts.add(key);
          else expandedProducts.delete(key);
          sizes.inert = !expanding;
          if (reducedMotion.matches) {
            sizes.hidden = !expanding;
            return;
          }
          sizes.hidden = false;
          const animation = sizes.animate([
            { height: `${height}px`, opacity: height ? opacity : 0 },
            { height: `${expanding ? sizes.scrollHeight : 0}px`, opacity: expanding ? 1 : 0 },
          ], { duration: 240, easing: 'cubic-bezier(.2, 0, 0, 1)' });
          sizeAnimation = animation;
          animation.onfinish = () => {
            sizes.hidden = !expanding;
            animation.cancel();
            sizeAnimation = undefined;
          };
        });
        heading.append(toggle);
        card.append(heading, sizes);
        products.set(key, sizes);
        rows.append(card);
      }
      products.get(key).append(createFoodRow(food, true));
    });
    return rows;
  }

  const globalEatsPastaIngredients = new Set([
    'Spaghetti', 'Penne Pasta', 'Rotini Pasta',
    'Herbed Tomato Sauce', 'Alfredo Sauce', 'Pomodoro Sauce',
    'Bolognese Meat Sauce', 'Vegetarian Bolognese Sauce',
    'Arrabbiata Pasta Sauce', 'Creamy Pesto Sauce',
  ]);

  function isIngredient(food) {
    if (food.station === 'global-eats') {
      return food.meal === 'Dinner' && globalEatsPastaIngredients.has(food.sourceName);
    }
    const ingredientCategories = {
      'drink-station': ['Coffee & tea', 'Add-ins'],
      create: ['Pastas', 'Bases', 'Proteins', 'Vegetables & herbs', 'Sauces & curries', 'Cheeses'],
      stacks: ['Breads & wraps', 'Proteins', 'Cheeses', 'Vegetables', 'Spreads & sauces'],
      'hot-plate': ['Bases', 'Proteins', 'Vegetables', 'Sauces & dips', 'Toppings'],
      'fresh-bowl': ['Bases', 'Proteins', 'Vegetables & sides', 'Sauces & dips', 'Toppings'],
      'leaf-market': food.meal === 'Breakfast'
        ? ['Yogurt & granola', 'Toppings']
        : ['Greens & vegetables', 'Proteins & legumes', 'Toppings', 'Dressings'],
    };
    return ingredientCategories[food.station]?.includes(food.category) || false;
  }

  function ingredientBuilder(stationId, stationFoods) {
    if (stationId === 'drink-station') return { name: 'Coffee & Tea' };
    if (stationId === 'global-eats') return { name: 'Pasta' };
    const meal = stationFoods[0]?.meal;
    if (stationId === 'leaf-market' && meal === 'Breakfast') {
      return { name: 'Yogurt', bases: stationFoods.filter((food) => /yogurt/i.test(food.name)) };
    }
    if (stationId === 'create') {
      if (meal === 'Breakfast') {
        const base = stationFoods.find((food) => food.sourceName === 'Omelette Station');
        return { name: base?.name || 'Omelette', base };
      }
      if (stationFoods.some((food) => food.category === 'Pastas')) return { name: 'Pasta' };
      if (stationFoods.some((food) => food.category === 'Sauces & curries' && /curry/i.test(food.name))) return { name: 'Curry' };
      return { name: 'Create' };
    }
    if (stationId === 'hot-plate') {
      const base = stationFoods.find((food) => food.category === 'Breakfast dishes');
      if (base) return { name: base.name, base };
      return { name: stationFoods.some((food) => food.name.includes('Shawarma')) ? 'Shawarma' : 'Teppanyaki' };
    }
    if (stationId === 'fresh-bowl') {
      return { name: stationFoods.some((food) => food.name.includes('Falafel')) ? 'Mediterranean bowl' : 'Rice bowl' };
    }
    return { name: stationId === 'stacks' ? 'Sandwich' : 'Salad' };
  }

  function renderStations() {
    const stations = [{ id: 'all', name: 'All' }, ...availableStations()];
    if (!stations.some((item) => item.id === station)) station = 'all';
    const buttons = stations.map((item) => {
      const button = document.createElement('button');
      button.className = 'station-chip';
      button.type = 'button';
      button.dataset.station = item.id;
      button.setAttribute('aria-pressed', String(item.id === station));
      button.textContent = item.name;
      return button;
    });
    const filterButton = document.createElement('button');
    filterButton.className = 'menu-filter-toggle';
    filterButton.type = 'button';
    filterButton.setAttribute('aria-haspopup', 'dialog');
    filterButton.setAttribute('aria-controls', 'menu-filter-dialog');
    filterButton.innerHTML = `${icon('tune')}<span class="menu-filter-count" aria-hidden="true" hidden></span>`;
    buttons.unshift(filterButton);
    stationPicker.replaceChildren(...buttons);
    syncFilterButton();
    stationPicker.setAttribute('aria-label', venueCatalogue() ? `${selectedLocation} categories and filters` : `${selectedMeal} stations and filters`);
    const active = stationPicker.querySelector('[aria-pressed="true"]');
    stationPicker.scrollLeft = station === 'all' ? 0 : active.offsetLeft - stationPicker.firstElementChild.offsetLeft;
  }

  function filterCount() {
    return Number(menuFilters.diet !== 'any') + menuFilters.meats.length + menuFilters.items.length;
  }

  function syncFilterButton() {
    const button = stationPicker.querySelector('.menu-filter-toggle');
    const count = filterCount();
    button.classList.toggle('has-filters', count > 0);
    button.setAttribute('aria-label', count ? `Filter menu, ${count} ${count === 1 ? 'filter' : 'filters'} applied` : 'Filter menu');
    button.setAttribute('aria-expanded', String(filterDialog.open));
    const badge = button.querySelector('.menu-filter-count');
    badge.hidden = count === 0;
    badge.textContent = count;
  }

  function syncMeatOptions() {
    const diet = filterForm.elements['menu-diet'].value;
    const vegan = diet === 'vegan';
    const availableMeats = new Set(foods.flatMap((food) => food.meats));
    const matchingMeats = new Set([...availableMeats].filter((meat) => !vegan && (diet !== 'halal' || meat !== 'pork')));
    filterForm.querySelectorAll('[name="menu-meat"]').forEach((input) => {
      const available = input.value === 'any-meat' ? availableMeats.size > 0 : availableMeats.has(input.value);
      const matching = input.value === 'any-meat' ? matchingMeats.size > 0 : matchingMeats.has(input.value);
      input.closest('label').hidden = !available;
      input.disabled = vegan || !matching || (diet === 'halal' && input.value === 'any-meat');
      if (input.disabled) input.checked = false;
    });
    filterForm.querySelector('.menu-meat-options').disabled = vegan;
    if (vegan) filterForm.querySelectorAll('[name="menu-meat"]').forEach((input) => { input.checked = false; });
  }

  function openMenuFilters() {
    filterForm.elements['menu-diet'].value = menuFilters.diet;
    filterForm.querySelectorAll('[name="menu-items"]').forEach((input) => {
      input.checked = input.value === 'all' ? !menuFilters.items.length : menuFilters.items.includes(input.value);
    });
    filterForm.querySelectorAll('[name="menu-meat"]').forEach((input) => { input.checked = menuFilters.meats.includes(input.value); });
    syncMeatOptions();
    filterDialog.showModal();
    filterForm.querySelector('[name="menu-diet"]:checked').focus({ preventScroll: true });
    syncFilterButton();
  }

  filterForm.addEventListener('change', (event) => {
    const input = event.target;
    if (input.name === 'menu-items') {
      const options = [...filterForm.querySelectorAll('[name="menu-items"]')];
      if (input.checked) {
        options.forEach((other) => {
          if (other !== input && (input.value === 'all' || other.value === 'all')) other.checked = false;
        });
      }
      if (!options.some((option) => option.checked)) options.find((option) => option.value === 'all').checked = true;
    }
    if (input.name === 'menu-meat' && input.checked) {
      filterForm.querySelectorAll('[name="menu-meat"]').forEach((other) => {
        if (other !== input && (input.value === 'any-meat' || other.value === 'any-meat')) other.checked = false;
      });
    }
    syncMeatOptions();
  });
  filterDialog.querySelector('.menu-filter-close').addEventListener('click', () => filterDialog.close());
  filterDialog.querySelector('.menu-filter-clear').addEventListener('click', () => {
    filterForm.reset();
    syncMeatOptions();
    menuFilters = { diet: 'any', meats: [], items: [] };
    menuContent.scrollTop = 0;
    filterFoods();
    syncFilterButton();
  });
  filterDialog.addEventListener('close', () => {
    syncFilterButton();
    stationPicker.querySelector('.menu-filter-toggle').focus({ preventScroll: true });
  });
  filterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    menuFilters = {
      diet: filterForm.elements['menu-diet'].value,
      items: [...filterForm.querySelectorAll('[name="menu-items"]:checked')].map((input) => input.value).filter((value) => value !== 'all'),
      meats: [...filterForm.querySelectorAll('[name="menu-meat"]:checked')].map((input) => input.value),
    };
    menuContent.scrollTop = 0;
    filterFoods();
    filterDialog.close();
    syncFilterButton();
  });

  function matchesDietaryFilter(food) {
    return menuFilters.diet === 'any' || food.diets.includes(menuFilters.diet);
  }

  function matchesFoodFilters(food) {
    if (ingredientFocus && isFocusedIngredient(food)) return true;
    const matchesItems = !menuFilters.items.length
      || (menuFilters.items.includes('favourited') && favourites.has(food.sourceName || food.name))
      || (menuFilters.items.includes('added') && food.added > 0);
    return matchesItems && matchesDietaryFilter(food) && (!menuFilters.meats.length
      || (menuFilters.meats.includes('any-meat') ? food.meats.length > 0 : menuFilters.meats.some((meat) => food.meats.includes(meat))));
  }

  function filterFoods() {
    clearSearch.hidden = !search.value;
    submitSearch.hidden = !search.value.trim();
    foodAnimation?.cancel();
    const query = search.value.trim().toLocaleLowerCase();
    const matches = (food) => food.name.toLocaleLowerCase().includes(query);
    let count = 0;
    const groups = [];
    const vending = selectedLocation === 'Vending Machines';
    const venue = venueCatalogue();
    const mealSections = vending ? window.nutritionVending.machines.map((item) => ({ ...item, meal: 'Snack' }))
      : venue ? venue.categories
      : visibleMeals().flatMap((meal) => stationsByMeal[meal].map((item) => ({ ...item, meal })));
    const commonDrinks = mealSections.find((item) => item.id === 'drink-station'
      && foods.some((food) => food.station === item.id && food.meal === item.meal));
    const sections = drinkMenu
      ? [...(commonDrinks ? [commonDrinks] : []), ...mealSections.filter((item) => item.id !== 'drink-station')]
      : mealSections;
    sections.forEach((item) => {
      if (!ingredientFocus && station !== 'all' && station !== item.id) return;
      const stationFoods = foods.filter((food) => food.station === item.id && food.meal === item.meal
        && (!drinkMenu || isDrink(food)));
      if (!stationFoods.length) return;
      const choices = stationFoods.filter(isIngredient);
      let builder = choices.length ? ingredientBuilder(item.id, stationFoods) : null;
      if (!ingredientFocus && builder && ((builder.base && !matchesDietaryFilter(builder.base))
        || (builder.bases && !builder.bases.some(matchesDietaryFilter)))) builder = null;
      const dishes = stationFoods.filter((food) => (!builder || !isIngredient(food)) && food !== builder?.base && matchesFoodFilters(food) && matches(food));
      const builderMatches = builder && (builder.name.toLocaleLowerCase().includes(query) || builder.base?.sourceName.toLocaleLowerCase().includes(query));
      const ingredients = builder ? choices.filter((food) => matchesFoodFilters(food) && (builderMatches || matches(food))) : [];
      if (!dishes.length && !ingredients.length) return;
      count += dishes.length + ingredients.length;
      const group = document.createElement('section');
      group.className = 'menu-food-group';
      const heading = document.createElement('h3');
      const sectionId = `foods-${item.meal.toLowerCase()}-${item.id}`;
      heading.id = sectionId;
      heading.className = 'menu-station-heading';
      const selectedStation = station !== 'all' && (vending || venue || selectedMeal !== 'All');
      heading.classList.toggle('is-selected-station', selectedStation);
      heading.hidden = selectedStation && mealSheet.open;
      const expanded = station !== 'all' || Boolean(query) || filterCount() > 0 || !collapsedStations.has(`${item.meal}:${item.id}`);
      const toggle = document.createElement('button');
      toggle.className = 'menu-station-toggle';
      toggle.type = 'button';
      toggle.dataset.action = 'toggle-station';
      toggle.dataset.stationId = item.id;
      toggle.dataset.meal = item.meal;
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-controls', `${sectionId}-content`);
      toggle.innerHTML = `<span>${!vending && !venue && selectedMeal === 'All' && !(drinkMenu && item.id === 'drink-station') ? `${item.meal} · ` : ''}${escapeHtml(item.name)}</span>${icon('expand-more')}`;
      heading.append(toggle);
      const select = document.createElement('button');
      select.className = 'menu-station-select';
      select.type = 'button';
      select.dataset.action = 'select-station';
      select.dataset.stationId = item.id;
      select.dataset.meal = item.meal;
      select.setAttribute('aria-label', `Select items from ${item.name}`);
      select.innerHTML = icon('select-items');
      heading.append(select);
      group.setAttribute('aria-labelledby', heading.id);
      group.append(heading);
      const content = document.createElement('div');
      content.id = `${sectionId}-content`;
      content.className = 'menu-station-content';
      content.hidden = !expanded;
      if (dishes.length) content.append(createFoodList(dishes));
      if (ingredients.length) {
        const section = document.createElement('section');
        section.className = 'menu-ingredients';
        section.dataset.ingredientStation = item.id;
        section.dataset.ingredientMeal = item.meal;
        if (builder.base) section.dataset.builderFoodId = builder.base.id;
        const title = document.createElement('h4');
        title.id = `${sectionId}-ingredients`;
        title.className = 'menu-ingredients-heading';
        title.textContent = item.id === 'drink-station' ? `${builder.name} - Pick your add-ins` : `${builder.name} - Pick your ingredients`;
        section.setAttribute('aria-labelledby', title.id);
        section.append(title, createFoodList(ingredients));
        content.append(section);
      }
      group.append(content);
      groups.push(group);
    });
    list.replaceChildren(...groups);
    if (ingredientFocus) {
      menuContent.querySelector('.menu-header').inert = true;
      for (const group of groups) {
        const section = group.querySelector('.menu-ingredients');
        const focused = section?.dataset.ingredientStation === ingredientFocus.station
          && section?.dataset.ingredientMeal === ingredientFocus.meal;
        group.classList.toggle('is-unfocused-ingredients', !focused);
        group.inert = !focused;
        if (focused) {
          section.classList.add('is-focused-ingredients');
          group.querySelector('.menu-station-content').hidden = false;
          group.querySelector('.menu-station-heading').inert = true;
          for (const sibling of section.parentElement.children) {
            if (sibling !== section) { sibling.inert = true; sibling.classList.add('is-unfocused-ingredients'); }
          }
        }
      }
    }
    syncBackToTop();
    empty.hidden = count > 0;
    if (!count) {
      const hasStationFoods = foods.some((food) => station === 'all' || food.station === station);
      empty.textContent = !foods.length
        ? vending && drinkMenu ? 'No vending machine drinks available yet.'
        : `No ${selectedMeal === 'All' ? '' : `${selectedMeal.toLowerCase()} `}menu listed for ${menuDate.textContent}.`
        : filterCount() > 0
        ? 'No items match these filters. Try changing your search or clearing a filter.'
        : hasStationFoods
        ? 'No items match your search. Try another search or station.'
        : `No items listed for ${availableStations().find((item) => item.id === station)?.name || 'this machine'}.`;
    }
  }

  search.addEventListener('input', filterFoods);
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    filterFoods();
    search.blur();
  });
  clearSearch.addEventListener('click', () => {
    search.value = '';
    filterFoods();
    search.focus({ preventScroll: true });
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      search.blur();
    }
  });

  // Mobile keyboards can cover the layout viewport without resizing it.
  // Keep the scrolling menu (including its last result) inside the visible area.
  function syncSearchViewport() {
    const viewport = window.visualViewport;
    if (!viewport || viewport.scale !== 1) return;
    if (document.activeElement !== search) {
      menuContent.style.removeProperty('max-height');
      mealSheet.style.removeProperty('height');
      return;
    }
    mealSheet.style.height = `${viewport.height}px`;
    const top = menuContent.getBoundingClientRect().top;
    menuContent.style.maxHeight = `${Math.max(0, viewport.offsetTop + viewport.height - top)}px`;
    const field = searchForm.getBoundingClientRect();
    const bottom = menuContent.getBoundingClientRect().bottom;
    if (field.bottom > bottom) menuContent.scrollTop += field.bottom - bottom + 8;
    else if (field.top < top) menuContent.scrollTop -= top - field.top + 8;
  }
  search.addEventListener('focus', () => requestAnimationFrame(syncSearchViewport));
  search.addEventListener('blur', syncSearchViewport);
  window.visualViewport?.addEventListener('resize', syncSearchViewport);
  window.visualViewport?.addEventListener('scroll', syncSearchViewport);
  window.addEventListener('resize', syncSearchViewport);

  // Emulate a horizontal swipe with the preview's mouse cursor.
  let stationSwipe = null;
  let suppressStationClick = false;
  stationPicker.addEventListener('pointerdown', (event) => {
    suppressStationClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    stationSwipe = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: stationPicker.scrollLeft,
      dragging: false,
    };
  });
  window.addEventListener('pointermove', (event) => {
    if (!stationSwipe || event.pointerId !== stationSwipe.pointerId) return;
    const distance = event.clientX - stationSwipe.startX;
    if (!stationSwipe.dragging) {
      if (Math.abs(distance) < 6) return;
      if (Math.abs(event.clientY - stationSwipe.startY) > Math.abs(distance)) {
        stationSwipe = null;
        return;
      }
      stationSwipe.dragging = true;
      stationPicker.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    stationPicker.scrollLeft = stationSwipe.scrollLeft - distance;
  });
  function endStationSwipe(event) {
    if (!stationSwipe || event.pointerId !== stationSwipe.pointerId) return;
    suppressStationClick = stationSwipe.dragging;
    stationSwipe = null;
    if (stationPicker.hasPointerCapture(event.pointerId)) {
      stationPicker.releasePointerCapture(event.pointerId);
    }
  }
  window.addEventListener('pointerup', endStationSwipe);
  window.addEventListener('pointercancel', endStationSwipe);
  stationPicker.addEventListener('lostpointercapture', endStationSwipe);
  stationPicker.addEventListener('click', (event) => {
    if (event.target.closest('.menu-filter-toggle')) {
      openMenuFilters();
      return;
    }
    if (!suppressStationClick || event.detail === 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressStationClick = false;
  }, true);

  stationPicker.addEventListener('click', (event) => {
    const button = event.target.closest('.station-chip');
    if (!button || station === button.dataset.station) return;
    station = button.dataset.station;
    stationPicker.querySelectorAll('.station-chip').forEach((chip) => {
      chip.setAttribute('aria-pressed', String(chip === button));
    });
    filterFoods();
    if (!reducedMotion.matches) {
      const results = empty.hidden ? list : empty;
      foodAnimation = results.animate([
        { opacity: 0 },
        { opacity: 1 },
      ], { duration: 180, easing: 'ease-out' });
    }
  });

  let foodHold;
  let heldFoodButton;

  function cancelFoodHold() {
    clearTimeout(foodHold?.timer);
    foodHold = undefined;
  }

  list.addEventListener('pointerdown', (event) => {
    cancelFoodHold();
    heldFoodButton = undefined;
    const button = event.target.closest('.food-add');
    if (!button || button.disabled || event.button !== 0 || !event.isPrimary
      || (!mealSheet.open && currentPage !== 'menu') || closingMealSheet || selectingFoods) return;
    const food = foods[Number(button.closest('.menu-food').dataset.foodId)];
    if (food.added > 0 || !isFocusedIngredient(food)) return;
    foodHold = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      timer: setTimeout(() => {
        cancelFoodHold();
        if ((!mealSheet.open && currentPage !== 'menu') || closingMealSheet || selectingFoods || !button.isConnected) return;
        setSelectionMode(true, false);
        button.click();
        heldFoodButton = button;
      }, 500),
    };
  });
  window.addEventListener('pointermove', (event) => {
    if (foodHold?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - foodHold.x, event.clientY - foodHold.y) > 10) cancelFoodHold();
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, (event) => {
    if (foodHold?.id === event.pointerId) cancelFoodHold();
  }));
  window.addEventListener('blur', cancelFoodHold);
  mealSheet.addEventListener('close', cancelFoodHold);
  menuContent.addEventListener('scroll', cancelFoodHold, { passive: true });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    if (button === heldFoodButton && event.detail > 0) {
      heldFoodButton = undefined;
      event.preventDefault();
      return;
    }
    const action = button.dataset.action;
    if (action === 'select-station') {
      setSelectionMode(true);
      return;
    }
    if (action === 'toggle-station') {
      const expanded = button.getAttribute('aria-expanded') !== 'true';
      const key = `${button.dataset.meal}:${button.dataset.stationId}`;
      if (expanded) collapsedStations.delete(key);
      else collapsedStations.add(key);
      button.setAttribute('aria-expanded', String(expanded));
      document.getElementById(button.getAttribute('aria-controls')).hidden = !expanded;
      return;
    }
    const row = button.closest('.menu-food');
    const food = foods[Number(row.dataset.foodId)];
    if (!isFocusedIngredient(food)) return;
    handleFoodAction(event, button, row, food);
  });

  function handleFoodAction(event, button, row, food) {
    const { action } = button.dataset;
    if (action === 'nutrition') {
      // Preserve the full-card highlight while ignoring pointer clicks near the controls.
      const controls = row.querySelector('.food-controls').getBoundingClientRect();
      if (event.detail > 0 && event.clientX >= controls.left - 4) return;
      openNutrition(food, button);
    } else if (action === 'edit') {
      openMenuQuantityEditor(food, button);
    } else if (action === 'add') {
      if (closingMealSheet) return;
      if (selectingFoods) {
        if (selectedFoods.has(food)) selectedFoods.delete(food);
        else selectedFoods.set(food, selectedDate);
        syncFoodAddButton(button, food);
        syncMealSelection();
        return;
      }
      if (food.added > 0) {
        const key = foodLogKey(food);
        const pending = window.nutritionDraft?.getQuantity(selectedDate, key) || 0;
        if (pending) window.nutritionDraft.remove(selectedDate, key);
        if (!pending || window.nutritionTrack?.getQuantity(selectedDate, key)) {
          document.dispatchEvent(new CustomEvent('nutrition:logchange', { detail: {
            date: selectedDate, key, quantity: 0,
            food: { name: food.name, meal: food.meal },
          } }));
        }
        setMenuNotice(`${food.name} removed.`);
        if (!button.isConnected) (list.querySelector('.food-add') || search).focus({ preventScroll: true });
        return;
      }
      addFoodToTray(food, suggestionFoodRows.has(row) ? button : undefined);
    }
  }

  function addFoodToTray(food, trigger) {
    const { meal, kind } = foodDestination(food);
    if (mealSheet.open) pickedMeals.add(meal);
    document.dispatchEvent(new CustomEvent('nutrition:mealpicked', { detail: {
      date: selectedDate, key: foodLogKey(food), quantity: food.quantity,
      ...(trigger ? { trigger, kind: 'meal' } : kind ? { kind } : {}),
      food: { name: food.name, image: food.image, meal, category: food.category, serving: food.serving, nutrition: food.nutrition, ingredientGroup: foodIngredientGroup(food), diningCommonsMeal: food.diningCommonsMeal, diets: food.diets },
    } }));
    if (mealSheet.open) closeMealSheet();
  }

  function openMenuQuantityEditor(food, trigger) {
    const unit = food.measureUnit || 'each';
    let fixedServing;
    if (food.nutrition?.referenceOnly) fixedServing = food.nutrition.prototypePackage ? 'package' : 'reference serving';
    else if (hasVenueNutrition(food)) fixedServing = food.serving;
    openQuantityEditor({
      name: food.name, quantity: food.quantity, trigger, unit, fixedServing,
      onSave: (quantity, selectedUnit) => saveMenuQuantity(food, trigger, quantity, selectedUnit),
      focusFallback: () => search.focus({ preventScroll: true }),
    });
  }

  function openQuantityEditor({ name, quantity, trigger, unit = 'each', fixedServing, min = quantityMin,
    max = quantityMax, step = quantityStep, allowAnyStep = false, onSave, onRemove, focusFallback }) {
    if (portionDialog.open) return;
    quantityEdit = { trigger, step, onSave, onRemove, focusFallback };
    portionDialog.querySelector('.portion-food-name').textContent = name;
    setServingUnit(unit);
    unitToggle.disabled = fixedServing != null;
    if (unitToggle.disabled) document.querySelector('#portion-unit-value').textContent = fixedServing;
    portionRemove.hidden = !onRemove;
    quantityInput.min = min;
    quantityInput.max = max;
    quantityInput.step = step;
    quantityInput.value = formatQuantity(quantity);
    if (allowAnyStep || quantityInput.validity.stepMismatch) quantityInput.step = 'any';
    syncQuantityControls();
    portionDialog.showModal();
  }

  window.openNutritionQuantityEditor = openQuantityEditor;

  function formatQuantity(quantity) {
    return Number.isInteger(quantity) ? quantity.toFixed(1) : String(quantity);
  }

  function syncQuantityControls() {
    quantityDecrease.disabled = !quantityInput.value || quantityInput.valueAsNumber <= Number(quantityInput.min);
    quantityIncrease.disabled = quantityInput.valueAsNumber >= Number(quantityInput.max);
  }

  function setServingUnit(unit) {
    portionUnit.value = unit;
    document.querySelector('#portion-unit-value').textContent = unit;
    unitButtons.forEach((button) => {
      const selected = button.dataset.unit === unit;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
  }

  function closeUnitPicker(restoreFocus = false) {
    if (unitDialog.open) unitDialog.close();
    unitToggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) unitToggle.focus({ preventScroll: true });
  }

  function openUnitPicker() {
    quantityInput.blur();
    if (unitDialog.open) return;
    unitDialog.showModal();
    unitToggle.setAttribute('aria-expanded', 'true');
    const selected = unitButtons.find((button) => button.dataset.unit === portionUnit.value) || unitButtons[0];
    selected.focus({ preventScroll: true });
    selected.scrollIntoView({ block: 'center' });
  }

  unitToggle.addEventListener('click', openUnitPicker);
  unitToggle.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    openUnitPicker();
  });
  unitOptions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-unit]');
    if (!button) return;
    setServingUnit(button.dataset.unit);
    closeUnitPicker(true);
  });
  unitOptions.addEventListener('keydown', (event) => {
    const index = unitButtons.indexOf(document.activeElement);
    let next;
    if (event.key === 'ArrowDown') next = (index + 1) % unitButtons.length;
    if (event.key === 'ArrowUp') next = (index - 1 + unitButtons.length) % unitButtons.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = unitButtons.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      unitButtons[next].focus({ preventScroll: true });
      unitButtons[next].scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeUnitPicker(true);
    }
  });
  unitDialog.querySelector('.portion-unit-close').addEventListener('click', () => closeUnitPicker(true));
  unitDialog.addEventListener('close', () => {
    unitToggle.setAttribute('aria-expanded', 'false');
    if (portionDialog.open) unitToggle.focus({ preventScroll: true });
  });
  unitDialog.addEventListener('click', (event) => {
    if (event.target !== unitDialog) return;
    const bounds = unitDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom) closeUnitPicker(true);
  });

  function foodLogKey(food) {
    const { meal, kind } = foodDestination(food);
    const sourceMeal = kind === 'snack' && food.diningCommonsMeal ? [food.diningCommonsMeal] : [];
    return [meal, food.station, ...sourceMeal, food.sourceName || food.name, food.serving, food.measureUnit || 'each'].join(':');
  }

  function foodAmountLabel(food, amount) {
    const unit = food.measureUnit;
    if (!unit || unit === 'each' || unit === 'serving') return `${amount} ${amount === 1 ? 'serving' : 'servings'}`;
    const plural = ['piece', 'slice', 'cup'].includes(unit) && amount !== 1 ? `${unit}s` : unit;
    return `${amount} ${plural}`;
  }

  for (const [button, step] of [[quantityDecrease, 'stepDown'], [quantityIncrease, 'stepUp']]) {
    button.addEventListener('click', () => {
      if (quantityInput.value) {
        const inputStep = quantityInput.step;
        quantityInput.step = quantityEdit.step;
        quantityInput[step]();
        quantityInput.step = inputStep;
        if (quantityInput.validity.valid) quantityInput.value = formatQuantity(quantityInput.valueAsNumber);
      } else quantityInput.value = '1.0';
      syncQuantityControls();
    });
  }
  quantityInput.addEventListener('input', syncQuantityControls);
  quantityInput.addEventListener('change', () => {
    if (quantityInput.validity.rangeUnderflow) quantityInput.value = quantityInput.min;
    if (quantityInput.validity.valid) quantityInput.value = formatQuantity(quantityInput.valueAsNumber);
    syncQuantityControls();
  });

  portionDialog.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const { onSave } = quantityEdit;
    portionDialog.close();
    onSave(quantityInput.valueAsNumber, portionUnit.value);
  });
  portionRemove.addEventListener('click', () => {
    const { onRemove } = quantityEdit;
    portionDialog.close();
    onRemove();
  });

  function saveMenuQuantity(food, trigger, quantity, unit) {
    const previousUnit = food.measureUnit || 'each';
    if (unit !== previousUnit) {
      food.addedByUnit ||= {};
      food.addedByUnit[previousUnit] = food.added;
      food.added = food.addedByUnit[unit] || 0;
      food.serving = unit === 'each' ? food.nutrition?.portion || 'each' : unit;
    }
    food.quantity = quantity;
    food.measureUnit = unit;
    const suggestionRow = trigger.closest('.menu-food');
    const fromSuggestion = suggestionFoodRows.has(suggestionRow);
    const row = fromSuggestion ? suggestionRow : list.querySelector(`[data-food-id="${food.id}"]`);
    row.querySelector('.food-serving').textContent = row.classList.contains('menu-food--size')
      ? sizeServingLabel(food) : foodServingLabel(food);
    row.querySelector('.food-quantity').setAttribute('aria-label', `Edit ${food.name} quantity, ${foodAmountLabel(food, quantity)}`);
    const addButton = row.querySelector('.food-add');
    syncFoodAddButton(addButton, food);
    if (menuFilters.items.includes('added') && food.added === 0) filterFoods();
    if (!selectingFoods && !closingMealSheet && food.added === 0) {
      addFoodToTray(food, fromSuggestion ? trigger : undefined);
    }
  }
  portionDialog.querySelector('.portion-cancel').addEventListener('click', () => portionDialog.close());
  portionDialog.querySelector('.portion-close').addEventListener('click', () => portionDialog.close());
  portionDialog.addEventListener('close', () => {
    if (portionDialog.open) return;
    closeUnitPicker();
    const { trigger, focusFallback } = quantityEdit;
    quantityEdit = undefined;
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
    else focusFallback?.();
  });

  document.addEventListener('nutrition:logchange', (event) => {
    const { date, key, quantity } = event.detail;
    if (date !== selectedDate) return;
    syncSuggestionFoodQuantity(key, quantity, window.nutritionDraft?.getQuantity(date, key) || 0);
    foods.forEach((food) => {
      if (foodLogKey(food) !== key) return;
      food.added = quantity + (window.nutritionDraft?.getQuantity(date, key) || 0);
      const button = list.querySelector(`[data-food-id="${food.id}"] .food-add`);
      if (button) syncFoodAddButton(button, food);
    });
    if (menuFilters.items.includes('added')) filterFoods();
  });

  document.addEventListener('nutrition:draftchange', (event) => {
    const { date, key, quantity } = event.detail;
    // Opening the picker refreshes pending selections. Keep the outgoing row
    // unchanged while a new selection transitions into the review tray.
    if (date !== selectedDate || (mealSheet.open && quantity > 0)) return;
    syncSuggestionFoodQuantity(key, window.nutritionTrack?.getQuantity(date, key) || 0, quantity);
    foods.forEach((food) => {
      if (foodLogKey(food) !== key) return;
      food.added = (window.nutritionTrack?.getQuantity(date, key) || 0) + quantity;
      const button = list.querySelector(`[data-food-id="${food.id}"] .food-add`);
      if (button) syncFoodAddButton(button, food);
    });
    if (menuFilters.items.includes('added')) filterFoods();
  });

  function syncSuggestionFoodQuantity(key, logged, pending) {
    for (const [row, food] of suggestionFoodRows) {
      if (foodLogKey(food) !== key) continue;
      food.added = logged + pending;
      syncFoodAddButton(row.querySelector('.food-add'), food);
    }
  }

  document.addEventListener('nutrition:datechange', (event) => {
    if (selectedDate !== event.detail.date && suggestionDialog.open) suggestionDialog.close();
    selectedDate = event.detail.date;
    renderIntakeMeals();
    updateFoods();
    if (drinkMenu) renderStations();
    filterFoods();
  });

  document.addEventListener('DOMContentLoaded', () => {
    updateFoods();
    filterFoods();
  });

  showPage(pageFromHash());
  studentRecipeList.replaceChildren(...studentRecipes.map(createIntakeRow));
  renderIntakeMeals();
  renderStations();
  updateFoods();
  filterFoods();
})();
