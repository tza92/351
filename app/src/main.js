const optionsButton = document.querySelector('.filter-button');
function syncModalFrame() {
  if (window.parent === window) return;
  const origin = location.protocol === 'file:' ? '*' : location.origin;
  const modal = [...document.querySelectorAll('dialog:modal:not(#app-sidebar)')].at(-1);
  const surfaceModal = modal?.closest('#calendar-modal') || modal;
  const styles = surfaceModal ? getComputedStyle(surfaceModal) : null;
  let bottomSurface = styles?.position === 'fixed' && parseFloat(styles.bottom) === 0
    ? styles.backgroundColor : null;
  if (bottomSurface && modal?.id === 'calendar-filter-popover' && surfaceModal !== modal) {
    bottomSurface = `color-mix(in srgb, ${bottomSurface} 46.6667%, black)`;
  }
  const backdrop = modal ? getComputedStyle(modal, '::backdrop').backgroundColor : null;
  const overlayBottom = modal?.id === 'add-meal-dialog' || (modal?.id === 'add-tray'
    && (modal.classList.contains('is-quick-add')
      || (modal.classList.contains('is-added-items') && modal.classList.contains('is-selecting'))));
  window.parent.postMessage({ type: 'app-modal-state', open: Boolean(modal), bottomSurface, backdrop, overlayBottom }, origin);
}

new MutationObserver(syncModalFrame).observe(document.body, {
  subtree: true,
  attributes: true,
  attributeFilter: ['open'],
});
window.addEventListener('load', syncModalFrame);
window.addEventListener('resize', syncModalFrame);
// Views can change while the dialog stays open. Menu, Quick Add and See Added
// selection scroll under the home indicator. Selection
// anchors the tray's top while the preview makes that bottom space available.
new MutationObserver(syncModalFrame).observe(document.querySelector('#add-tray'), {
  attributes: true,
  attributeFilter: ['class'],
});

let activeOptionsButton = optionsButton;
const sidebar = document.querySelector('#app-sidebar');
let closingSidebar = false;
let sidebarFrameAnimation;

function syncSidebarFrame(open) {
  if (window.parent === window) return;
  const origin = location.protocol === 'file:' ? '*' : location.origin;
  const styles = open ? getComputedStyle(sidebar) : null;
  const width = styles ? parseFloat(styles.width) : null;
  const surface = styles?.backgroundColor || null;
  const backdropStyles = open ? getComputedStyle(sidebar, '::backdrop') : null;
  const backdrop = backdropStyles?.backgroundColor || null;
  const visibleWidth = open ? Math.max(0, Math.min(width, window.innerWidth - sidebar.getBoundingClientRect().left)) : 0;
  const opacity = open ? Number(backdropStyles.opacity) : 0;
  window.parent.postMessage({ type: 'app-sidebar-state', open, width, visibleWidth, surface, backdrop, opacity }, origin);
}

function syncSidebarAnimation() {
  cancelAnimationFrame(sidebarFrameAnimation);
  function tick() {
    syncSidebarFrame(sidebar.open);
    if (sidebar.open && sidebar.getAnimations().some((animation) => animation.playState === 'running')) {
      sidebarFrameAnimation = requestAnimationFrame(tick);
    }
  }
  tick();
}

window.addEventListener('resize', () => {
  if (sidebar.open) syncSidebarAnimation();
});

async function closeSidebar() {
  if (!sidebar.open || closingSidebar) return;
  closingSidebar = true;
  sidebar.classList.add('is-closing');
  syncSidebarAnimation();
  await Promise.all(sidebar.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => {})));
  sidebar.close();
  sidebar.classList.remove('is-closing');
  closingSidebar = false;
}

document.querySelectorAll('.filter-button').forEach((button) => button.addEventListener('click', () => {
  activeOptionsButton = button;
  sidebar.showModal();
  button.setAttribute('aria-expanded', 'true');
  syncSidebarAnimation();
}));
document.querySelector('.sidebar-close').addEventListener('click', closeSidebar);
sidebar.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeSidebar();
});
sidebar.addEventListener('close', () => {
  activeOptionsButton.setAttribute('aria-expanded', 'false');
  activeOptionsButton.focus({ preventScroll: true });
  syncSidebarFrame(false);
});
sidebar.addEventListener('click', (event) => {
  if (event.target !== sidebar) return;
  const bounds = sidebar.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
    closeSidebar();
  }
});

