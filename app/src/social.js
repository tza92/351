(() => {
  const content = document.querySelector('.social-content');
  document.querySelectorAll('.social-recipe-dialog').forEach(dialog => {
    let recipeButton;
    document.querySelectorAll(`.social-recipe-toggle[aria-controls="${dialog.id}"]`).forEach(button => {
      button.addEventListener('click', () => {
        recipeButton = button;
        dialog.showModal();
        button.setAttribute('aria-expanded', 'true');
      });
    });
    dialog.addEventListener('close', () => {
      recipeButton?.setAttribute('aria-expanded', 'false');
      recipeButton?.focus({ preventScroll: true });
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
  content.querySelectorAll('.social-items-toggle').forEach(button => {
    const results = document.getElementById(button.getAttribute('aria-controls'));
    const label = button.querySelector('.social-items-label') || button;
    const moreText = label.textContent;
    button.addEventListener('click', () => {
      const expanded = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(expanded));
      results.querySelectorAll('[data-more-items]').forEach(item => { item.hidden = !expanded; });
      label.textContent = expanded ? (label === button ? 'See less' : 'Less') : moreText;
    });
  });
  const feedFilters = content.querySelectorAll('[data-social-filter]');
  const posts = [...content.querySelectorAll('[data-social-post]')];
  const filterOptions = content.querySelector('.social-filter-options');
  const repostedFilter = content.querySelector('.social-reposted-filter');
  const emptyFeed = content.querySelector('.social-feed-empty');
  let activeFilter = 'all';

  function filterPosts() {
    posts.forEach(post => {
      const matchesCategory = activeFilter === 'all' || post.dataset.socialPost === activeFilter;
      const isReposted = post.querySelector('.social-post-repost[aria-pressed="true"]');
      post.hidden = !matchesCategory || (repostedFilter.checked && !isReposted);
    });
    emptyFeed.hidden = posts.some(post => !post.hidden);
  }

  feedFilters.forEach(button => button.addEventListener('click', () => {
    activeFilter = button.dataset.socialFilter;
    feedFilters.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    filterPosts();
  }));
  repostedFilter.addEventListener('change', filterPosts);
  document.addEventListener('click', event => {
    if (filterOptions.open && !filterOptions.contains(event.target)) filterOptions.open = false;
  });
  filterOptions.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !filterOptions.open) return;
    filterOptions.open = false;
    filterOptions.querySelector('summary').focus();
  });

  const shareStatus = content.querySelector('.social-share-status');
  let shareStatusTimeout;
  function showShareStatus(message) {
    clearTimeout(shareStatusTimeout);
    shareStatus.textContent = message;
    shareStatusTimeout = setTimeout(() => { shareStatus.textContent = ''; }, 2500);
  }

  content.querySelectorAll('.social-poll-post').forEach(post => {
    const like = post.querySelector('.social-post-like');
    const repost = post.querySelector('.social-post-repost');
    const share = post.querySelector('.social-post-share');

    like.addEventListener('click', () => {
      const liked = like.getAttribute('aria-pressed') !== 'true';
      like.setAttribute('aria-pressed', String(liked));
      like.setAttribute('aria-label', `Like post, ${liked ? '1,401' : '1,400'} likes`);
    });
    repost.addEventListener('click', () => {
      const reposted = repost.getAttribute('aria-pressed') !== 'true';
      repost.setAttribute('aria-pressed', String(reposted));
      filterPosts();
      if (post.hidden) filterOptions.querySelector('summary').focus({ preventScroll: true });
    });
    share.addEventListener('click', async () => {
      const url = new URL(location.href);
      url.hash = 'social';
      url.searchParams.set('post', post.id);

      if (navigator.share) {
        try {
          await navigator.share({ title: post.querySelector('h2').textContent, url: url.href });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      try {
        await navigator.clipboard.writeText(url.href);
        showShareStatus('Post link copied');
      } catch {
        showShareStatus('Couldn’t copy the post link');
      }
    });
  });

  const linkedPost = new URLSearchParams(location.search).get('post');
  if (!content.hidden && linkedPost) {
    const post = posts.find(item => item.id === linkedPost);
    requestAnimationFrame(() => post?.scrollIntoView({ block: 'start', inline: 'nearest' }));
  }

  const collection = content.querySelector('#social-collection');
  const achievementsButton = content.querySelector('.social-achievements-button');
  const achievementsIcon = achievementsButton.querySelector('svg');
  const header = content.querySelector('.social-header');
  const checkInSend = content.querySelector('.social-check-in-send');
  const checkInStatus = content.querySelector('.social-check-in-status');

  achievementsButton.addEventListener('click', () => {
    if (achievementsButton.getAttribute('aria-disabled') === 'true') return;
    collection.showModal();
  });
  collection.addEventListener('close', () => {
    if (!content.hidden) achievementsButton.focus({ preventScroll: true });
  });
  new MutationObserver(() => {
    if (content.hidden && collection.open) collection.close();
  }).observe(content, { attributes: true, attributeFilter: ['hidden'] });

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
    if (checkInSend.getAttribute('aria-disabled') === 'true') return;
    checkInSend.setAttribute('aria-disabled', 'true');
    achievementsButton.setAttribute('aria-disabled', 'true');
    const cards = [...collection.querySelectorAll('.social-badge-card')];
    const card = cards[Math.floor(Math.random() * cards.length)];
    const count = card.querySelector('.social-badge-count');
    const nextCount = parseInt(count.textContent, 10) + 1;
    count.textContent = `${nextCount}x`;
    syncBadgeTier(card);
    const reveal = document.createElement('dialog');
    reveal.className = 'social-reward-dialog';
    reveal.setAttribute('aria-label', 'Check-in reward');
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
    const feedBounds = content.getBoundingClientRect();
    const feedTop = header.getBoundingClientRect().bottom;
    const width = Math.min(240, feedBounds.width - 32);
    const height = Math.min(330, feedBounds.bottom - feedTop - 24);
    const centerX = feedBounds.left + feedBounds.width / 2;
    const centerY = (feedTop + feedBounds.bottom) / 2;
    reward.style.width = `${width}px`;
    reward.style.height = `${height}px`;
    reward.style.left = `${centerX - width / 2}px`;
    reward.style.top = `${centerY - height / 2}px`;
    reveal.append(reward);
    content.append(reveal);
    reveal.addEventListener('close', () => {
      reveal.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    });
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = (element, frames, options) => {
      if (reveal.open) return element.animate(frames, options).finished.catch(() => {});
    };
    try {
      reveal.showModal();
      if (!reducedMotion) {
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
      }
      flipper.style.transform = 'rotateY(180deg)';
      await animate(reward, [{ opacity: 1 }, { opacity: 1 }], { duration: 1100 });

      if (reveal.open && !reducedMotion && !content.hidden) {
        reveal.classList.add('is-collecting');
        const target = achievementsIcon.getBoundingClientRect();
        const offsetX = target.left + target.width / 2 - centerX;
        const offsetY = target.top + target.height / 2 - centerY;
        const scale = target.width / height;
        await animate(reward, [
          { transform: 'translate(0, 0) scale(1)' },
          { transform: `translate(${offsetX}px, ${offsetY}px) scale(${scale})` },
        ], { duration: 620, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'forwards' });
      }
    } finally {
      if (reveal.open) reveal.close();
      reveal.remove();
      checkInSend.textContent = 'Checked in';
      achievementsButton.removeAttribute('aria-disabled');
      checkInStatus.textContent = `${card.querySelector('h3').textContent} earned!`;
    }
    if (!reducedMotion && !content.hidden) {
      achievementsIcon.animate([
        { transform: 'scale(1)' },
        { transform: 'scale(1.25)', offset: .35 },
        { transform: 'scale(1)' },
      ], { duration: 360, easing: 'ease-out' });
    }
  });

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
