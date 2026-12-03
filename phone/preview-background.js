const backgroundToggle = document.querySelector('.preview-background-toggle');
const previewThemeColor = document.querySelector('meta[name="theme-color"]');
const previewBackgroundKey = 'preview-background';

function setPreviewBackground(background) {
  document.body.dataset.previewBackground = background;
  previewThemeColor.content = getComputedStyle(document.body).getPropertyValue('--preview-background').trim();
}

try {
  if (localStorage.getItem(previewBackgroundKey) === 'black') {
    backgroundToggle.querySelector('[value="black"]').checked = true;
    setPreviewBackground('black');
  }
} catch {
  // Use the default white background when storage is unavailable.
}

backgroundToggle.addEventListener('change', (event) => {
  const background = event.target.value;
  document.body.classList.add('animate-preview-background');
  setPreviewBackground(background);
  try {
    localStorage.setItem(previewBackgroundKey, background);
  } catch {
    // Keep the selected background for the current page.
  }
});