syncSidebarFrame(false);

const intakeTabs = [...document.querySelectorAll('.suggestion-tabs [role="tab"]')];
const intakeReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let intakePanelFade;

function selectIntakeTab(activeTab, animate = true) {
  const activePanel = document.getElementById(activeTab.getAttribute('aria-controls'));
  const switching = activePanel.hidden;
  if (switching || !animate) intakePanelFade?.cancel();

  for (const tab of intakeTabs) {
    const selected = tab === activeTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
  }

  if (switching && animate && !intakeReducedMotion.matches) {
    intakePanelFade = activePanel.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 180,
      easing: 'ease-out',
    });
  }
}

intakeTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectIntakeTab(tab));
  tab.addEventListener('keydown', (event) => {
    const nextIndex = {
      ArrowLeft: (index + intakeTabs.length - 1) % intakeTabs.length,
      ArrowRight: (index + 1) % intakeTabs.length,
      Home: 0,
      End: intakeTabs.length - 1,
    }[event.key];
    if (nextIndex === undefined) return;
    event.preventDefault();
    selectIntakeTab(intakeTabs[nextIndex]);
    intakeTabs[nextIndex].focus();
  });
});

const moreButton = document.querySelector('.more-button');
const intakeCard = moreButton.closest('.suggestion');
const intakeTabBar = document.querySelector('#intake-tabs');
const intakeSuggestedPanel = document.querySelector('#intake-suggested-panel');
const intakeMorePanel = document.querySelector('#intake-more-panel');

moreButton.addEventListener('click', (event) => {
  const expanded = moreButton.getAttribute('aria-expanded') !== 'true';

  if (!expanded && intakeCard.contains(document.activeElement)) moreButton.focus({ preventScroll: true });
  intakeCard.classList.toggle('is-expanded', expanded);
  moreButton.setAttribute('aria-expanded', String(expanded));
  moreButton.querySelector('.more-label').textContent = expanded ? 'Less' : 'More';
  intakeTabBar.inert = !expanded;
  intakeMorePanel.inert = !expanded;

  if (expanded) {
    intakeSuggestedPanel.setAttribute('role', 'tabpanel');
    intakeSuggestedPanel.setAttribute('aria-labelledby', intakeTabs[0].id);
    if (event.detail === 0) intakeTabs[0].focus({ preventScroll: true });
  } else {
    intakeSuggestedPanel.removeAttribute('role');
    intakeSuggestedPanel.removeAttribute('aria-labelledby');
    selectIntakeTab(intakeTabs[0], false);
  }
});

// Mouse swipes emulate dragging a touchscreen; native touch scrolling stays native.
function enableMouseScroll(scroller) {
  let swipe = null;
  let suppressSwipeClick = false;

  scroller.addEventListener('pointerdown', (event) => {
    suppressSwipeClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const dialog = event.target.closest('dialog');
    if (dialog && dialog !== scroller) return;
    swipe = {
      pointerId: event.pointerId,
      startY: event.clientY,
      scrollTop: scroller.scrollTop,
      dragging: false,
    };
  });

  window.addEventListener('pointermove', (event) => {
    if (!swipe || event.pointerId !== swipe.pointerId) return;
    const distance = event.clientY - swipe.startY;
    if (!swipe.dragging && Math.abs(distance) < 6) return;
    if (!swipe.dragging) {
      swipe.dragging = true;
      scroller.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    scroller.scrollTop = swipe.scrollTop - distance;
  });

  function endSwipe(event) {
    if (!swipe || event.pointerId !== swipe.pointerId) return;
    suppressSwipeClick = swipe.dragging;
    swipe = null;
  }

  window.addEventListener('pointerup', endSwipe);
  window.addEventListener('pointercancel', endSwipe);
  scroller.addEventListener('lostpointercapture', endSwipe);
  scroller.addEventListener('dragstart', (event) => {
    if (swipe) event.preventDefault();
  });
  scroller.addEventListener('click', (event) => {
    if (!suppressSwipeClick || event.detail === 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressSwipeClick = false;
  }, true);
}

document.querySelectorAll('.dashboard, .social-content, .social-collection').forEach(enableMouseScroll);
