(() => {
  const app = document.querySelector('.app');
  const trigger = document.querySelector('.add-button');
  let returnFocusTarget = trigger;
  const tray = document.querySelector('#add-tray');
  const title = document.querySelector('#add-tray-title');
  const titleLabel = tray.querySelector('#add-tray-title-label');
  const types = tray.querySelector('#add-tray-types');
  const meals = tray.querySelector('#add-tray-meals');
  const mealTrigger = types.querySelector('[data-add-type="meal"]');
  const addedTrigger = types.querySelector('[data-add-type="log"]');
  const added = tray.querySelector('#add-tray-added');
  const addedTypes = added.querySelector('.add-tray-options');
  const addedItems = added.querySelector('#add-tray-added-items');
  const addedFilter = tray.querySelector('.add-tray-added-filter');
  const addedChevron = tray.querySelector('.add-tray-title-chevron');
  const addedMenu = tray.querySelector('#add-tray-added-menu');
  const addedOptions = [...addedMenu.querySelectorAll('[data-added-meal]')];
  let addedMeal = 'All';
  let addedKind;
  let selectingAdded = false;
  const selectedAdded = new Set();
  let addedHold;
  let heldAddedButton;
  let addedModeAnimations = [];
  const emptyFeedback = new Map();
  const addedAction = added.querySelector('.add-tray-added-cancel');
  const addedConfirm = tray.querySelector('.add-tray-confirm');
  const back = tray.querySelector('.add-tray-back');
  const dateTrigger = tray.querySelector('.add-tray-date');
  const closeButton = tray.querySelector('.add-tray-close');
  const saveButton = tray.querySelector('.add-tray-save');
  const review = tray.querySelector('#add-tray-review');
  const reviewContent = review.querySelector('.add-tray-review-content');
  const items = review.querySelector('.add-tray-items');
  const other = review.querySelector('.add-tray-other');
  const otherItems = other.querySelector('.add-tray-other-items');
  const moreButton = review.querySelector('.add-tray-more');
  const actions = review.querySelector('.add-tray-actions');
  let selectingReview = false;
  let reviewAnchorTop;
  let reviewAnchorMinHeight = 0;
  const selectedReview = new Set();
  const reviewRows = new Map();
  let reviewHold;
  let heldReviewButton;
  const savedNotice = document.querySelector('.add-save-notice');
  const savedView = savedNotice.querySelector('.add-save-view');
  let savedDestination;
  const exitDialog = document.querySelector('#add-tray-exit-dialog');
  const exitDescription = exitDialog.querySelector('#add-tray-exit-description');
  let exitDecision;
  let resolveExitDecision;
  const draft = [];
  window.nutritionDraft = {
    getQuantity: (date, key) => draft.filter((entry) => entry.date === date && entry.key === key)
      .reduce((sum, entry) => sum + entry.quantity, 0),
    remove: removeDraft,
  };
  let noticeTimeout;
  function scheduleNoticeDismissal() {
    clearTimeout(noticeTimeout);
    noticeTimeout = setTimeout(() => {
      if (savedNotice.matches(':hover, :focus-within')) return;
      savedNotice.classList.remove('is-visible');
    }, 5000);
  }
  savedNotice.addEventListener('pointerenter', () => clearTimeout(noticeTimeout));
  savedNotice.addEventListener('focusin', () => clearTimeout(noticeTimeout));
  savedNotice.addEventListener('pointerleave', scheduleNoticeDismissal);
  savedNotice.addEventListener('focusout', scheduleNoticeDismissal);
  savedView.addEventListener('click', (event) => {
    event.preventDefault();
    if (!savedDestination) return;
    document.dispatchEvent(new CustomEvent('nutrition:viewtracked', { detail: savedDestination }));
    savedNotice.classList.remove('is-visible');
    clearTimeout(noticeTimeout);
  });
  let saving = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let closing = false;
  let choosingDate = false;
  let quickAdd = false;
  let reviewContext;
  let emptyPickerReturn;
  let pickerReturnPrepared = false;
  let wheelPause;
  let resizingWheel = false;
  let touchStartY;
  let resizingTouch = false;
  let touchTime = 0;
  let touchVelocity = 0;
  let scrollMomentum;
  let mouseDrag;
  let trayPullOffset = 0;
  let quickAddContentHeight = Infinity;
  let reviewCollapsedHeight = 0;
  let openingFrame;
  let openingAnimation;
  let heightAnimation;
  let heightChangeTop = 0;
  let heightChangeTargetHeight = 0;
  let headingFadeAnimations = [];
  let viewFadeAnimations = [];
  let outgoingView = [];
  let reviewMinHeight = 0;
  const trayTransitionTiming = { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' };

  function visibleTrayContent() {
    if (!added.hidden) return addedItems.hidden ? addedTypes : addedItems;
    return [types, meals].find((element) => !element.hidden);
  }

  function fadeTrayHeading() {
    headingFadeAnimations.forEach((animation) => animation.cancel());
    headingFadeAnimations = [];
    if (!tray.open || reducedMotion.matches) return;
    [...tray.querySelector('.add-tray-heading').children].forEach((element) => {
      if (element === closeButton || element.hidden
        || (!review.hidden && (element === addedConfirm || element === saveButton))) return;
      headingFadeAnimations.push(element.animate([
        { opacity: 0 }, { opacity: 1 },
      ], trayTransitionTiming));
    });
  }

  function captureOutgoingView() {
    const trayBounds = tray.getBoundingClientRect();
    const content = visibleTrayContent();
    return [content].filter(Boolean).map((element) => {
      const bounds = element.getBoundingClientRect();
      const snapshot = element.cloneNode(true);
      const originals = [element, ...element.querySelectorAll('*')];
      const copies = [snapshot, ...snapshot.querySelectorAll('*')];
      const scrollPositions = [];
      originals.forEach((original, index) => {
        const copy = copies[index];
        const style = getComputedStyle(original);
        // Freeze the old view before its IDs and layout context change.
        copy.style.cssText = [...style].map((property) => `${property}:${style.getPropertyValue(property)};`).join('');
        copy.style.animation = 'none';
        copy.style.transition = 'none';
        copy.removeAttribute('id');
        if (original.scrollTop || original.scrollLeft) {
          scrollPositions.push({ copy, top: original.scrollTop, left: original.scrollLeft });
        }
      });
      snapshot.inert = true;
      snapshot.setAttribute('aria-hidden', 'true');
      snapshot.dataset.traySnapshot = '';
      Object.assign(snapshot.style, {
        position: 'absolute', inset: 'auto', margin: '0',
        top: `${bounds.top - trayBounds.top}px`, left: `${bounds.left - trayBounds.left}px`,
        width: `${bounds.width}px`, height: `${bounds.height}px`, boxSizing: 'border-box',
        pointerEvents: 'none', zIndex: '2', overflow: 'hidden',
      });
      return { snapshot, scrollPositions };
    });
  }

  function cancelHeightChange() {
    heightAnimation?.cancel();
    heightAnimation = undefined;
    viewFadeAnimations.forEach((animation) => animation.cancel());
    viewFadeAnimations = [];
    outgoingView.forEach(({ snapshot, layer }) => { snapshot.remove(); layer?.remove(); });
    outgoingView = [];
  }

  function interruptHeightChange() {
    if (!heightAnimation && !viewFadeAnimations.length) return;
    const height = tray.getBoundingClientRect().height;
    cancelHeightChange();
    tray.style.setProperty('--quick-add-height', `${height}px`);
  }

  function beginHeightChange() {
    const bounds = tray.open ? tray.getBoundingClientRect() : null;
    const height = bounds?.height || 0;
    heightChangeTop = bounds?.top || 0;
    const view = height && !reducedMotion.matches ? captureOutgoingView() : [];
    cancelHeightChange();
    outgoingView = view;
    return height;
  }

  function heightChangeFrames(bottom) {
    const frame = (top) => ({ top: `${top}px`, height: 'auto', minHeight: '0px', maxHeight: 'none' });
    return [frame(heightChangeTop), frame(bottom - heightChangeTargetHeight)];
  }

  function animateHeightChange(previousHeight) {
    if (!previousHeight || !tray.open || reducedMotion.matches) return;
    fadeTrayHeading();
    const timing = trayTransitionTiming;
    outgoingView.forEach((view) => {
      const { snapshot, scrollPositions } = view;
      const target = visibleTrayContent();
      if (!target) return;
      const targetBounds = target.getBoundingClientRect();
      const trayBounds = tray.getBoundingClientRect();
      const layer = document.createElement('div');
      layer.inert = true;
      layer.setAttribute('aria-hidden', 'true');
      Object.assign(layer.style, {
        position: 'absolute', overflow: 'hidden',
        top: `${targetBounds.top - trayBounds.top}px`,
        left: `${targetBounds.left - trayBounds.left}px`,
        width: `${targetBounds.width}px`,
        bottom: `${trayBounds.bottom - targetBounds.bottom}px`,
        pointerEvents: 'none', zIndex: '2', background: 'var(--header)',
      });
      snapshot.style.top = '0';
      snapshot.style.left = '0';
      view.layer = layer;
      layer.append(snapshot);
      tray.append(layer);
      scrollPositions.forEach(({ copy, top, left }) => {
        copy.scrollTop = top;
        copy.scrollLeft = left;
      });
      // Keep the incoming content opaque. Fading an opaque outgoing layer
      // over it blends the two views without dimming their shared icons.
      const animation = layer.animate([{ opacity: 1 }, { opacity: 0 }], timing);
      animation.onfinish = () => layer.remove();
      viewFadeAnimations.push(animation);
    });
    const height = tray.getBoundingClientRect().height;
    if (Math.abs(height - previousHeight) < 1) return;
    // Keep the bottom anchored and animate the top. A fixed starting top stays
    // stable even if the preview restores its home-indicator space mid-animation.
    heightChangeTargetHeight = height;
    heightAnimation = tray.animate(heightChangeFrames(tray.getBoundingClientRect().bottom), trayTransitionTiming);
    heightAnimation.onfinish = () => {
      heightAnimation = undefined;
      syncQuickAddHeight();
    };
  }

  function retainReviewHeight() {
    if (!tray.open || quickAdd || reviewMinHeight > 0) return;
    reviewMinHeight = tray.getBoundingClientRect().height;
    tray.style.setProperty('--review-min-height', `${reviewMinHeight}px`);
  }

  function notifyDraft(entries) {
    entries.forEach(({ date, key }) => {
      document.dispatchEvent(new CustomEvent('nutrition:draftchange', {
        detail: { date, key, quantity: window.nutritionDraft.getQuantity(date, key) },
      }));
    });
  }

  function clearDraft() {
    const removed = draft.splice(0);
    notifyDraft(removed);
  }

  function removeDraft(date, key) {
    if (saving || closing) return;
    const removed = draft.filter((entry) => entry.date === date && entry.key === key);
    removed.forEach((entry) => draft.splice(draft.indexOf(entry), 1));
    notifyDraft(removed);
    if (!removed.length || !tray.open) return;
    if (draft.length) showReview(false);
    else if (quickAdd) closeTray();
    else showMeals(reviewContext?.kind !== 'snack', false);
  }

  function resetExpansion() {
    clearReviewAnchor();
    clearTimeout(wheelPause);
    resizingWheel = false;
    resizingTouch = false;
    cancelAnimationFrame(scrollMomentum);
    touchVelocity = 0;
    touchStartY = undefined;
    tray.classList.remove('is-expanded');
    tray.style.removeProperty('--quick-add-height');
    otherItems.scrollTop = 0;
    reviewContent.scrollTop = 0;
    reviewCollapsedHeight = 0;
  }

  function trayHeights() {
    const viewport = window.visualViewport?.height || window.innerHeight;
    // The original Add options opening height is the floor for every tray view.
    // Add Meal and See Added must not shrink below it for short/empty lists.
    // Content previews and viewport percentages control expansion above that
    // floor; only a viewport too short to fit the baseline may lower it.
    const floor = Math.max(parseFloat(getComputedStyle(tray).minHeight) || 0, reviewAnchorMinHeight);
    const min = Math.min(Math.max(floor, Math.min(quickAddContentHeight, reviewCollapsedHeight)), viewport - 24);
    return { min, max: Math.max(min, Math.min(quickAddContentHeight, viewport * .86, 800)) };
  }

  function syncQuickAddHeight() {
    // The animation temporarily owns min/max-height. Measuring those as the
    // layout floor on an iframe resize would save an intermediate height.
    if (heightAnimation?.playState === 'running') {
      // WebKit caches viewport units in animation keyframes. Retarget using the
      // measured bottom instead of leaving an endpoint in the previous viewport.
      heightAnimation.effect.setKeyframes(heightChangeFrames(tray.getBoundingClientRect().bottom));
      return;
    }
    if (tray.open && !added.hidden && addedKind) {
      syncAddedHeight();
      return;
    }
    if (!tray.open || review.hidden) return;
    if (reviewAnchorTop !== undefined) {
      const viewport = window.visualViewport?.height || window.innerHeight;
      tray.style.setProperty('--quick-add-height', `${Math.max(0, viewport - reviewAnchorTop)}px`);
      return;
    }
    const previousHeight = tray.getBoundingClientRect().height;
    const expanded = tray.classList.contains('is-expanded');
    tray.classList.remove('is-expanded');
    const outerHeight = (element) => {
      const style = getComputedStyle(element);
      return element.offsetHeight + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
    };
    const rowsHeight = (element) => {
      const style = getComputedStyle(element);
      return [...element.children].reduce((sum, row) => sum + row.offsetHeight, 0)
        + Math.max(0, element.childElementCount - 1) * (parseFloat(style.rowGap) || 0)
        + (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    };
    const style = getComputedStyle(tray);
    const viewport = window.visualViewport?.height || window.innerHeight;
    const chromeHeight = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
      + outerHeight(tray.querySelector('.add-tray-heading'))
      + actions.offsetHeight;
    const pendingHeight = rowsHeight(items) + (parseFloat(getComputedStyle(items).marginBottom) || 0);
    const savedHeadingHeight = other.hidden ? 0 : outerHeight(other.querySelector('h3'))
      + (parseFloat(getComputedStyle(other).marginTop) || 0);
    const savedRows = [...otherItems.querySelectorAll('.add-tray-item')];
    const savedHeight = other.hidden ? 0 : rowsHeight(otherItems);
    const firstSaved = savedRows[0]?.getBoundingClientRect();
    const savedPreview = firstSaved
      ? firstSaved.top - otherItems.getBoundingClientRect().top + firstSaved.height / 2
      : savedHeight;
    const minimum = quickAdd ? 0 : reviewMinHeight;
    quickAddContentHeight = Math.max(minimum, chromeHeight + pendingHeight + savedHeadingHeight + savedHeight);
    const previewHeight = Math.max(minimum, chromeHeight + pendingHeight + savedHeadingHeight + savedPreview);
    const fewPendingItems = items.querySelectorAll('.add-tray-item').length <= 2 || Boolean(items.querySelector('.add-tray-ingredient-group'));
    reviewCollapsedHeight = Math.min(previewHeight, viewport * (fewPendingItems ? .86 : .56), fewPendingItems ? 800 : 520);
    const { min, max } = trayHeights();
    const height = expanded ? Math.min(max, previousHeight) : min;
    tray.style.setProperty('--quick-add-height', `${Math.max(min, height)}px`);
    tray.classList.toggle('is-expanded', height > min + 1);
  }

  window.addEventListener('resize', syncQuickAddHeight);

  function trayScrollContent() {
    if (!added.hidden && addedKind) return addedItems;
    return review.hidden ? null : reviewContent;
  }

  function syncAddedHeight() {
    if (reviewAnchorTop !== undefined) {
      tray.style.setProperty('--quick-add-height', `${tray.getBoundingClientRect().height}px`);
      return;
    }
    const previousHeight = tray.getBoundingClientRect().height;
    const expanded = tray.classList.contains('is-expanded');
    const rows = [...addedItems.querySelectorAll('.add-tray-item')];
    const lastPreviewRow = rows[Math.min(3, rows.length - 1)];
    // Show three full items and half of the fourth as a cue to scroll.
    const preview = lastPreviewRow
      ? lastPreviewRow.getBoundingClientRect().bottom - addedItems.getBoundingClientRect().top + addedItems.scrollTop
        - (rows.length > 3 ? lastPreviewRow.getBoundingClientRect().height / 2 : 0)
      : addedItems.scrollHeight;
    const chromeHeight = previousHeight - addedItems.clientHeight;
    const viewport = window.visualViewport?.height || window.innerHeight;
    const contentHeight = rows.length
      ? rows.at(-1).getBoundingClientRect().bottom - addedItems.getBoundingClientRect().top
        + addedItems.scrollTop + (parseFloat(getComputedStyle(addedItems).paddingBottom) || 0)
      : 0;
    quickAddContentHeight = chromeHeight + contentHeight;
    reviewCollapsedHeight = Math.min(chromeHeight + preview, viewport * .86, 800);
    const { min, max } = trayHeights();
    const height = expanded ? Math.max(min, Math.min(max, previousHeight)) : min;
    tray.style.setProperty('--quick-add-height', `${height}px`);
    tray.classList.toggle('is-expanded', height > min + 1);
  }

  function resizeTray(distance) {
    interruptHeightChange();
    const { min, max } = trayHeights();
    const bounds = tray.getBoundingClientRect();
    const height = bounds.height;
    const next = Math.max(min, Math.min(max, height + distance));
    if (reviewAnchorTop !== undefined) {
      // The fixed tray's anchor and bounds share layout coordinates. Safari's
      // visual viewport can be shorter while browser bars or the keyboard show.
      reviewAnchorTop = bounds.bottom - next;
      tray.style.setProperty('--review-anchor-top', `${reviewAnchorTop}px`);
    }
    tray.style.setProperty('--quick-add-height', `${next}px`);
    tray.classList.toggle('is-expanded', next > min + 1);
    return Math.abs(next - height) > .5;
  }

  function resizeForScroll(distance, resizing) {
    const scrollContent = trayScrollContent();
    // Finish scrolling back to the first item before collapsing the sheet.
    if (distance < 0 && scrollContent.scrollTop > 0) return false;
    const { min, max } = trayHeights();
    const height = tray.getBoundingClientRect().height;
    if (resizing || (distance > 0 && height < max - .5)) {
      resizeTray(distance);
      return true;
    }
    if (distance < 0 && height > min + .5 && scrollContent.scrollTop <= -distance) {
      const remaining = distance + scrollContent.scrollTop;
      scrollContent.scrollTop = 0;
      resizeTray(remaining);
      return true;
    }
    return false;
  }

  tray.addEventListener('wheel', (event) => {
    const scrollContent = trayScrollContent();
    if (!tray.open || !scrollContent) return;
    const distance = event.deltaY * (event.deltaMode === 1 ? 20 : event.deltaMode === 2 ? scrollContent.clientHeight : 1);
    event.preventDefault();
    interruptHeightChange();
    cancelAnimationFrame(scrollMomentum);
    resizingWheel = resizeForScroll(distance, resizingWheel);
    if (!resizingWheel) {
      scrollContent.scrollTop += distance;
      return;
    }
    clearTimeout(wheelPause);
    wheelPause = setTimeout(() => { resizingWheel = false; }, 200);
  }, { passive: false });

  tray.addEventListener('pointerdown', (event) => {
    const scrollContent = trayScrollContent();
    if (!tray.open || !scrollContent || event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('button')) return;
    // Keep the scrollbar thumb available for normal dragging.
    if (scrollContent.contains(event.target) && event.clientX >= scrollContent.getBoundingClientRect().left + scrollContent.clientWidth) return;
    interruptHeightChange();
    cancelAnimationFrame(scrollMomentum);
    mouseDrag = { id: event.pointerId, startY: event.clientY, lastY: event.clientY, target: event.target, dragging: false, resizing: false };
  });
  tray.addEventListener('pointermove', (event) => {
    if (!mouseDrag || mouseDrag.id !== event.pointerId) return;
    const scrollContent = trayScrollContent();
    if (!scrollContent) return;
    if (!mouseDrag.dragging && Math.abs(event.clientY - mouseDrag.startY) < 6) return;
    if (!mouseDrag.dragging) {
      mouseDrag.dragging = true;
      tray.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    const distance = mouseDrag.lastY - event.clientY;
    mouseDrag.lastY = event.clientY;
    mouseDrag.resizing = resizeForScroll(distance, mouseDrag.resizing);
    if (!mouseDrag.resizing) scrollContent.scrollTop += distance;
  });
  function endMouseDrag(event) {
    if (!mouseDrag || mouseDrag.id !== event.pointerId) return;
    mouseDrag = undefined;
    if (tray.hasPointerCapture(event.pointerId)) tray.releasePointerCapture(event.pointerId);
  }
  tray.addEventListener('pointerup', endMouseDrag);
  tray.addEventListener('pointercancel', endMouseDrag);
  tray.addEventListener('lostpointercapture', endMouseDrag);

  tray.addEventListener('touchstart', (event) => {
    interruptHeightChange();
    cancelAnimationFrame(scrollMomentum);
    touchStartY = event.touches[0]?.clientY;
    touchTime = event.timeStamp;
    touchVelocity = 0;
    resizingTouch = false;
  }, { passive: true });
  tray.addEventListener('touchmove', (event) => {
    const scrollContent = trayScrollContent();
    if (!tray.open || !scrollContent || touchStartY === undefined || event.touches.length !== 1) return;
    const distance = touchStartY - event.touches[0].clientY;
    touchStartY = event.touches[0].clientY;
    const elapsed = Math.max(1, event.timeStamp - touchTime);
    touchTime = event.timeStamp;
    resizingTouch = resizeForScroll(distance, resizingTouch);
    event.preventDefault();
    if (!resizingTouch) {
      scrollContent.scrollTop += distance;
      touchVelocity = distance / elapsed;
    } else touchVelocity = 0;
  }, { passive: false });
  function endTouch() {
    touchStartY = undefined;
    resizingTouch = false;
  }
  tray.addEventListener('touchend', (event) => {
    const scrollContent = trayScrollContent();
    const velocity = event.timeStamp - touchTime < 100 ? touchVelocity : 0;
    endTouch();
    if (!tray.open || !scrollContent || Math.abs(velocity) < .05 || reducedMotion.matches) return;
    let speed = velocity;
    let previous = performance.now();
    function coast(now) {
      if (!tray.open || trayScrollContent() !== scrollContent) return;
      const elapsed = Math.min(32, now - previous);
      previous = now;
      const top = scrollContent.scrollTop;
      scrollContent.scrollTop += speed * elapsed;
      speed *= Math.exp(-elapsed / 180);
      if (Math.abs(speed) > .05 && Math.abs(scrollContent.scrollTop - top) > .5) scrollMomentum = requestAnimationFrame(coast);
    }
    scrollMomentum = requestAnimationFrame(coast);
  });
  tray.addEventListener('touchcancel', () => { endTouch(); touchVelocity = 0; });
  function handleScrollKey(event) {
    const scrollContent = trayScrollContent();
    if (!tray.open || !scrollContent || event.target.closest('button, input, textarea, select')) return;
    const { min, max } = trayHeights();
    if (['ArrowDown', 'PageDown', 'End', ' '].includes(event.key) && !event.shiftKey && resizeForScroll(max, false)) {
      event.preventDefault();
    }
    if ((['ArrowUp', 'PageUp', 'Home'].includes(event.key) || (event.key === ' ' && event.shiftKey)) && scrollContent.scrollTop <= 1 && resizeTray(-max + min)) {
      event.preventDefault();
    }
  }
  reviewContent.addEventListener('keydown', handleScrollKey);
  addedItems.addEventListener('keydown', handleScrollKey);

  function reviewEntries() {
    const context = reviewContext;
    return draft.filter((entry) => !context || (entry.date === context.date
      && (context.meal === 'All' || entry.food.meal === context.meal)
      && (!context.kind || entry.kind === context.kind)));
  }

  function updateTitle() {
    if (selectingReview) {
      titleLabel.textContent = `${selectedReview.size} Selected`;
      return;
    }
    if (!added.hidden) {
      if (selectingAdded) {
        titleLabel.textContent = `${selectedAdded.size} Selected`;
        return;
      }
      const date = app.dataset.selectedDate || app.dataset.today;
      const day = date === app.dataset.today ? 'Today' : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00`));
      const label = addedKind === 'meal' && addedMeal !== 'All' ? addedMeal : { meal: 'Meals', snack: 'Snacks', drink: 'Drinks' }[addedKind];
      titleLabel.textContent = addedKind === 'meal' ? `Added ${label}` : addedKind ? `${day}\u2019s Added ${label}` : 'See Added';
      return;
    }
    if (!review.hidden) {
      const pending = reviewEntries();
      const mealNames = [...new Set(pending.map((entry) => entry.food.meal))];
      const meal = reviewContext?.meal || (mealNames.length === 1 ? mealNames[0] : 'Meals');
      const label = reviewContext?.kind === 'snack' ? 'Snacks' : reviewContext?.kind === 'drink' ? 'Drinks' : meal === 'All' ? 'Meals' : meal;
      if (quickAdd) {
        const dates = [...new Set(pending.map((entry) => entry.date))];
        if (dates.length === 1) {
          const date = dates[0];
          const [year, month, day] = date.split('-').map(Number);
          const dayLabel = date === app.dataset.today ? 'Today'
            : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
              .format(new Date(year, month - 1, day, 12));
          titleLabel.textContent = `Add to ${dayLabel}’s ${label}`;
        } else titleLabel.textContent = `Add to ${label}`;
      } else titleLabel.textContent = `Add to ${label}`;
      return;
    }
    if (!meals.hidden) {
      titleLabel.textContent = 'Add Meal';
      return;
    }
    const date = app.dataset.selectedDate;
    if (!date || date === app.dataset.today) {
      titleLabel.textContent = 'Add to Today';
      return;
    }
    const [year, month, day] = date.split('-').map(Number);
    const label = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
      .format(new Date(year, month - 1, day, 12));
    titleLabel.textContent = `Add to ${label}`;
  }

  function showMeals(show, moveFocus = true, animateHeight = true) {
    const previousHeight = animateHeight ? beginHeightChange() : 0;
    hideAdded();
    syncAddedCategories();
    quickAdd = false;
    resetExpansion();
    tray.classList.remove('is-review', 'is-quick-add');
    tray.classList.toggle('is-choosing-meal', show);
    saveButton.before(closeButton);
    review.hidden = true;
    saveButton.hidden = true;
    closeButton.hidden = false;
    meals.style.removeProperty('min-height');
    types.hidden = show;
    meals.hidden = !show;
    back.hidden = !show;
    back.setAttribute('aria-label', 'Back to add options');
    dateTrigger.hidden = show;
    mealTrigger.setAttribute('aria-expanded', String(show));
    updateTitle();
    if (moveFocus) (show ? title : mealTrigger).focus({ preventScroll: true });
    if (animateHeight) animateHeightChange(previousHeight);
  }

  function createReviewRow(food, quantity, multipleMeals, onRemove, onQuantityChange) {
    const row = document.createElement('div');
    row.className = 'add-tray-item';
    if (food.image) {
      const photo = document.createElement('img');
      photo.src = `assets/foods/${food.image}`;
      photo.alt = '';
      row.append(photo);
    }
    const info = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = food.name;
    const sizeSuffix = ` · ${food.serving.split(',')[0].trim()}`;
    if ((food.nutrition?.starbucks || food.ingredientGroup?.location === 'Starbucks' || food.key?.includes(':starbucks-'))
      && food.serving.includes(',') && food.name.endsWith(sizeSuffix)) {
      name.textContent = food.name.slice(0, -sizeSuffix.length);
    }
    const detail = document.createElement('p');
    detail.textContent = `${multipleMeals ? `${food.meal} · ` : ''}${food.serving}`;
    info.append(name, detail);
    const edit = document.createElement('button');
    edit.className = 'food-quantity add-tray-quantity';
    edit.type = 'button';
    edit.setAttribute('aria-haspopup', 'dialog');
    edit.setAttribute('aria-controls', 'portion-dialog');
    const amount = document.createElement('span');
    amount.className = 'food-quantity-value';
    function updateQuantity() {
      amount.textContent = String(quantity);
      amount.classList.toggle('food-quantity-value--compact', amount.textContent.length > 1);
      edit.setAttribute('aria-label', `Edit ${food.name} quantity, ${quantity} servings`);
    }
    updateQuantity();
    edit.append(amount);
    edit.addEventListener('click', () => {
      if (saving || closing || selectingAdded || selectingReview) return;
      window.openNutritionQuantityEditor({
        name: food.name, quantity, trigger: edit, fixedServing: food.serving,
        min: 0.25, step: 0.25, allowAnyStep: true,
        onSave: (value) => {
          onQuantityChange(value);
          quantity = value;
          updateQuantity();
        },
      });
    });
    row.append(info, edit);
    if (onRemove) {
      const remove = document.createElement('button');
      remove.className = 'add-tray-remove';
      remove.type = 'button';
      remove.setAttribute('aria-label', `Remove ${food.name}`);
      remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>';
      remove.addEventListener('click', onRemove);
      row.append(remove);
    }
    return row;
  }

  function updateSavedQuantity(date, key, quantity) {
    document.dispatchEvent(new CustomEvent('nutrition:logchange', { detail: { date, key, quantity } }));
  }

  function hideAdded() {
    cancelAddedHold();
    heldAddedButton = undefined;
    cancelReviewHold();
    selectingReview = false;
    selectedReview.clear();
    reviewRows.clear();
    tray.classList.remove('is-selecting-review');
    review.querySelectorAll('.add-tray-actions, .add-tray-add-ingredient').forEach((element) => { element.inert = false; });
    addedModeAnimations.forEach((animation) => animation.cancel());
    addedModeAnimations = [];
    selectingAdded = false;
    selectedAdded.clear();
    addedConfirm.hidden = true;
    addedConfirm.disabled = true;
    closeButton.setAttribute('aria-label', 'Close add tray');
    titleLabel.removeAttribute('role');
    titleLabel.removeAttribute('aria-live');
    tray.classList.remove('is-selecting');
    added.hidden = true;
    addedItems.replaceChildren();
    addedKind = undefined;
    title.prepend(titleLabel);
    addedFilter.hidden = true;
    closeAddedMenu();
    addedChevron.setAttribute('hidden', '');
    tray.classList.remove('is-added', 'is-added-meals', 'is-added-items');
    tray.style.removeProperty('min-height');
    addedTrigger.setAttribute('aria-expanded', 'false');
  }

  function resetEmptyFeedback(button) {
    const feedback = emptyFeedback.get(button);
    if (feedback) {
      clearTimeout(feedback.timer);
      feedback.animation?.cancel();
      emptyFeedback.delete(button);
    }
    button.classList.remove('is-empty-feedback');
    button.removeAttribute('aria-label');
    button.querySelector('span').textContent = button === addedTrigger ? 'See Added'
      : { meal: 'Meal', snack: 'Snack', drink: 'Drink' }[button.dataset.addedKind];
  }

  function showEmptyFeedback(button) {
    resetEmptyFeedback(button);
    const label = button.querySelector('span');
    const original = label.textContent;
    const animate = (returning = false) => reducedMotion.matches ? undefined : label.animate([
      { opacity: .3, ...(returning ? {} : { transform: 'translateY(3px)' }) },
      { opacity: 1, ...(returning ? {} : { transform: 'translateY(0)' }) },
    ], { duration: 180, easing: 'ease-out' });
    button.classList.add('is-empty-feedback');
    label.textContent = 'None Added!';
    button.setAttribute('aria-label', `${original}: None Added!`);
    const feedback = { animation: animate() };
    feedback.timer = setTimeout(() => {
      resetEmptyFeedback(button);
      const animation = animate(true);
      if (animation) emptyFeedback.set(button, { animation });
    }, 2000);
    emptyFeedback.set(button, feedback);
  }

  function syncAddedCategories(resetFeedback = true) {
    const date = app.dataset.selectedDate || app.dataset.today;
    const entries = window.nutritionTrack?.getEntries(date) || [];
    addedTrigger.classList.toggle('is-empty', !entries.some((entry) => entry.quantity > 0));
    if (resetFeedback || !addedTrigger.classList.contains('is-empty')) resetEmptyFeedback(addedTrigger);
    addedTypes.querySelectorAll('[data-added-kind]').forEach((button) => {
      const kind = button.dataset.addedKind;
      const hasItems = entries.some((entry) => entry.quantity > 0
        && (entry.kind || (entry.meal === 'Snack' ? 'snack' : entry.meal === 'Drink' ? 'drink' : 'meal')) === kind);
      button.classList.toggle('is-empty', !hasItems);
      if (resetFeedback || hasItems) resetEmptyFeedback(button);
    });
  }

  function showAdded(kind = null, meal = 'All', moveFocus = true, preserveEmptyHeight = true,
    { preserveView = false, keepAnchor = false } = {}) {
    const anchor = keepAnchor && reviewAnchorTop !== undefined
      ? { top: reviewAnchorTop, minHeight: reviewAnchorMinHeight } : null;
    const expanded = preserveView && tray.classList.contains('is-expanded');
    const scrollTop = preserveView ? addedItems.scrollTop : 0;
    const previousHeight = beginHeightChange();
    showMeals(false, false, false);
    added.style.minHeight = `${types.getBoundingClientRect().height}px`;
    addedKind = kind;
    added.hidden = false;
    types.hidden = true;
    dateTrigger.hidden = true;
    closeButton.hidden = false;
    addedFilter.hidden = kind !== 'meal';
    if (kind === 'meal') addedFilter.prepend(titleLabel);
    addedChevron.toggleAttribute('hidden', kind !== 'meal');
    addedMeal = meal;
    addedOptions.forEach((option) => option.setAttribute('aria-checked', String(option.dataset.addedMeal === meal)));
    back.hidden = false;
    back.setAttribute('aria-label', kind ? 'Back to added categories' : 'Back to add options');
    tray.classList.add('is-added');
    tray.classList.toggle('is-added-meals', kind === 'meal');
    tray.classList.toggle('is-added-items', Boolean(kind));
    addedTrigger.setAttribute('aria-expanded', 'true');
    addedTypes.hidden = Boolean(kind);
    addedItems.hidden = !kind;
    addedAction.hidden = false;
    addedAction.querySelector('span').textContent = kind ? 'Select' : 'Cancel';
    addedAction.querySelector('svg').toggleAttribute('hidden', !kind);
    addedTypes.querySelectorAll('[data-added-kind]').forEach((button) => {
      button.setAttribute('aria-expanded', String(button.dataset.addedKind === kind));
    });
    syncAddedCategories();
    addedItems.replaceChildren();
    if (kind) {
      const date = app.dataset.selectedDate || app.dataset.today;
      const entries = window.nutritionTrack?.getEntries(date) || [];
      entries.filter((entry) => (entry.kind || (entry.meal === 'Snack' ? 'snack' : entry.meal === 'Drink' ? 'drink' : 'meal')) === kind)
        .filter((entry) => kind !== 'meal' || meal === 'All' || entry.meal === meal)
        .forEach((entry) => {
          const row = createReviewRow(entry, entry.quantity, kind === 'meal' && meal === 'All', () => {
            if (saving || closing) return;
            if (selectingAdded) {
              if (selectedAdded.has(entry.key)) selectedAdded.delete(entry.key);
              else selectedAdded.add(entry.key);
              syncAddedSelection();
              return;
            }
            const index = [...addedItems.querySelectorAll('.add-tray-remove')].indexOf(row.querySelector('.add-tray-remove'));
            document.dispatchEvent(new CustomEvent('nutrition:logchange', {
              detail: { date, key: entry.key, food: entry, quantity: 0 },
            }));
            showAdded(kind, meal, false, false, { preserveView: true });
            const buttons = addedItems.querySelectorAll('.add-tray-remove');
            (buttons[Math.min(index, buttons.length - 1)] || title).focus({ preventScroll: true });
          }, (quantity) => updateSavedQuantity(date, entry.key, quantity));
          row.querySelector('.add-tray-remove').dataset.addedKey = entry.key;
          row.querySelector('.add-tray-remove').dataset.foodName = entry.name;
          appendReviewRow(addedItems, row, entry, date, false);
        });
      if (!addedItems.childElementCount) {
        if (preserveEmptyHeight) tray.style.minHeight = `${previousHeight}px`;
        const empty = document.createElement('p');
        empty.className = 'add-tray-empty';
        empty.textContent = kind === 'meal' && meal !== 'All' ? `No ${meal.toLowerCase()} items added for this date.` : `No ${ { meal: 'meals', snack: 'snacks', drink: 'drinks' }[kind] } added for this date.`;
        addedItems.append(empty);
      }
    }
    updateTitle();
    if (anchor) {
      reviewAnchorTop = anchor.top;
      reviewAnchorMinHeight = anchor.minHeight;
      tray.style.setProperty('--review-anchor-top', `${anchor.top}px`);
      tray.classList.add('is-review-anchored');
    }
    if (preserveView) {
      tray.style.setProperty('--quick-add-height', `${previousHeight}px`);
      tray.classList.toggle('is-expanded', expanded);
      addedItems.scrollTop = scrollTop;
    }
    if (kind) syncAddedHeight();
    if (preserveView) addedItems.scrollTop = scrollTop;
    if (moveFocus) title.focus({ preventScroll: true });
    if (anchor) cancelHeightChange();
    else animateHeightChange(previousHeight);
  }

  function syncAddedSelection() {
    addedItems.querySelectorAll('[data-added-key]').forEach((button) => {
      const selected = selectedAdded.has(button.dataset.addedKey);
      button.className = `food-add add-tray-select-item${selected ? ' has-added' : ''}`;
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', `${selected ? 'Deselect' : 'Select'} ${button.dataset.foodName}`);
      if (!button.querySelector('.icon')) {
        button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#plus"/></svg><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      }
    });
    addedConfirm.disabled = selectedAdded.size === 0;
    addedConfirm.setAttribute('aria-label', `Remove ${selectedAdded.size} selected ${selectedAdded.size === 1 ? 'item' : 'items'}`);
    updateTitle();
  }

  function startAddedSelection(button) {
    if (saving || closing || selectingAdded || !addedKind) return;
    if (reviewAnchorTop === undefined) reviewAnchorMinHeight = parseFloat(getComputedStyle(tray).minHeight) || 0;
    reviewAnchorTop = tray.getBoundingClientRect().top;
    tray.style.setProperty('--review-anchor-top', `${reviewAnchorTop}px`);
    tray.classList.add('is-review-anchored');
    animateAddedModeChange(() => {
      tray.style.setProperty('--quick-add-height', `${tray.getBoundingClientRect().height}px`);
      selectingAdded = true;
      selectedAdded.clear();
      if (button) selectedAdded.add(button.dataset.addedKey);
      closeAddedMenu();
      title.prepend(titleLabel);
      addedFilter.hidden = true;
      back.hidden = true;
      addedAction.hidden = true;
      addedConfirm.hidden = false;
      closeButton.setAttribute('aria-label', 'Cancel selection');
      titleLabel.setAttribute('role', 'status');
      titleLabel.setAttribute('aria-live', 'polite');
      tray.classList.add('is-selecting');
      syncAddedSelection();
      (button || addedItems.querySelector('[data-added-key]') || closeButton).focus({ preventScroll: true });
    });
  }

  function cancelAddedSelection() {
    animateAddedModeChange(() => {
      showAdded(addedKind, addedMeal, false, true, { preserveView: true, keepAnchor: true });
      addedAction.focus({ preventScroll: true });
    });
  }

  function cancelAddedHold() {
    clearTimeout(addedHold?.timer);
    addedHold = undefined;
  }
  addedItems.addEventListener('pointerdown', (event) => {
    cancelAddedHold();
    heldAddedButton = undefined;
    const button = event.target.closest('[data-added-key]');
    if (!button || !addedKind || selectingAdded || saving || closing
      || event.button !== 0 || !event.isPrimary) return;
    addedHold = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      timer: setTimeout(() => {
        cancelAddedHold();
        if (!button.isConnected || !tray.open || added.hidden || saving || closing) return;
        startAddedSelection(button);
        heldAddedButton = button;
      }, 500),
    };
  });
  addedItems.addEventListener('click', (event) => {
    if (!heldAddedButton || event.detail === 0
      || event.target.closest('[data-added-key]') !== heldAddedButton) return;
    heldAddedButton = undefined;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  addedItems.addEventListener('scroll', cancelAddedHold, { capture: true, passive: true });
  window.addEventListener('blur', cancelAddedHold);
  tray.addEventListener('close', cancelAddedHold);

  function animateAddedModeChange(change) {
    addedModeAnimations.forEach((animation) => animation.cancel());
    addedModeAnimations = [];
    change();
    if (reducedMotion.matches) return;
    fadeTrayHeading();
    const timing = { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' };
    const animate = (element, frames) => {
      if (element.getBoundingClientRect().width) addedModeAnimations.push(element.animate(frames, timing));
    };
    [addedAction, ...addedItems.querySelectorAll('[data-added-key]')].forEach((element) => {
      animate(element, [{ opacity: 0, transform: 'scale(.75)' }, { opacity: 1, transform: 'scale(1)' }]);
    });
  }

  addedConfirm.addEventListener('click', () => {
    if (selectingReview) {
      if (!selectedReview.size || saving || closing) return;
      const removedDraft = [];
      reviewRows.forEach((entry, id) => {
        if (!selectedReview.has(id)) return;
        if (entry.source === 'draft') {
          const index = draft.findIndex((item) => item.date === entry.date && item.key === entry.key);
          if (index !== -1) removedDraft.push(...draft.splice(index, 1));
        } else {
          document.dispatchEvent(new CustomEvent('nutrition:logchange', {
            detail: { date: entry.date, key: entry.key, food: entry.food, quantity: 0 },
          }));
        }
      });
      notifyDraft(removedDraft);
      if (removedDraft.length && !reviewEntries().length) showMeals(reviewContext?.kind !== 'snack');
      else animateAddedModeChange(() => showReview());
      return;
    }
    if (!selectingAdded || !selectedAdded.size || saving || closing) return;
    const date = app.dataset.selectedDate || app.dataset.today;
    const entries = window.nutritionTrack?.getEntries(date) || [];
    entries.filter((entry) => selectedAdded.has(entry.key)).forEach((entry) => {
      document.dispatchEvent(new CustomEvent('nutrition:logchange', {
        detail: { date, key: entry.key, food: entry, quantity: 0 },
      }));
    });
    showAdded(addedKind, addedMeal, true, false, { preserveView: true });
  });

  function registerReviewRow(row, entry) {
    const id = JSON.stringify([entry.source, entry.date, entry.key]);
    const button = row.querySelector('.add-tray-remove');
    button.dataset.reviewId = id;
    reviewRows.set(id, { ...entry, button });
  }

  function syncReviewSelection() {
    reviewRows.forEach(({ button, food }, id) => {
      const selected = selectedReview.has(id);
      button.className = `food-add add-tray-select-item${selected ? ' has-added' : ''}`;
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', `${selected ? 'Deselect' : 'Select'} ${food.name}`);
      if (!button.querySelector('.icon')) {
        button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#plus"/></svg><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      }
    });
    addedConfirm.disabled = selectedReview.size === 0;
    addedConfirm.setAttribute('aria-label', `Remove ${selectedReview.size} selected items`);
    updateTitle();
  }

  function startReviewSelection(button) {
    if (saving || closing || selectingReview || review.hidden) return;
    // Anchor the sheet itself across both mode switches and iframe resizing.
    // Keep this anchor on cancellation; only its contents should transition.
    if (reviewAnchorTop === undefined) reviewAnchorMinHeight = parseFloat(getComputedStyle(tray).minHeight) || 0;
    reviewAnchorTop = tray.getBoundingClientRect().top;
    tray.style.setProperty('--review-anchor-top', `${reviewAnchorTop}px`);
    tray.style.setProperty('--quick-add-height', `${tray.getBoundingClientRect().height}px`);
    tray.classList.add('is-review-anchored');
    animateAddedModeChange(() => {
      selectingReview = true;
      selectedReview.clear();
      selectedReview.add(button.dataset.reviewId);
      tray.classList.add('is-selecting', 'is-selecting-review');
      back.hidden = true;
      saveButton.hidden = true;
      addedConfirm.hidden = false;
      closeButton.setAttribute('aria-label', 'Cancel selection');
      titleLabel.setAttribute('role', 'status');
      titleLabel.setAttribute('aria-live', 'polite');
      review.querySelectorAll('.add-tray-actions, .add-tray-add-ingredient').forEach((element) => { element.inert = true; });
      syncReviewSelection();
    });
  }

  function cancelReviewSelection() {
    animateAddedModeChange(() => showReview());
  }

  function clearReviewAnchor() {
    reviewAnchorTop = undefined;
    reviewAnchorMinHeight = 0;
    tray.classList.remove('is-review-anchored');
    tray.style.removeProperty('--review-anchor-top');
  }

  function cancelReviewHold() {
    clearTimeout(reviewHold?.timer);
    reviewHold = undefined;
  }
  review.addEventListener('pointerdown', (event) => {
    cancelReviewHold();
    heldReviewButton = undefined;
    const button = event.target.closest('[data-review-id]');
    if (!button || selectingReview || saving || closing || event.button !== 0 || !event.isPrimary) return;
    reviewHold = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      timer: setTimeout(() => {
        cancelReviewHold();
        if (!button.isConnected || !tray.open || review.hidden || saving || closing) return;
        startReviewSelection(button);
        heldReviewButton = button;
      }, 500),
    };
  });
  window.addEventListener('pointermove', (event) => {
    if (addedHold?.id === event.pointerId
      && Math.hypot(event.clientX - addedHold.x, event.clientY - addedHold.y) > 10) cancelAddedHold();
    if (reviewHold?.id === event.pointerId
      && Math.hypot(event.clientX - reviewHold.x, event.clientY - reviewHold.y) > 10) cancelReviewHold();
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, (event) => {
    if (addedHold?.id === event.pointerId) cancelAddedHold();
    if (reviewHold?.id === event.pointerId) cancelReviewHold();
  }));
  window.addEventListener('blur', cancelReviewHold);
  tray.addEventListener('close', cancelReviewHold);
  review.addEventListener('scroll', cancelReviewHold, { capture: true, passive: true });
  review.addEventListener('click', (event) => {
    if (heldReviewButton && event.detail > 0) {
      heldReviewButton = undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const button = event.target.closest('[data-review-id]');
    if (!selectingReview || !button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const id = button.dataset.reviewId;
    if (selectedReview.has(id)) selectedReview.delete(id);
    else selectedReview.add(id);
    syncReviewSelection();
  }, true);

  function appendReviewRow(container, row, food, date, allowAdd = true) {
    const group = food.ingredientGroup;
    if (!group) { container.append(row); return; }
    const productPrefix = `${group.name} · `;
    const title = row.querySelector('strong');
    if (group.location === 'Starbucks' && title.textContent.startsWith(productPrefix)) {
      title.textContent = title.textContent.slice(productPrefix.length);
    }
    const key = JSON.stringify([date, group.meal || food.meal, group.station]);
    let card = [...container.children].find((item) => item.dataset.ingredientGroup === key);
    if (!card) {
      card = document.createElement('section');
      card.className = 'add-tray-ingredient-group';
      card.dataset.ingredientGroup = key;
      const heading = document.createElement('h3');
      heading.className = 'add-tray-ingredient-heading';
      heading.textContent = group.name;
      const rows = document.createElement('div');
      rows.className = 'add-tray-ingredient-items';
      const footer = document.createElement('div');
      footer.className = 'add-tray-ingredient-actions';
      const add = document.createElement('button');
      add.className = 'add-tray-add-ingredient';
      add.type = 'button';
      add.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#plus"/></svg><span>Add Ingredient</span>';
      add.setAttribute('aria-label', `Add ingredient to ${group.name}`);
      add.setAttribute('aria-haspopup', 'dialog');
      add.setAttribute('aria-controls', 'add-meal-dialog');
      add.addEventListener('click', () => {
        if (saving || closing) return;
        document.dispatchEvent(new CustomEvent('nutrition:openmeal', {
          detail: { meal: food.meal, kind: group.kind, ingredientGroup: group, date, trigger: add },
        }));
      });
      footer.append(add);
      card.append(heading, rows);
      if (allowAdd) card.append(footer);
      container.append(card);
    }
    const rows = card.querySelector('.add-tray-ingredient-items');
    if (group.location === 'Starbucks') {
      const base = title.textContent === group.name;
      row.dataset.productBase = String(base);
      if (base) rows.insertBefore(row, rows.querySelector('[data-product-base="false"]'));
      else rows.append(row);
      card.setAttribute('aria-label', group.name);
      card.querySelector('.add-tray-ingredient-heading').hidden = Boolean(rows.querySelector('[data-product-base="true"]'));
    } else rows.append(row);
  }

  function showReview(moveFocus = true) {
    if (!reviewContext && draft.length) reviewContext = { meal: draft[0].food.meal, date: draft[0].date };
    retainReviewHeight();
    hideAdded();
    tray.classList.add('is-review');
    tray.classList.remove('is-choosing-meal');
    tray.classList.toggle('is-quick-add', quickAdd);
    const pending = reviewEntries();
    const mealNames = [...new Set(pending.map((entry) => entry.food.meal))];
    if (!mealNames.length && reviewContext) mealNames.push(reviewContext.meal);
    tray.dataset.reviewMeal = mealNames.length === 1 ? mealNames[0] : 'Mixed';
    saveButton.before(closeButton);
    types.hidden = true;
    meals.hidden = true;
    back.hidden = quickAdd;
    back.setAttribute('aria-label', reviewContext?.kind === 'snack' ? 'Back to add options' : 'Back to Add Meal');
    dateTrigger.hidden = true;
    closeButton.hidden = false;
    saveButton.hidden = false;
    moreButton.hidden = false;
    actions.hidden = false;
    review.hidden = false;
    mealTrigger.setAttribute('aria-expanded', 'false');
    items.replaceChildren();
    const multipleMeals = mealNames.length > 1 || mealNames.includes('All');
    pending.forEach((entry) => {
      const row = createReviewRow(entry.food, entry.quantity, multipleMeals, () => {
        draft.splice(draft.indexOf(entry), 1);
        notifyDraft([entry]);
        if (draft.length) showReview();
        else if (quickAdd) closeTray();
        else showMeals(reviewContext?.kind !== 'snack');
      }, (quantity) => {
        entry.quantity = quantity;
        notifyDraft([entry]);
      });
      registerReviewRow(row, { source: 'draft', date: entry.date, key: entry.key, food: entry.food });
      appendReviewRow(items, row, entry.food, entry.date);
    });
    if (!pending.length) {
      const empty = document.createElement('p');
      empty.className = 'add-tray-empty';
      empty.textContent = 'No new items selected.';
      items.append(empty);
    }
    otherItems.replaceChildren();
    {
      const mealsByDate = new Map();
      pending.forEach((entry) => {
        if (!mealsByDate.has(entry.date)) mealsByDate.set(entry.date, new Set());
        mealsByDate.get(entry.date).add(entry.food.meal);
      });
      if (reviewContext) {
        if (!mealsByDate.has(reviewContext.date)) mealsByDate.set(reviewContext.date, new Set());
        const names = reviewContext.meal === 'All' ? ['Breakfast', 'Lunch', 'Dinner'] : [reviewContext.meal];
        names.forEach((meal) => mealsByDate.get(reviewContext.date).add(meal));
      }
      mealsByDate.forEach((mealNames, date) => {
        const saved = window.nutritionTrack?.getEntries(date) || [];
        saved.filter((entry) => mealNames.has(entry.meal)
          && (!reviewContext?.kind || entry.kind === reviewContext.kind)).forEach((entry) => {
          const row = createReviewRow(entry, entry.quantity, multipleMeals, () => {
            if (saving || closing) return;
            document.dispatchEvent(new CustomEvent('nutrition:logchange', {
              detail: { date, key: entry.key, food: entry, quantity: 0 },
            }));
            const next = row.nextElementSibling || row.previousElementSibling;
            retainReviewHeight();
            const card = row.closest('.add-tray-ingredient-group');
            row.remove();
            if (card && !card.querySelector('.add-tray-item')) card.remove();
            other.hidden = !otherItems.childElementCount;
            syncQuickAddHeight();
            (next?.querySelector('.add-tray-remove') || title).focus({ preventScroll: true });
          }, (quantity) => updateSavedQuantity(date, entry.key, quantity));
          registerReviewRow(row, { source: 'saved', date, key: entry.key, food: entry });
          appendReviewRow(otherItems, row, entry, date);
        });
      });
    }
    other.hidden = !otherItems.childElementCount;
    syncQuickAddHeight();
    updateTitle();
    retainReviewHeight();
    if (moveFocus) title.focus({ preventScroll: true });
  }

  document.addEventListener('nutrition:mealpicked', (event) => {
    clearReviewAnchor();
    if (!tray.open) quickAdd = true;
    const { trigger: sourceButton, ...picked } = event.detail;
    const selection = { ...picked, kind: picked.kind || window.nutritionTrack?.getPendingKind?.() || 'meal' };
    reviewContext = { meal: selection.kind === 'drink' ? 'All' : selection.food.meal,
      date: selection.date, ...(['drink', 'snack'].includes(selection.kind) ? { kind: selection.kind } : {}) };
    const existing = draft.find((entry) => entry.key === selection.key && entry.date === selection.date);
    if (existing) existing.quantity += selection.quantity;
    else draft.push(structuredClone(selection));
    notifyDraft([selection]);
    showReview(false);
    if (!tray.open) {
      returnFocusTarget = sourceButton || trigger;
      openTray();
    }
  });
  document.addEventListener('nutrition:openmeal', (event) => {
    clearReviewAnchor();
    pickerReturnPrepared = false;
    const { trigger, kind, ingredientGroup, meal, date } = event.detail;
    const fromAddOptions = trigger?.matches('[data-add-type="snack"], [data-home-add="snack"]')
      || (kind === 'drink' && !ingredientGroup);
    emptyPickerReturn = trigger?.matches('[data-add-meal]') ? 'meals' : fromAddOptions ? 'types' : undefined;
    reviewContext = { meal: kind === 'drink' ? 'All' : meal,
      date: date || app.dataset.selectedDate || app.dataset.today, kind };
  });
  function preparePickerReturn(event) {
    if (event.detail?.meal) reviewContext = { meal: event.detail.meal, date: event.detail.date, kind: event.detail.kind };
    if (tray.open) {
      if (emptyPickerReturn && !reviewEntries().length) {
        reviewContext = undefined;
        showMeals(emptyPickerReturn === 'meals', false);
      } else if (draft.length || reviewContext) showReview(false);
    }
  }
  document.addEventListener('nutrition:mealpickerclosing', (event) => {
    preparePickerReturn(event);
    pickerReturnPrepared = true;
  });
  document.addEventListener('nutrition:mealpickerclose', (event) => {
    if (!pickerReturnPrepared) preparePickerReturn(event);
    pickerReturnPrepared = false;
    emptyPickerReturn = undefined;
    if (tray.open) title.focus({ preventScroll: true });
  });
  moreButton.addEventListener('click', () => {
    const last = draft[draft.length - 1];
    const meal = reviewContext?.meal || last?.food.meal;
    if (!meal || saving) return;
    document.dispatchEvent(new CustomEvent('nutrition:openmeal', {
      detail: { meal, kind: reviewContext?.kind, trigger: moreButton },
    }));
  });
  saveButton.addEventListener('click', async () => {
    if (saving || closing) return;
    const pending = reviewEntries();
    if (!pending.length) {
      await closeTray(true, { preserveDraft: draft.length > 0 });
      reviewContext = draft[0] ? { meal: draft[0].food.meal, date: draft[0].date } : undefined;
      return;
    }
    saving = true;
    saveButton.disabled = true;
    for (const entry of pending) {
      const existing = window.nutritionTrack?.getQuantity(entry.date, entry.key) || 0;
      document.dispatchEvent(new CustomEvent('nutrition:logchange', {
        detail: { ...entry, quantity: existing + entry.quantity, kind: entry.kind || 'meal' },
      }));
    }
    savedDestination = {
      date: pending[0].date,
      groups: pending.filter((entry) => entry.date === pending[0].date).map((entry) => ({
        kind: entry.kind || 'meal', meal: entry.food.meal,
      })),
    };
    pending.forEach((entry) => draft.splice(draft.indexOf(entry), 1));
    notifyDraft(pending);
    await closeTray(true, { preserveDraft: draft.length > 0 });
    reviewContext = draft[0] ? { meal: draft[0].food.meal, date: draft[0].date } : undefined;
    showMeals(false, false);
    savedNotice.classList.add('is-visible');
    scheduleNoticeDismissal();
    saving = false;
    saveButton.disabled = false;
  });

  function openTray() {
    if (tray.open || closing) return;
    trayPullOffset = 0;
    tray.style.removeProperty('transform');
    resetExpansion();
    if (draft.length) showReview(false);
    else if (!choosingDate) showMeals(false, false);
    updateTitle();
    tray.showModal();
    if (!types.hidden) tray.style.setProperty('--add-tray-min-height', `${tray.getBoundingClientRect().height}px`);
    syncQuickAddHeight();
    if (quickAdd && !reducedMotion.matches) {
      // Wait for the preview's home-indicator overlay to resize the iframe,
      // then animate once from the popup's final height.
      tray.style.transform = 'translateY(100%)';
      openingFrame = requestAnimationFrame(() => {
        openingFrame = requestAnimationFrame(() => {
          if (!tray.open || closing) return;
          syncQuickAddHeight();
          tray.style.removeProperty('transform');
          openingAnimation = tray.animate([
            { transform: 'translateY(100%)' }, { transform: 'translateY(0)' },
          ], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
        });
      });
    }
    otherItems.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
    title.focus({ preventScroll: true });
  }

  function confirmTrayExit() {
    if (exitDecision) return exitDecision;
    exitDescription.textContent = `You have ${draft.length} unsaved ${draft.length === 1 ? 'item' : 'items'}. If you exit, ${draft.length === 1 ? 'it won’t' : 'they won’t'} be added to your log.`;
    exitDecision = new Promise((resolve) => {
      resolveExitDecision = resolve;
    });
    exitDialog.returnValue = 'stay';
    exitDialog.showModal();
    return exitDecision;
  }
  function finishTrayExit(shouldExit) {
    exitDialog.close(shouldExit ? 'exit' : 'stay');
    const resolve = resolveExitDecision;
    exitDecision = undefined;
    resolveExitDecision = undefined;
    resolve?.(shouldExit);
  }
  exitDialog.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    finishTrayExit(event.submitter?.value === 'exit');
  });
  exitDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    finishTrayExit(false);
  });

  async function closeTray(restoreFocus = true, { preserveDraft = false } = {}) {
    if (!tray.open || closing) return;
    if (!review.hidden && !preserveDraft && !saving && draft.length > 2) {
      if (!await confirmTrayExit()) return;
      if (!tray.open || closing) return;
    }
    cancelAnimationFrame(scrollMomentum);
    cancelAnimationFrame(openingFrame);
    openingAnimation?.cancel();
    tray.style.setProperty('--tray-dismiss-offset', `${trayPullOffset}px`);
    tray.style.removeProperty('transform');
    closing = true;
    tray.classList.add('is-closing');
    if (!reducedMotion.matches) {
      await Promise.all(tray.getAnimations().map((animation) => animation.finished.catch(() => {})));
    }
    tray.close();
    trayPullOffset = 0;
    tray.style.removeProperty('--tray-dismiss-offset');
    reviewMinHeight = 0;
    tray.style.removeProperty('--review-min-height');
    if (!preserveDraft) {
      reviewContext = undefined;
      clearDraft();
      items.replaceChildren();
      otherItems.replaceChildren();
      other.hidden = true;
      showMeals(false, false);
    }
    tray.classList.remove('is-closing');
    trigger.setAttribute('aria-expanded', 'false');
    closing = false;
    if (restoreFocus) (returnFocusTarget.isConnected ? returnFocusTarget : trigger).focus({ preventScroll: true });
  }

  trigger.addEventListener('click', () => {
    returnFocusTarget = trigger;
    openTray();
  });
  document.addEventListener('nutrition:openaddtray', (event) => {
    returnFocusTarget = event.detail?.trigger || trigger;
    openTray();
    if (event.detail?.meal) {
      document.dispatchEvent(new CustomEvent('nutrition:openmeal', {
        detail: { meal: event.detail.meal, kind: event.detail.kind, trigger: event.detail.trigger || trigger },
      }));
    } else if (event.detail?.type === 'meal') showMeals(true);
  });
  document.querySelectorAll('[data-home-add]').forEach((button) => {
    button.addEventListener('click', () => {
      const kind = button.dataset.homeAdd;
      if (kind === 'meal') {
        document.dispatchEvent(new CustomEvent('nutrition:openaddtray', { detail: { type: 'meal', trigger: button } }));
      } else {
        document.dispatchEvent(new CustomEvent('nutrition:startadd', { detail: { kind, trigger: button } }));
      }
    });
  });
  mealTrigger.addEventListener('click', () => showMeals(true));
  types.querySelectorAll('[data-add-type="snack"], [data-add-type="drink"]').forEach((button) => {
    button.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('nutrition:startadd', {
        detail: { kind: button.dataset.addType, trigger: button },
      }));
    });
  });
  addedTrigger.querySelector('span').setAttribute('aria-live', 'polite');
  addedTrigger.addEventListener('click', () => {
    syncAddedCategories(false);
    if (addedTrigger.classList.contains('is-empty')) {
      showEmptyFeedback(addedTrigger);
      return;
    }
    showAdded();
  });
  function closeAddedMenu(restoreFocus = false) {
    addedMenu.hidden = true;
    addedFilter.setAttribute('aria-expanded', 'false');
    if (addedKind === 'meal' && !selectingAdded) tray.style.removeProperty('min-height');
    if (restoreFocus) addedFilter.focus({ preventScroll: true });
  }
  function openAddedMenu() {
    addedMenu.hidden = false;
    addedFilter.setAttribute('aria-expanded', 'true');
    const overflow = addedMenu.getBoundingClientRect().bottom - tray.getBoundingClientRect().bottom + 12;
    if (overflow > 0) tray.style.minHeight = `${tray.getBoundingClientRect().height + overflow}px`;
    addedOptions.find((option) => option.dataset.addedMeal === addedMeal).focus({ preventScroll: true });
  }
  addedFilter.addEventListener('click', () => {
    if (addedMenu.hidden) openAddedMenu();
    else closeAddedMenu();
  });
  addedFilter.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    openAddedMenu();
  });
  addedOptions.forEach((option) => option.addEventListener('click', () => {
    showAdded('meal', option.dataset.addedMeal, false);
    closeAddedMenu(true);
  }));
  addedMenu.addEventListener('keydown', (event) => {
    const index = addedOptions.indexOf(document.activeElement);
    let next;
    if (event.key === 'ArrowDown') next = (index + 1) % addedOptions.length;
    if (event.key === 'ArrowUp') next = (index - 1 + addedOptions.length) % addedOptions.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = addedOptions.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      addedOptions[next].focus({ preventScroll: true });
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeAddedMenu(true);
    }
    if (event.key === 'Tab') closeAddedMenu();
  });
  ['click', 'focusin'].forEach((type) => document.addEventListener(type, (event) => {
    if (!event.target.closest('.add-tray-title-control')) closeAddedMenu();
  }));
  addedTypes.querySelectorAll('[data-added-kind]').forEach((button) => {
    button.querySelector('span').setAttribute('aria-live', 'polite');
    button.addEventListener('click', () => {
      syncAddedCategories(false);
      if (button.classList.contains('is-empty')) {
        showEmptyFeedback(button);
        return;
      }
      showAdded(button.dataset.addedKind);
    });
  });
  addedAction.addEventListener('click', () => {
    if (addedKind) startAddedSelection();
    else {
      showMeals(false, false);
      addedTrigger.focus({ preventScroll: true });
    }
  });
  back.addEventListener('click', async () => {
    const returnToMeals = !review.hidden && reviewContext?.kind !== 'snack';
    if (!review.hidden && draft.length > 0) {
      if (draft.length > 2 && !await confirmTrayExit()) return;
      clearDraft();
      reviewContext = undefined;
    }
    if (!added.hidden) {
      if (addedKind) showAdded();
      else { showMeals(false, false); addedTrigger.focus({ preventScroll: true }); }
    } else showMeals(returnToMeals);
  });
  meals.querySelectorAll('[data-add-meal]').forEach((button) => {
    if (button.dataset.addMeal === 'cancel') {
      button.addEventListener('click', () => showMeals(false));
      return;
    }
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'add-meal-dialog');
    button.addEventListener('click', () => {
      if (closing) return;
      if (draft.some((entry) => entry.food.meal === button.dataset.addMeal)) {
        reviewContext = { meal: button.dataset.addMeal, date: app.dataset.selectedDate || app.dataset.today };
        showReview();
        return;
      }
      document.dispatchEvent(new CustomEvent('nutrition:openmeal', {
        detail: { meal: button.dataset.addMeal, trigger: button },
      }));
    });
  });
  const pullHandle = tray.querySelector('.add-tray-pull-handle');
  let trayPull;
  let pullReturnAnimation;
  let suppressPullClick = false;
  function beginTrayPull(id, y, time) {
    cancelAnimationFrame(scrollMomentum);
    cancelAnimationFrame(openingFrame);
    tray.getAnimations().forEach((animation) => animation.cancel());
    trayPullOffset = 0;
    tray.style.removeProperty('transform');
    trayPull = {
      id, y, lastY: y, time, velocity: 0,
      threshold: Math.min(96, Math.max(48, tray.offsetHeight * .25)),
    };
  }
  function moveTrayPull(y, time) {
    const distance = Math.max(0, y - trayPull.y);
    trayPull.velocity = (y - trayPull.lastY) / Math.max(1, time - trayPull.time);
    trayPull.lastY = y;
    trayPull.time = time;
    trayPullOffset = distance * .8;
    tray.style.transform = `translateY(${trayPullOffset}px)`;
  }
  function finishTrayPull(y, time) {
    const distance = Math.max(0, y - trayPull.y);
    const velocity = time - trayPull.time < 100 ? trayPull.velocity : 0;
    const dismiss = distance >= trayPull.threshold || (distance >= 16 && velocity >= .6);
    trayPull = undefined;
    if (dismiss) {
      suppressPullClick = true;
      closeButton.click();
    }
    // Selection mode or the unsaved-items prompt may keep the tray open.
    if (!closing) returnTrayPull();
  }
  function returnTrayPull() {
    const offset = trayPullOffset;
    trayPullOffset = 0;
    tray.style.removeProperty('transform');
    pullReturnAnimation?.cancel();
    if (offset && tray.open && !closing && !reducedMotion.matches) {
      pullReturnAnimation = tray.animate([
        { transform: `translateY(${offset}px)` },
        { transform: 'translateY(0)' },
      ], { duration: 260, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    }
  }
  pullHandle.addEventListener('click', (event) => {
    if (!suppressPullClick || event.detail === 0) closeButton.click();
    suppressPullClick = false;
  });
  pullHandle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary || closing || saving) return;
    event.stopPropagation();
    beginTrayPull(event.pointerId, event.clientY, event.timeStamp);
    suppressPullClick = false;
    pullHandle.setPointerCapture(event.pointerId);
  });
  pullHandle.addEventListener('pointermove', (event) => {
    if (trayPull?.id !== event.pointerId) return;
    event.stopPropagation();
    if (Math.abs(event.clientY - trayPull.y) > 6) suppressPullClick = true;
    moveTrayPull(event.clientY, event.timeStamp);
  });
  pullHandle.addEventListener('pointerup', (event) => {
    if (trayPull?.id !== event.pointerId) return;
    event.stopPropagation();
    finishTrayPull(event.clientY, event.timeStamp);
  });
  function cancelTrayPull() {
    if (!trayPull) return;
    trayPull = undefined;
    suppressPullClick = true;
    returnTrayPull();
  }
  pullHandle.addEventListener('pointercancel', cancelTrayPull);
  pullHandle.addEventListener('lostpointercapture', cancelTrayPull);
  // The handle pulls directly, without the content's scroll handoff.
  ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach((type) => {
    pullHandle.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
  });

  let contentPull;
  let suppressContentClickUntil = 0;
  function startContentPull(target, id, x, y, time) {
    suppressContentClickUntil = 0;
    if (!tray.open || closing || saving || target === tray || target.closest(
      '.add-tray-pull-handle, input, textarea, select, [contenteditable="true"]',
    )) return;
    const scroller = trayScrollContent();
    if (scroller?.contains(target) && x >= scroller.getBoundingClientRect().left + scroller.clientWidth) return;
    contentPull = { id, x, y, time, active: false };
  }
  function moveContentPull(event, x, y) {
    if (!contentPull) return;
    if (!contentPull.active) {
      const dx = x - contentPull.x;
      const dy = y - contentPull.y;
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        contentPull = undefined;
        return;
      }
      const scroller = trayScrollContent();
      const canCollapse = scroller && tray.getBoundingClientRect().height > trayHeights().min + .5;
      if ((scroller?.scrollTop || 0) > 1 || dy < 0 || canCollapse) {
        // Finish scrolling and collapsing before a downward pull can dismiss.
        contentPull.y = y;
        contentPull.time = event.timeStamp;
        return;
      }
      if (dy < 8 || dy < Math.abs(dx)) return;
      contentPull.active = true;
      mouseDrag = undefined;
      endTouch();
      touchVelocity = 0;
      cancelReviewHold();
      cancelAddedHold();
      beginTrayPull(contentPull.id, contentPull.y, contentPull.time);
      if (event.type === 'pointermove') tray.setPointerCapture(contentPull.id);
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    moveTrayPull(y, event.timeStamp);
  }
  function endContentPull(event, y, cancelled = false) {
    const pull = contentPull;
    contentPull = undefined;
    if (!pull?.active) return;
    event.stopImmediatePropagation();
    suppressContentClickUntil = performance.now() + 400;
    if (cancelled) cancelTrayPull();
    else finishTrayPull(y, event.timeStamp);
    if (event.type.startsWith('pointer') && tray.hasPointerCapture(pull.id)) tray.releasePointerCapture(pull.id);
  }
  tray.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button === 0 && event.isPrimary) {
      startContentPull(event.target, event.pointerId, event.clientX, event.clientY, event.timeStamp);
    }
  }, true);
  tray.addEventListener('pointermove', (event) => {
    if (event.pointerId === contentPull?.id) moveContentPull(event, event.clientX, event.clientY);
  }, true);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => tray.addEventListener(type, (event) => {
    if (event.pointerId === contentPull?.id) endContentPull(event, event.clientY, type !== 'pointerup');
  }, true));
  tray.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) {
      endContentPull(event, 0, true);
      return;
    }
    const touch = event.touches[0];
    startContentPull(event.target, touch.identifier, touch.clientX, touch.clientY, event.timeStamp);
  }, { capture: true, passive: true });
  tray.addEventListener('touchmove', (event) => {
    if (event.touches.length !== 1) return;
    const touch = [...event.touches].find((touch) => touch.identifier === contentPull?.id);
    if (touch) {
      // Claim the first move even below the pull threshold. Otherwise Safari can
      // start native panning and cancel the remaining custom drag events.
      if (event.cancelable) event.preventDefault();
      moveContentPull(event, touch.clientX, touch.clientY);
    }
  }, { capture: true, passive: false });
  ['touchend', 'touchcancel'].forEach((type) => tray.addEventListener(type, (event) => {
    const touch = [...event.changedTouches].find((touch) => touch.identifier === contentPull?.id);
    if (touch) endContentPull(event, touch.clientY, type === 'touchcancel');
  }, true));
  tray.addEventListener('click', (event) => {
    if (event.detail && performance.now() < suppressContentClickUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  tray.querySelector('.add-tray-close').addEventListener('click', () => {
    if (selectingReview) cancelReviewSelection();
    else if (selectingAdded) cancelAddedSelection();
    else closeTray();
  });
  tray.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (selectingReview) cancelReviewSelection();
    else if (selectingAdded) cancelAddedSelection();
    else closeTray();
  });
  tray.addEventListener('click', (event) => {
    if (event.target !== tray) return;
    const bounds = tray.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom) closeTray();
  });

  document.addEventListener('nutrition:datechange', () => {
    syncAddedCategories();
    updateTitle();
  });
  dateTrigger.addEventListener('click', async () => {
    if (closing) return;
    choosingDate = true;
    await closeTray(false, { preserveDraft: true });
    if (choosingDate) document.dispatchEvent(new CustomEvent('nutrition:opencalendar'));
  });
  document.addEventListener('nutrition:calendarclose', (event) => {
    if (!choosingDate) return;
    if (event.detail?.reopenTray === false) trigger.focus({ preventScroll: true });
    else openTray();
    choosingDate = false;
  });
  window.addEventListener('hashchange', () => {
    choosingDate = false;
    closeTray(false);
  });
})();
