(() => {
  const content = document.querySelector('.social-content');
  const socialTabs = content.querySelector('.social-tabs');
  content.querySelectorAll('.social-recipe-toggle').forEach(button => {
    const dialog = document.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => {
      dialog.showModal();
      button.setAttribute('aria-expanded', 'true');
    });
    dialog.addEventListener('close', () => {
      button.setAttribute('aria-expanded', 'false');
      button.focus({ preventScroll: true });
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
  });
  content.querySelectorAll('.social-post-votes').forEach(votes => {
    const baseScore = Number(votes.querySelector('.social-post-score').textContent);
    let vote = 0;
    votes.querySelectorAll('[data-post-vote]').forEach(button => {
      button.addEventListener('click', () => {
        const value = Number(button.dataset.postVote);
        vote = vote === value ? 0 : value;
        votes.querySelector('.social-post-score').textContent = String(baseScore + vote);
        votes.querySelectorAll('[data-post-vote]').forEach(voteButton => {
          voteButton.setAttribute('aria-pressed', String(Number(voteButton.dataset.postVote) === vote));
        });
      });
    });
  });
  const itemsToggle = content.querySelector('.social-items-toggle');
  itemsToggle.addEventListener('click', () => {
    const expanded = itemsToggle.getAttribute('aria-expanded') !== 'true';
    itemsToggle.setAttribute('aria-expanded', String(expanded));
    content.querySelectorAll('[data-more-items]').forEach(item => { item.hidden = !expanded; });
    itemsToggle.textContent = expanded ? 'See less' : 'See more';
  });
  const viewButtons = [...socialTabs.querySelectorAll('[data-social-view]')];
  let viewAnimation;
  const checkIn = content.querySelector('#social-check-in');
  const collection = content.querySelector('#social-collection');
  const checkInGate = content.querySelector('.social-check-in-gate');
  const checkInSend = content.querySelector('.social-check-in-send');
  const checkInStatus = content.querySelector('.social-check-in-status');

  function syncBadgeTier(card) {
    const count = card.querySelector('.social-badge-count');
    const value = parseInt(count.textContent, 10);
    const tier = value >= 15 ? 'gold' : value >= 10 ? 'silver' : value >= 5 ? 'bronze' : 'standard';
    const label = { standard: 'Standard', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' }[tier];
    card.dataset.tier = tier;
    count.setAttribute('aria-label', `Your count: ${value} ${value === 1 ? 'time' : 'times'}. ${label} tier`);
    card.title = `${label} · ${value}x`;
  }
  collection.querySelectorAll('.social-badge-card').forEach(syncBadgeTier);

  checkInSend.addEventListener('click', async () => {
    if (checkInSend.disabled) return;
    checkInSend.disabled = true;
    const cards = [...collection.querySelectorAll('.social-badge-card')];
    const card = cards[Math.floor(Math.random() * cards.length)];
    const count = card.querySelector('.social-badge-count');
    const nextCount = parseInt(count.textContent, 10) + 1;
    count.textContent = `${nextCount}x`;
    syncBadgeTier(card);
    const reward = document.createElement('div');
    reward.className = 'social-check-in-reward';
    reward.setAttribute('aria-hidden', 'true');
    const flipper = document.createElement('div');
    flipper.className = 'social-reward-flipper';
    const face = card.cloneNode(true);
    face.classList.add('social-reward-front');
    const back = document.createElement('div');
    back.className = 'social-reward-back';
    const backLabel = document.createElement('span');
    backLabel.textContent = "TODAY'S CHECK-IN";
    const backMark = document.createElement('strong');
    backMark.textContent = '?';
    back.append(backLabel, backMark);
    flipper.append(back, face);
    reward.append(flipper);
    const gateBounds = checkInGate.getBoundingClientRect();
    const width = Math.min(240, gateBounds.width - 64);
    const height = Math.min(330, gateBounds.height - 48);
    reward.style.width = `${width}px`;
    reward.style.height = `${height}px`;
    const startX = gateBounds.left + (gateBounds.width - width) / 2;
    const startY = gateBounds.top + (gateBounds.height - height) / 2;
    reward.style.left = `${startX}px`;
    reward.style.top = `${startY}px`;
    document.body.append(reward);
    checkInSend.closest('.social-check-in-intro').hidden = true;
    checkIn.dataset.revealPhase = 'opening';
    viewButtons.forEach(button => { button.disabled = true; });
    const bottomNav = document.querySelector('.bottom-nav');
    bottomNav.inert = true;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = async (element, frames, options) => {
      if (!reducedMotion) await element.animate(frames, options).finished.catch(() => {});
    };
    try {
      await animate(reward, [
        { opacity: 0, transform: 'translateY(30px) scale(.85) rotate(-5deg)' },
        { opacity: 1, transform: 'translateY(0) scale(1) rotate(0)' },
      ], { duration: 450, easing: 'cubic-bezier(.2, 0, 0, 1)' });
      await animate(reward, [
        { transform: 'rotate(0)' }, { transform: 'rotate(-3deg)' },
        { transform: 'rotate(3deg)' }, { transform: 'rotate(0)' },
      ], { duration: 350, easing: 'ease-in-out' });
      await animate(flipper, [
        { transform: 'rotateY(0)' },
        { transform: 'rotateY(180deg)' },
      ], { duration: 800, easing: 'cubic-bezier(.45, 0, .2, 1)' });
      flipper.style.transform = 'rotateY(180deg)';
      checkIn.dataset.revealPhase = 'revealed';
      checkInStatus.textContent = `${card.querySelector('h3').textContent} earned!`;
      await animate(reward, [{ transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 1000, easing: 'ease-out' });

      // Reveal the destination while keeping user scrolling locked until landing.
      card.style.opacity = '0';
      content.classList.add('is-revealing');
      checkIn.classList.remove('is-locked');
      checkInGate.hidden = true;
      const contentBounds = content.getBoundingClientRect();
      const headerHeight = content.querySelector('.social-header').getBoundingClientRect().height;
      const cardBounds = card.getBoundingClientRect();
      content.scrollTop += cardBounds.top - contentBounds.top - headerHeight - (contentBounds.height - headerHeight - cardBounds.height) / 2;
      const target = card.getBoundingClientRect();
      checkIn.dataset.revealPhase = 'placing';
      await animate(collection, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
      reward.style.transformOrigin = 'top left';
      await animate(reward, [
        { transform: 'translate(0, 0) scale(1)' },
        { transform: `translate(${target.left - startX}px, ${target.top - startY}px) scale(${target.width / width}, ${target.height / height})` },
      ], { duration: 900, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    } finally {
      reward.remove();
      card.style.removeProperty('opacity');
      checkIn.classList.remove('is-locked');
      content.classList.remove('is-revealing');
      checkIn.dataset.revealPhase = 'complete';
      checkInGate.hidden = true;
      collection.inert = false;
      bottomNav.inert = false;
      viewButtons.forEach(button => { button.disabled = false; });
      card.querySelector('h3').setAttribute('tabindex', '-1');
      card.querySelector('h3').focus({ preventScroll: true });
    }
  });

  const scrollLocked = () => !checkIn.hidden && (checkIn.classList.contains('is-locked') || content.classList.contains('is-revealing'));
  content.addEventListener('wheel', event => { if (scrollLocked()) event.preventDefault(); }, { passive: false });
  content.addEventListener('touchmove', event => { if (scrollLocked()) event.preventDefault(); }, { passive: false });

  function syncSocialIndicator() {
    if (content.hidden) return;
    const label = socialTabs.querySelector('[aria-pressed="true"] span');
    const bounds = label.getBoundingClientRect();
    socialTabs.style.setProperty('--indicator-x', `${bounds.left - socialTabs.getBoundingClientRect().left}px`);
    socialTabs.style.setProperty('--indicator-width', `${bounds.width}px`);
  }
  viewButtons.forEach(button => button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    socialTabs.classList.add('is-switching');
    viewAnimation?.cancel();
    viewButtons.forEach(tab => {
      const active = tab === button;
      tab.setAttribute('aria-pressed', String(active));
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    });
    syncSocialIndicator();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      const direction = button.dataset.socialView === 'happening' ? 1 : -1;
      viewAnimation = panel.animate([
        { opacity: .6, transform: `translateX(${direction * 24}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 240, easing: 'cubic-bezier(.2, 0, 0, 1)' });
    }
  }));
  new ResizeObserver(syncSocialIndicator).observe(socialTabs);
  new MutationObserver(() => {
    if (!content.hidden) {
      socialTabs.classList.remove('is-switching');
      syncSocialIndicator();
    }
  }).observe(content, { attributes: true, attributeFilter: ['hidden'] });
  document.fonts.ready.then(syncSocialIndicator);
  const feedbackForm = document.querySelector('#social-feedback-form');
  const feedback = document.querySelector('#social-feedback');
  const feedbackStatus = document.querySelector('.social-feedback-status');
  const feedbackToggle = document.querySelector('.sidebar-feedback-toggle');
  const feedbackDialog = document.querySelector('#social-feedback-dialog');
  const feedbackSend = document.querySelector('.social-feedback-send');
  let openingFeedback = false;
  let closingFeedback = false;
  let feedbackReturnFocus;
  const feedbackKey = 'nutrition-social-feedback-v1';

  function readSaved(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  feedback.value = readSaved(feedbackKey) || '';
  feedbackSend.disabled = !feedback.value.trim();

  feedbackToggle.addEventListener('click', async () => {
    if (openingFeedback || feedbackDialog.open || closingFeedback) return;
    openingFeedback = true;
    await closeSidebar();
    feedbackReturnFocus = document.activeElement;
    feedbackStatus.textContent = '';
    feedbackDialog.showModal();
    feedbackToggle.setAttribute('aria-expanded', 'true');
    feedback.focus({ preventScroll: true });
    openingFeedback = false;
  });

  async function closeFeedback() {
    if (!feedbackDialog.open || closingFeedback) return;
    closingFeedback = true;
    feedbackDialog.classList.add('is-closing');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await Promise.all(feedbackDialog.getAnimations().map(animation => animation.finished.catch(() => {})));
    }
    feedbackDialog.close();
    feedbackDialog.classList.remove('is-closing');
    closingFeedback = false;
  }
  document.querySelector('.social-feedback-close').addEventListener('click', closeFeedback);
  feedbackDialog.addEventListener('cancel', event => { event.preventDefault(); closeFeedback(); });
  feedbackDialog.addEventListener('close', () => {
    feedbackToggle.setAttribute('aria-expanded', 'false');
    feedbackReturnFocus?.focus({ preventScroll: true });
  });

  feedbackForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!feedback.value.trim()) {
      feedback.setCustomValidity('Write your idea first.');
      feedback.reportValidity();
      return;
    }
    try {
      localStorage.setItem(feedbackKey, feedback.value.trim());
      feedbackStatus.textContent = 'Feedback saved on this device. This demo doesn’t send it to Dining Commons.';
    } catch {
      feedbackStatus.textContent = 'Your idea couldn’t be saved. Storage is unavailable in this browser.';
    }
  });
  feedback.addEventListener('input', () => {
    feedback.setCustomValidity('');
    feedbackStatus.textContent = '';
    feedbackSend.disabled = !feedback.value.trim();
  });
})();
