const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/menu.js'), 'utf8');
const date = '2026-11-27';
const key = 'Breakfast:create:Toast:1 slice:each';
const foodState = new Map();
const listeners = {};
const listListeners = {};
const events = [];
const synced = [];
let filterCalls = 0;
let closeCalls = 0;
const button = { isConnected: true, dataset: { action: 'add' } };
const row = { dataset: { foodId: '0' } };
button.closest = () => row;
const context = vm.createContext({
  selectedDate: date,
  app: { dataset: { today: date } },
  dateFormat: new Intl.DateTimeFormat('en-US'),
  menuDate: {}, sectionTitle: {}, foodState, foods: [],
  mealSheet: { open: false }, closingMealSheet: false,
  selectingFoods: false,
  includeAddedSelections() {},
  menuFilters: { diet: 'any', meats: [], items: [] },
  menuContent: { scrollTop: 0 },
  window: {
    nutritionMenus: { Breakfast: { catalog: { toast: { name: 'Toast' } } } },
    resolveNutritionMenu: () => ({ menu: { stations: { create: [
      { food: 'toast', serving: '1 slice' },
    ] } } }),
    nutritionTrack: { getQuantity: (requestedDate, requestedKey) => {
      assert.equal(requestedDate, date);
      assert.equal(requestedKey, key);
      return 2;
    } },
  },
  document: {
    addEventListener: (name, handler) => { listeners[name] = handler; },
    dispatchEvent: (event) => { events.push(event); },
  },
  list: {
    addEventListener: (name, handler) => { listListeners[name] = handler; },
    querySelector: () => button,
  },
  CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
  visibleMeals: () => ['Breakfast'],
  syncFilterButton() {}, setMenuNotice() {}, syncBackToTop() {},
  syncFoodAddButton: (target, food) => { synced.push({ target, added: food.added }); },
  filterFoods: () => { filterCalls++; },
  closeMealSheet: () => { closeCalls++; },
});

function loadBetween(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `Missing source section: ${start}`);
  vm.runInContext(source.slice(from, to), context);
}
loadBetween('  function updateFoods()', '  function ');
loadBetween('  function foodLogKey(', '  function foodAmountLabel(');
loadBetween("  document.addEventListener('nutrition:logchange'", "  document.addEventListener('nutrition:datechange'");
loadBetween("  list.addEventListener('click'", '  function syncQuantityControls()');

// Both entry points must load the same saved quantities, including on reopening.
for (const open of [false, true, false, true]) {
  context.mealSheet.open = open;
  context.updateFoods();
  assert.equal(context.foods[0].added, 2, `Saved quantity with tray open=${open}`);
}

// Live changes must update controls and the Added filter in either view.
for (const open of [false, true]) {
  context.mealSheet.open = open;
  context.menuFilters.items = ['added'];
  for (const quantity of [3, 0]) {
    const before = filterCalls;
    listeners['nutrition:logchange']({ detail: { date, key, quantity } });
    assert.equal(context.foods[0].added, quantity);
    assert.equal(synced.at(-1).added, quantity);
    assert.equal(filterCalls, before + 1);
  }
  listeners['nutrition:logchange']({ detail: { date: '2026-11-28', key, quantity: 9 } });
  assert.equal(context.foods[0].added, 0, 'Another date must not change the current menu');
}

// A saved item's button removes it in both views; an unsaved item opens review.
for (const open of [false, true]) {
  context.mealSheet.open = open;
  context.foods[0].added = 2;
  listListeners.click({ target: { closest: () => button } });
  assert.equal(events.at(-1).type, 'nutrition:logchange');
  assert.equal(events.at(-1).detail.quantity, 0);
  assert.equal(events.at(-1).detail.key, key);
}
assert.equal(closeCalls, 0, 'Removing a saved item keeps the menu open');
for (const open of [false, true]) {
  context.mealSheet.open = open;
  context.foods[0].added = 0;
  listListeners.click({ target: { closest: () => button } });
  assert.equal(events.at(-1).type, 'nutrition:mealpicked');
  assert.equal(events.at(-1).detail.date, date);
}
assert.equal(closeCalls, 1, 'Picking an unsaved item closes the tray menu for review');

// Pending tray selections count as Added before saving, in both entry points.
let pending = 3;
context.window.nutritionDraft = { getQuantity: () => pending };
for (const open of [false, true]) {
  context.mealSheet.open = open;
  context.updateFoods();
  assert.equal(context.foods[0].added, 5, 'Saved and pending quantities are combined');
  listeners['nutrition:logchange']({ detail: { date, key, quantity: 1 } });
  assert.equal(context.foods[0].added, 4, 'A saved-log change retains the pending amount');
}
pending = 0;
listeners['nutrition:draftchange']({ detail: { date, key, quantity: 0 } });
assert.equal(context.foods[0].added, 2, 'Clearing the draft retains saved quantities');

pending = 1;
context.mealSheet.open = true;
const beforeSelection = { added: context.foods[0].added, controls: synced.length, filters: filterCalls };
listeners['nutrition:draftchange']({ detail: { date, key, quantity: 1 } });
assert.equal(context.foods[0].added, beforeSelection.added, 'The outgoing picker retains its appearance');
assert.equal(synced.length, beforeSelection.controls);
assert.equal(filterCalls, beforeSelection.filters);
context.updateFoods();
assert.equal(context.foods[0].added, 3, 'Reopening the picker includes the pending selection');

// Removing a pending-only item clears its draft rather than creating a log change.
pending = 1;
context.window.nutritionTrack.getQuantity = () => 0;
context.window.nutritionDraft.remove = (requestedDate, requestedKey) => {
  assert.equal(requestedDate, date);
  assert.equal(requestedKey, key);
  pending = 0;
  listeners['nutrition:draftchange']({ detail: { date, key, quantity: 0 } });
};
context.updateFoods();
const beforeRemoval = events.length;
listListeners.click({ target: { closest: () => button } });
assert.equal(pending, 0);
assert.equal(context.foods[0].added, 0);
assert.equal(events.length, beforeRemoval, 'Pending removal must not write to the saved log');
console.log('Menu/tray sync checks passed.');
