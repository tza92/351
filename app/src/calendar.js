(() => {
  const trigger = document.querySelector('.today-title');
  const dropdown = document.querySelector('#calendar-dropdown');
  const homeCalendarHost = dropdown.parentElement;
  const menuTrigger = document.querySelector('.menu-calendar-toggle');
  const trayTrigger = document.querySelector('.add-tray-date');
  const trackTrigger = document.querySelector('.track-calendar-toggle');
  const calendarModal = document.querySelector('#calendar-modal');
  const triggers = [trigger, menuTrigger, trayTrigger, trackTrigger];
  let activeTrigger = trigger;
  const grid = document.querySelector('.calendar-days');
  const monthHeading = document.querySelector('#calendar-month');
  const previous = document.querySelector('.calendar-previous');
  const next = document.querySelector('.calendar-next');
  const filterTrigger = document.querySelector('.calendar-filter');
  const filterPopover = document.querySelector('#calendar-filter-popover');
  const filterOptions = [...filterPopover.querySelectorAll('[data-filter]')];
  let appliedFilter = 'all';
  let savedFilter = 'all';
  const weekDays = [...document.querySelectorAll('.week .day')];
  const weekStrip = document.querySelector('.week');
  const streak = weekStrip.querySelector('.streak');
  const streakCount = streak.querySelector('text');
  const app = document.querySelector('.app');
  const dashboard = document.querySelector('.dashboard');
  let headerScrolled = false;
  const weekTitle = trigger.querySelector('.week-label-expanded');
  const weekRange = trigger.querySelector('.week-label-range');
  const today = addDays(new Date(), 0);
  const scheduledMenuEnd = fromKey('2026-12-27');
  const menuEndDate = today > scheduledMenuEnd ? today : scheduledMenuEnd;
  const menuEndMonth = new Date(menuEndDate.getFullYear(), menuEndDate.getMonth(), 1, 12);
  let selected = new Date(today);
  let pendingDate = new Date(selected);
  let month = new Date(today.getFullYear(), today.getMonth(), 1, 12);
  const fullDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
  const shortMonth = new Intl.DateTimeFormat('en-US', { month: 'short' });

  function key(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function fromKey(value) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day, 12);
  }

  function addDays(date, count) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count, 12);
  }

  function startOfWeek(date) {
    return addDays(date, -((date.getDay() + 6) % 7));
  }

  function renderStreak(now = new Date()) {
    const hasEntries = (date) => window.nutritionTrack?.hasEntries(key(date));
    const currentDay = addDays(now, 0);
    // A day can only break the streak once it has ended.
    let date = hasEntries(currentDay) ? currentDay : addDays(currentDay, -1);
    let count = 0;
    while (hasEntries(date)) {
      count++;
      date = addDays(date, -1);
    }
    streakCount.textContent = count;
    if (count >= 100) streakCount.setAttribute('textLength', '19');
    else streakCount.removeAttribute('textLength');
    streak.setAttribute('aria-label', `${count}-day streak`);
  }

  function refreshStreakAtMidnight() {
    const now = new Date();
    renderStreak(now);
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    setTimeout(refreshStreakAtMidnight, midnight - now);
  }

  function icon(name) {
    return `<svg class="icon day-plus${name === 'plus' ? ' day-add' : ''}" aria-hidden="true"><use href="#${name}"/></svg>`;
  }

  function renderWeekLabel() {
    const start = startOfWeek(selected);
    const currentWeek = key(start) === key(startOfWeek(today));
    const end = addDays(start, 6);
    const range = `${shortMonth.format(start)} ${start.getDate()}\u2013${start.getMonth() === end.getMonth() ? '' : `${shortMonth.format(end)} `}${end.getDate()}`;
    weekRange.textContent = range;
    trigger.classList.toggle('is-history', !currentWeek);
    trigger.setAttribute('aria-label', `Choose date, ${fullDate.format(selected)} selected`);
    menuTrigger.setAttribute('aria-label', `Choose menu date, ${fullDate.format(selected)} selected`);
    trayTrigger.setAttribute('aria-label', `Choose date to add to, ${fullDate.format(selected)} selected`);
    trackTrigger.setAttribute('aria-label', `Choose report date, ${fullDate.format(selected)} selected`);
  }

  function renderWeek() {
    app.dataset.selectedDate = key(selected);
    app.dataset.today = key(today);
    renderWeekLabel();
    const start = startOfWeek(selected);
    weekDays.forEach((button, index) => {
      const date = addDays(start, index);
      const dateKey = key(date);
      const isToday = dateKey === key(today);
      const isSelected = dateKey === key(selected);
      const isFuture = date > today;
      const isComplete = !isFuture && Boolean(window.nutritionTrack?.hasEntries(dateKey));
      const canAddFood = isToday || isSelected;
      button.dataset.date = dateKey;
      button.classList.toggle('is-selected', isSelected);
      button.classList.toggle('day--complete', isComplete);
      button.classList.toggle('day--future', isFuture);
      button.classList.toggle('day--missed', date < today && !isComplete);
      button.disabled = false;
      button.setAttribute('aria-pressed', String(isSelected));
      if (isToday) button.setAttribute('aria-current', 'date');
      else button.removeAttribute('aria-current');
      const state = isComplete ? 'completed' : isFuture ? 'upcoming' : isToday ? 'today' : 'not completed';
      button.setAttribute('aria-label', `${fullDate.format(date)}, ${state}`);
      button.querySelector('.day-circle').innerHTML = isComplete ? icon('check') : canAddFood ? icon('plus') : '';
      if (canAddFood) {
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', 'add-tray');
        button.setAttribute('aria-label', `${fullDate.format(date)}, ${state}, add food`);
      } else {
        button.removeAttribute('aria-haspopup');
        button.removeAttribute('aria-controls');
      }
    });
  }

  function renderCalendar(focusDate = pendingDate) {
    document.querySelector('.calendar-today').disabled = key(pendingDate) === key(today)
      && month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();
    const menuCalendar = activeTrigger === menuTrigger;
    if (menuCalendar && focusDate > menuEndDate) focusDate = menuEndDate;
    next.disabled = menuCalendar && month >= menuEndMonth;
    grid.getAnimations().forEach((animation) => animation.cancel());
    monthHeading.textContent = monthName.format(month);
    const first = startOfWeek(month);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12).getDate();
    const leadingDays = (month.getDay() + 6) % 7;
    const weekCount = Math.ceil((leadingDays + daysInMonth) / 7);
    const rows = document.createDocumentFragment();
    let focusKey = key(focusDate);
    if (focusDate.getFullYear() !== month.getFullYear() || focusDate.getMonth() !== month.getMonth()) focusKey = key(month);
    for (let rowIndex = 0; rowIndex < weekCount; rowIndex++) {
      const row = document.createElement('div');
      row.className = 'calendar-row';
      row.setAttribute('role', 'row');
      row.classList.toggle('is-selected-week', !menuCalendar && key(addDays(first, rowIndex * 7)) === key(startOfWeek(today)));
      for (let column = 0; column < 7; column++) {
        const date = addDays(first, rowIndex * 7 + column);
        const cell = document.createElement('div');
        cell.className = 'calendar-cell';
        const hasFood = Boolean(window.nutritionTrack?.hasEntries(key(date)));
        cell.classList.toggle('is-complete', hasFood);
        cell.classList.toggle('is-future', !menuCalendar && date > today);
        const matchesFilter = appliedFilter === 'all' || (appliedFilter === 'logged' ? hasFood : !hasFood);
        cell.classList.toggle('is-filtered', !matchesFilter && key(date) !== key(today) && key(date) !== key(pendingDate));
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-selected', String(key(date) === key(pendingDate)));
        const button = document.createElement('button');
        button.className = 'calendar-date';
        button.type = 'button';
        button.textContent = date.getDate();
        button.dataset.date = key(date);
        button.tabIndex = key(date) === focusKey ? 0 : -1;
        const state = hasFood ? ', food logged' : ', no food logged';
        button.setAttribute('aria-label', `${fullDate.format(date)}${state}`);
        if (key(date) === key(today)) button.setAttribute('aria-current', 'date');
        button.classList.toggle('is-selected', key(date) === key(pendingDate));
        button.classList.toggle('is-future', !menuCalendar && date > today);
        button.disabled = menuCalendar && date > menuEndDate;
        button.classList.toggle('is-outside-menu-week', button.disabled);
        button.classList.toggle('is-outside-month', date.getMonth() !== month.getMonth());
        cell.append(button);
        row.append(cell);
      }
      rows.append(row);
    }
    grid.replaceChildren(rows);
  }

  let calendarDismissAnimation;
  function closeCalendar(restoreFocus = false) {
    calendarDismissAnimation?.cancel();
    calendarDismissAnimation = undefined;
    closeFilter();
    pendingDate = new Date(selected);
    appliedFilter = savedFilter;
    renderFilterTrigger();
    if (dropdown.open) dropdown.close();
    dropdown.hidden = true;
    ['position', 'left', 'top', 'right', 'width'].forEach((property) => dropdown.style.removeProperty(property));
    if (calendarModal.open) calendarModal.close();
    triggers.forEach((button) => button.setAttribute('aria-expanded', 'false'));
    document.querySelector('.today-header').classList.remove('calendar-open');
    if (restoreFocus && activeTrigger !== trayTrigger) activeTrigger.focus({ preventScroll: true });
  }

  function selectDate(date, restoreFocus = true) {
    if (!dropdown.hidden && activeTrigger === menuTrigger && date > menuEndDate) return;
    selected = date;
    month = new Date(date.getFullYear(), date.getMonth(), 1, 12);
    renderWeek();
    closeCalendar(restoreFocus);
    document.dispatchEvent(new CustomEvent('nutrition:datechange', { detail: { date: key(selected) } }));
  }

  document.addEventListener('nutrition:selectdate', (event) => {
    const value = event.detail?.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const [year, month, day] = value.split('-').map(Number);
    selectDate(new Date(year, month - 1, day, 12), false);
  });

  function openCalendar(button) {
    if (!dropdown.hidden && activeTrigger === button) return closeCalendar(true);
    closeCalendar();
    activeTrigger = button;
    dropdown.classList.toggle('is-menu-calendar', button === menuTrigger);
    dropdown.classList.toggle('is-tray-calendar', button === trayTrigger);
    dropdown.setAttribute('role', button === trayTrigger ? 'group' : 'dialog');
    dropdown.setAttribute('aria-label', button === menuTrigger ? 'Choose menu date' : 'Choose date');
    const host = button === trayTrigger ? calendarModal
      : button === menuTrigger ? document.querySelector('.menu-date-picker')
      : button === trackTrigger ? document.querySelector('.track-date-picker') : homeCalendarHost;
    host.append(dropdown);
    const calendarDate = button === menuTrigger && selected > menuEndDate ? menuEndDate : selected;
    pendingDate = new Date(calendarDate);
    month = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1, 12);
    renderCalendar();
    dropdown.hidden = false;
    if (button === trayTrigger) {
      dropdown.show();
      calendarModal.showModal();
    } else {
      // Measure in its existing header host, then lift it above a modal backdrop.
      dropdown.show();
      dropdown.getAnimations().forEach((animation) => animation.finish());
      const bounds = dropdown.getBoundingClientRect();
      const width = Math.min(bounds.width, window.innerWidth - 32);
      const left = Math.max(16, Math.min(bounds.left, window.innerWidth - width - 16));
      dropdown.close();
      Object.assign(dropdown.style, {
        position: 'fixed', left: `${left}px`, top: `${bounds.top}px`,
        right: 'auto', width: `${width}px`,
      });
      dropdown.showModal();
    }
    button.setAttribute('aria-expanded', 'true');
    document.querySelector('.today-header').classList.toggle('calendar-open', button === trigger);
    grid.querySelector('[tabindex="0"]').focus({ preventScroll: true });
  }
  [trigger, menuTrigger, trackTrigger].forEach((button) => button.addEventListener('click', () => openCalendar(button)));
  document.addEventListener('nutrition:periodchange', () => closeCalendar());
  document.addEventListener('nutrition:opencalendar', () => openCalendar(trayTrigger));
  window.addEventListener('hashchange', () => closeCalendar());
  dropdown.addEventListener('cancel', (event) => {
    event.preventDefault();
    event.stopPropagation();
    closeCalendar(true);
  });
  dropdown.addEventListener('click', (event) => {
    if (event.target !== dropdown || calendarModal.open) return;
    const bounds = dropdown.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom) closeCalendar(true);
  });
  let dismissWithoutTray = false;
  calendarModal.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeCalendar();
  });
  calendarModal.addEventListener('close', () => {
    calendarModal.style.removeProperty('transform');
    dropdown.hidden = true;
    trayTrigger.setAttribute('aria-expanded', 'false');
    document.dispatchEvent(new CustomEvent('nutrition:calendarclose', { detail: { reopenTray: !dismissWithoutTray } }));
    dismissWithoutTray = false;
  });
  calendarModal.addEventListener('click', (event) => {
    if (event.target !== calendarModal) return;
    const bounds = calendarModal.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom) {
      dismissWithoutTray = true;
      closeCalendar();
    }
  });
  const pullHandle = calendarModal.querySelector('.calendar-pull-handle');
  let calendarPull = null;
  let suppressPullClick = false;
  pullHandle.addEventListener('click', (event) => {
    if (calendarDismissAnimation) return;
    if (!suppressPullClick || event.detail === 0) {
      dismissWithoutTray = true;
      closeCalendar();
    }
    suppressPullClick = false;
  });
  pullHandle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary || calendarDismissAnimation) return;
    suppressPullClick = false;
    calendarPull = { id: event.pointerId, y: event.clientY };
    calendarModal.getAnimations().forEach((animation) => animation.cancel());
    pullHandle.setPointerCapture(event.pointerId);
  });
  pullHandle.addEventListener('pointermove', (event) => {
    if (calendarPull?.id !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - calendarPull.y);
    if (Math.abs(event.clientY - calendarPull.y) > 6) suppressPullClick = true;
    calendarModal.style.transform = `translateY(${distance}px)`;
  });
  pullHandle.addEventListener('pointerup', (event) => {
    if (calendarPull?.id !== event.pointerId) return;
    const distance = event.clientY - calendarPull.y;
    calendarPull = null;
    if (distance > 48) {
      dismissWithoutTray = true;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) closeCalendar();
      else {
        // Keep the dialog and its content mounted until it slides out from the release position.
        calendarDismissAnimation = calendarModal.animate([
          { transform: `translateY(${distance}px)` },
          { transform: 'translateY(100%)' },
        ], { duration: 160, easing: 'ease-in', fill: 'forwards' });
        calendarDismissAnimation.onfinish = () => closeCalendar();
      }
    } else calendarModal.style.removeProperty('transform');
  });
  pullHandle.addEventListener('pointercancel', () => {
    calendarPull = null;
    calendarModal.style.removeProperty('transform');
  });

  function slideIn(elements, direction) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    elements.forEach((element) => {
      element.getAnimations().forEach((animation) => animation.cancel());
      element.animate(
        [{ transform: `translateX(${direction * 24}px)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }],
        { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' }
      );
    });
  }

  function changeMonth(direction) {
    if (activeTrigger === menuTrigger && direction > 0 && next.disabled) return;
    month = new Date(month.getFullYear(), month.getMonth() + direction, 1, 12);
    renderCalendar();
    slideIn([grid], direction);
  }

  previous.addEventListener('click', () => changeMonth(-1));
  next.addEventListener('click', () => changeMonth(1));
  grid.addEventListener('click', (event) => {
    const button = event.target.closest('.calendar-date');
    if (!button || button.disabled) return;
    pendingDate = fromKey(button.dataset.date);
    month = new Date(pendingDate.getFullYear(), pendingDate.getMonth(), 1, 12);
    renderCalendar();
    grid.querySelector(`[data-date="${key(pendingDate)}"]`).focus({ preventScroll: true });
  });
  document.querySelector('.calendar-confirm').addEventListener('click', () => {
    savedFilter = appliedFilter;
    selectDate(new Date(pendingDate));
  });
  document.querySelector('.calendar-today').addEventListener('click', () => {
    const oldMonth = month.getFullYear() * 12 + month.getMonth();
    pendingDate = new Date(today);
    month = new Date(today.getFullYear(), today.getMonth(), 1, 12);
    renderCalendar(today);
    const direction = Math.sign(month.getFullYear() * 12 + month.getMonth() - oldMonth);
    if (direction) slideIn([grid], direction);
    grid.querySelector('[aria-current="date"]').focus({ preventScroll: true });
  });
  function closeFilter(restoreFocus = false) {
    if (filterPopover.open) filterPopover.close();
    filterTrigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) filterTrigger.focus({ preventScroll: true });
  }

  function renderFilterTrigger() {
    filterTrigger.classList.toggle('is-active', appliedFilter !== 'all');
    const label = filterOptions.find((option) => option.dataset.filter === appliedFilter).textContent;
    filterTrigger.textContent = 'Filter';
    filterTrigger.setAttribute('aria-label', `Filter, ${label.toLowerCase()}`);
  }

  function positionFilter() {
    const anchor = filterTrigger.getBoundingClientRect();
    const width = filterPopover.offsetWidth;
    const height = filterPopover.offsetHeight;
    const left = Math.max(16, Math.min(anchor.left, window.innerWidth - width - 16));
    const top = Math.max(16, Math.min(anchor.top - height - 8, window.innerHeight - height - 16));
    filterPopover.style.left = `${left}px`;
    filterPopover.style.top = `${top}px`;
  }
  window.addEventListener('resize', () => { if (filterPopover.open) positionFilter(); });

  filterTrigger.addEventListener('click', () => {
    if (filterPopover.open) return closeFilter(true);
    filterOptions.forEach((option) => {
      const isSelected = option.dataset.filter === appliedFilter;
      option.setAttribute('aria-selected', String(isSelected));
      option.tabIndex = isSelected ? 0 : -1;
    });
    filterPopover.showModal();
    positionFilter();
    filterTrigger.setAttribute('aria-expanded', 'true');
    filterOptions.find((option) => option.dataset.filter === appliedFilter).focus({ preventScroll: true });
  });
  filterPopover.addEventListener('click', (event) => {
    event.stopPropagation();
    const option = event.target.closest('[data-filter]');
    if (!option) {
      const bounds = filterPopover.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right
        || event.clientY < bounds.top || event.clientY > bounds.bottom) closeFilter(true);
      return;
    }
    appliedFilter = option.dataset.filter;
    renderFilterTrigger();
    renderCalendar();
    closeFilter(true);
  });
  filterPopover.addEventListener('cancel', (event) => {
    event.preventDefault();
    event.stopPropagation();
    closeFilter(true);
  });
  filterPopover.addEventListener('keydown', (event) => {
    const index = filterOptions.indexOf(event.target);
    if (index < 0) return;
    let nextIndex;
    if (event.key === 'ArrowDown') nextIndex = (index + 1) % filterOptions.length;
    else if (event.key === 'ArrowUp') nextIndex = (index + filterOptions.length - 1) % filterOptions.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = filterOptions.length - 1;
    else return;
    event.preventDefault();
    filterOptions[nextIndex].focus({ preventScroll: true });
  });
  document.addEventListener('nutrition:trackentrieschange', () => {
    renderWeek();
    renderStreak();
    if (!dropdown.hidden) renderCalendar();
  });
  weekDays.forEach((button) => button.addEventListener('click', (event) => {
    const addFood = button.getAttribute('aria-controls') === 'add-tray'
      && (Boolean(event.target.closest('.day-circle')) || event.detail === 0);
    selectDate(fromKey(button.dataset.date), !addFood);
    if (addFood) document.dispatchEvent(new CustomEvent('nutrition:openaddtray', { detail: { trigger: button } }));
  }));

  function bindHorizontalSwipe(target, onSwipe, canStart = () => true) {
    let gesture = null;
    let suppressClick = false;
    const scroller = target.closest('.calendar-dropdown') || dashboard;
    target.addEventListener('pointerdown', (event) => {
      suppressClick = false;
      if (event.button !== 0 || !event.isPrimary || !canStart(event)) return;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, scrollTop: scroller.scrollTop, axis: null };
    });
    window.addEventListener('pointermove', (event) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (!gesture.axis) {
        const horizontal = Math.abs(dx);
        const vertical = Math.abs(dy);
        // Ignore an initial wobble; require clearer intent before scrolling vertically.
        if (horizontal >= 12 && horizontal > vertical) gesture.axis = 'horizontal';
        else if (vertical >= 20 && vertical > horizontal * 1.5) gesture.axis = 'vertical';
        else return;
        target.setPointerCapture(event.pointerId);
      }
      if (event.cancelable) event.preventDefault();
      if (gesture.axis === 'vertical') scroller.scrollTop = gesture.scrollTop - dy;
    });
    window.addEventListener('pointerup', (event) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const finished = gesture;
      gesture = null;
      const dx = event.clientX - finished.x;
      const dy = event.clientY - finished.y;
      suppressClick = Boolean(finished.axis) || Math.max(Math.abs(dx), Math.abs(dy)) >= 8;
      if (finished.axis === 'horizontal' && Math.abs(dx) >= 28) onSwipe(dx < 0 ? 1 : -1);
      if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    });
    window.addEventListener('pointercancel', (event) => {
      if (event.pointerId === gesture?.id) gesture = null;
    });
    target.addEventListener('lostpointercapture', (event) => {
      if (event.target === target) gesture = null;
    });
    target.addEventListener('click', (event) => {
      if (!suppressClick || event.detail === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressClick = false;
    }, true);
  }

  bindHorizontalSwipe(weekStrip, (direction) => {
    selectDate(addDays(selected, direction * 7), false);
    slideIn(weekDays, direction);
  }, (event) => !event.target.closest('.streak'));
  bindHorizontalSwipe(grid, changeMonth);
  grid.addEventListener('keydown', (event) => {
    const button = event.target.closest('.calendar-date');
    if (!button) return;
    const date = fromKey(button.dataset.date);
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -((date.getDay() + 6) % 7), End: 6 - ((date.getDay() + 6) % 7) };
    let target;
    if (Object.hasOwn(offsets, event.key)) target = addDays(date, offsets[event.key]);
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const direction = event.key === 'PageUp' ? -1 : 1;
      const lastDay = new Date(date.getFullYear(), date.getMonth() + direction + 1, 0, 12).getDate();
      target = new Date(date.getFullYear(), date.getMonth() + direction, Math.min(date.getDate(), lastDay), 12);
    } else return;
    event.preventDefault();
    if (activeTrigger === menuTrigger && target > menuEndDate) target = menuEndDate;
    const oldMonth = month.getFullYear() * 12 + month.getMonth();
    month = new Date(target.getFullYear(), target.getMonth(), 1, 12);
    renderCalendar(target);
    const newMonth = month.getFullYear() * 12 + month.getMonth();
    if (newMonth !== oldMonth) slideIn([grid], Math.sign(newMonth - oldMonth));
    grid.querySelector(`[data-date="${key(target)}"]`).focus({ preventScroll: true });
  });
  document.addEventListener('click', (event) => {
    if (!dropdown.hidden && !calendarModal.open && !event.composedPath().includes(dropdown) && !triggers.some((button) => button.contains(event.target))) closeCalendar();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && filterPopover.open) {
      event.preventDefault();
      closeFilter(true);
      return;
    }
    if (event.key === 'Escape' && !dropdown.hidden) {
      event.preventDefault();
      closeCalendar(true);
    }
  });
  dropdown.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || calendarModal.open) return;
    setTimeout(() => {
      if (!dropdown.contains(document.activeElement) && !activeTrigger.contains(document.activeElement)) closeCalendar();
    }, 0);
  });

  function syncScrollHeader() {
    const headerHeight = parseFloat(getComputedStyle(app).getPropertyValue('--top-header-height'));
    // A missing startup measurement must not become NaN in the CSS animation:
    // that hides the week and reduces the title's computed font size to zero.
    // Keep the CSS defaults until layout is ready, then retry on load/resize.
    if (!Number.isFinite(headerHeight) || !Number.isFinite(dashboard.scrollTop)) return;
    const distance = Math.max(1, headerHeight - 60);
    const offset = Math.max(0, Math.min(dashboard.scrollTop, distance));
    app.style.setProperty('--header-offset', `${offset}px`);
    app.style.setProperty('--header-progress', String(offset / distance));
    const scrolled = offset > 0;
    if (scrolled !== headerScrolled) {
      headerScrolled = scrolled;
      app.classList.toggle('header-scrolled', scrolled);
    }
    const hidden = offset >= distance;
    if (hidden && weekStrip.contains(document.activeElement)) trigger.focus({ preventScroll: true });
    weekStrip.inert = hidden;
    weekStrip.setAttribute('aria-hidden', String(hidden));
  }
  dashboard.addEventListener('scroll', syncScrollHeader, { passive: true });
  const weekLabelResize = new ResizeObserver(() => {
    const titleWidth = weekTitle.getBoundingClientRect().width;
    const rangeWidth = weekRange.getBoundingClientRect().width;
    trigger.style.setProperty('--week-label-expanded-width', `${titleWidth}px`);
    trigger.style.setProperty('--week-label-range-width', `${rangeWidth}px`);
  });
  weekLabelResize.observe(weekTitle);
  weekLabelResize.observe(weekRange);
  window.addEventListener('load', syncScrollHeader);
  window.addEventListener('pageshow', syncScrollHeader);
  window.addEventListener('resize', syncScrollHeader);
  renderWeek();
  refreshStreakAtMidnight();
  syncScrollHeader();
})();
