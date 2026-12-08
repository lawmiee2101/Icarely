// =============================================================================
// iCarely — Splash Screen, Navbar, Smooth Scroll & Section Fades
// =============================================================================

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// -----------------------------------------------------------------------------
// 1. Navigation Menu
// -----------------------------------------------------------------------------
const navigation = document.querySelector('nav');
const menuToggle = document.getElementById('menu-toggle');
const links = document.getElementById('nav-links');
const compact = window.matchMedia('(max-width: 60rem)');

function setMenu(open) {
  if (!links || !menuToggle) return;
  links.hidden = compact.matches && !open;
  menuToggle.setAttribute('aria-expanded', String(open));
}

function syncLayout() {
  if (!menuToggle) return;
  menuToggle.hidden = !compact.matches;
  setMenu(false);
}

menuToggle?.addEventListener('click', () => setMenu(links.hidden));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && compact.matches && links && !links.hidden) {
    setMenu(false);
    menuToggle.focus();
  }
});
document.addEventListener('click', (event) => {
  if (compact.matches && navigation && !navigation.contains(event.target)) {
    setMenu(false);
  }
});
compact.addEventListener('change', syncLayout);
syncLayout();

links?.addEventListener('click', (event) => {
  if (event.target.closest('a[href]')) setMenu(false);
});

// -----------------------------------------------------------------------------
// 2. Smooth scrolling and section entrances
// -----------------------------------------------------------------------------
let lenis = null;
let scrollFrame;
let observer;
const activeFades = new Map();

function fade(element, duration, delay = 0) {
  if (reducedMotion.matches || !element.animate) return;
  const animation = element.animate(
    [{ opacity: 0 }, { opacity: getComputedStyle(element).opacity }],
    { duration, delay, easing: 'ease-out', fill: 'backwards' }
  );
  activeFades.set(element, animation);
  animation.onfinish = () => activeFades.delete(element);
}

function initSmoothScroll() {
  if (reducedMotion.matches || typeof Lenis === 'undefined') return;
  lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.95 });
  const frame = (time) => {
    lenis.raf(time);
    scrollFrame = requestAnimationFrame(frame);
  };
  scrollFrame = requestAnimationFrame(frame);
}

const revealSelector = '[data-reveal] .section-header, [data-stagger], .footer-grid';

function showImmediately(target) {
  // The Home anchor targets body. Only its hero needs to skip the entrance.
  const section = target === document.body ? document.querySelector('.hero-card') : target;
  section.querySelectorAll(revealSelector).forEach((element) => observer?.unobserve(element));
  for (const [element, animation] of activeFades) {
    if (section.contains(element)) {
      animation.cancel();
      activeFades.delete(element);
    }
  }
}

function showHashTarget() {
  const target = document.getElementById(location.hash.slice(1));
  if (target) showImmediately(target);
}

document.addEventListener('click', (event) => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById(anchor.hash.slice(1));
  if (!target) return;
  showImmediately(target);
  // Stop outstanding wheel momentum before the browser follows the fragment.
  if (lenis) lenis.scrollTo(target, { immediate: true, offset: -96 });
});
window.addEventListener('hashchange', showHashTarget);

function initAnimations() {
  if (reducedMotion.matches) return;
  const delays = [0, 150, 250];
  document.querySelectorAll('[data-hero-anim]').forEach((element, index) => {
    fade(element, 900, delays[index]);
  });
  const emblem = document.querySelector('[data-hero-card]');
  if (emblem) fade(emblem, 900);

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries) => {
      const groupCounts = new Map();
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        let delay = 0;
        if (!compact.matches && target.hasAttribute('data-stagger')) {
          const group = target.parentElement;
          const count = groupCounts.get(group) || 0;
          delay = count * 100;
          groupCounts.set(group, count + 1);
        }
        fade(target, 600, delay);
      }
    });
    document.querySelectorAll(revealSelector).forEach((element) => observer.observe(element));
  }
  showHashTarget();
}

reducedMotion.addEventListener('change', () => {
  if (!reducedMotion.matches) return;
  observer?.disconnect();
  for (const animation of activeFades.values()) animation.cancel();
  activeFades.clear();
  cancelAnimationFrame(scrollFrame);
  lenis?.destroy();
  lenis = null;
});

// -----------------------------------------------------------------------------
// 3. Splash Screen Lifecycle (coordinates with Lenis & Hero reveal)
// -----------------------------------------------------------------------------
const splash = document.getElementById('splash-screen');

if (splash && !splash.hidden) {
  let dismissed = false;
  const dismissSplash = () => {
    if (dismissed) return;
    dismissed = true;
    splash.hidden = true;
    document.body.classList.remove('splash-active');
    initSmoothScroll();
    initAnimations();
  };

  splash.addEventListener('animationend', (event) => {
    if (event.target === splash) dismissSplash();
  });

  window.setTimeout(dismissSplash, 3100);
} else {
  initSmoothScroll();
  initAnimations();
}
