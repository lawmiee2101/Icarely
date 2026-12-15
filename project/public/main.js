// =============================================================================
// iCarely — Splash Screen, Navbar, Smooth Scroll & Replayable Reveals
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
// 2. Smooth Scrolling, Per-Word Heading Reveals & Replayable Scroll Animations
// -----------------------------------------------------------------------------
let lenis = null;
let scrollFrame;
let observer;
const activeAnimations = new Map();

function cancelAnim(el) {
  const anim = activeAnimations.get(el);
  if (anim) {
    anim.cancel();
    activeAnimations.delete(el);
  }
}

function revealUp(element, duration = 620, delay = 0, distance = 18) {
  if (!element || reducedMotion.matches || !element.animate) return;
  cancelAnim(element);
  element.style.opacity = '';
  const animation = element.animate(
    [
      { opacity: 0, transform: `translate3d(0, ${distance}px, 0)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
    { duration, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
  );
  activeAnimations.set(element, animation);
  animation.onfinish = () => activeAnimations.delete(element);
}

// Wraps each word of a heading in a lightweight reveal mask (preserves <br> and <em>)
function splitWords(element) {
  if (!element) return [];
  if (element.dataset.wordsSplit === 'true') {
    return Array.from(element.querySelectorAll('.word-inner'));
  }
  element.dataset.wordsSplit = 'true';

  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent;
      if (!text || !text.trim()) return;
      const frag = document.createDocumentFragment();
      text.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          const mask = document.createElement('span');
          mask.className = 'word-mask';
          const inner = document.createElement('span');
          inner.className = 'word-inner';
          inner.textContent = part;
          mask.appendChild(inner);
          frag.appendChild(mask);
        }
      });
      node.replaceWith(frag);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      Array.from(node.childNodes).forEach(walk);
    }
  };

  walk(element);
  return Array.from(element.querySelectorAll('.word-inner'));
}

function revealWords(element, { baseDelay = 0, step = 55, duration = 640 } = {}) {
  if (!element || reducedMotion.matches || !element.animate) return;
  const words = splitWords(element);
  words.forEach((word, i) => {
    cancelAnim(word);
    word.style.opacity = '';
    const delay = baseDelay + Math.min(i * step, 420);
    const animation = word.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 105%, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
    );
    activeAnimations.set(word, animation);
    animation.onfinish = () => activeAnimations.delete(word);
  });
}

function hideElement(el) {
  cancelAnim(el);
  el.style.opacity = '0';
}

function showElement(el) {
  cancelAnim(el);
  el.style.opacity = '';
}

// Scroll-driven timeline & moving arrow for "One Unified Clinic Flow"
function initFlowTimeline() {
  const timeline = document.getElementById('flow-timeline');
  const railFill = document.getElementById('flow-rail-fill');
  const arrow = document.getElementById('flow-arrow');
  const steps = Array.from(document.querySelectorAll('[data-flow-step]'));
  if (!timeline || !railFill || !arrow || !steps.length) return;

  if (reducedMotion.matches) {
    steps.forEach((s) => s.classList.add('is-visible'));
    railFill.style.height = '100%';
    arrow.style.top = '100%';
    return;
  }

  let ticking = false;
  const updateFlow = () => {
    ticking = false;
    const rect = timeline.getBoundingClientRect();
    const triggerY = window.innerHeight * 0.58;
    const progress = Math.max(0, Math.min(1, (triggerY - rect.top) / Math.max(1, rect.height)));
    const pct = `${(progress * 100).toFixed(2)}%`;
    railFill.style.height = pct;
    arrow.style.top = pct;

    let activeIndex = -1;
    steps.forEach((step, idx) => {
      const sRect = step.getBoundingClientRect();
      const inView = sRect.top <= window.innerHeight * 0.9 && sRect.bottom >= window.innerHeight * 0.05;
      step.classList.toggle('is-visible', inView);
      if (sRect.top <= triggerY) activeIndex = idx;
    });

    steps.forEach((step, idx) => {
      step.classList.toggle('is-active', idx === activeIndex);
    });
  };

  const requestUpdate = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateFlow);
    }
  };

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate, { passive: true });
  if (lenis) lenis.on('scroll', requestUpdate);
  updateFlow();
}

function initSmoothScroll() {
  if (reducedMotion.matches || typeof Lenis === 'undefined') return;
  lenis = new Lenis({ duration: 1.05, smoothWheel: true, wheelMultiplier: 0.95 });
  const frame = (time) => {
    lenis.raf(time);
    scrollFrame = requestAnimationFrame(frame);
  };
  scrollFrame = requestAnimationFrame(frame);
}

// Headings get per-word stagger; paragraphs & blocks get smooth upward glide (zero DOM bloat)
const wordRevealSelector = [
  '[data-reveal] .section-header h2',
  '[data-reveal] .bento-copy h3',
  '[data-reveal] .metric-item h3',
].join(', ');

const blockRevealSelector = [
  '[data-reveal] .section-header p',
  '[data-reveal] [data-stagger]',
  '[data-reveal] .footer-about',
  '[data-reveal] .footer-col',
  '[data-reveal] .footer-bottom',
].join(', ');

const revealSelector = `${wordRevealSelector}, ${blockRevealSelector}`;

function ensureVisible(target) {
  const section = target === document.body ? document.querySelector('.hero-card') : target;
  if (!section) return;
  section.querySelectorAll('.word-inner').forEach(showElement);
  section.querySelectorAll(revealSelector).forEach(showElement);
  section.querySelectorAll('[data-flow-step]').forEach((step) => step.classList.add('is-visible'));
  section.querySelectorAll('.bento-item').forEach((item) => item.classList.add('is-bars-active'));
}

// Smooth navbar anchor scrolling (never leaves target texts hidden)
document.addEventListener('click', (event) => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const id = anchor.hash.slice(1);
  if (!id) return;
  const target = document.getElementById(id);
  if (!target) return;

  ensureVisible(target);
  if (lenis) {
    event.preventDefault();
    lenis.scrollTo(target, { duration: 0.9, offset: 0 });
    history.replaceState(null, '', `#${id}`);
  }
});

function initAnimations() {
  initFlowTimeline();
  if (reducedMotion.matches) return;

  // Hero animations (replayable when scrolling back to top)
  const heroCard = document.querySelector('.hero-card');
  const heroTitle = document.querySelector('.hero-copy h1');
  const heroSub = document.querySelector('.hero-copy p');
  const heroSearch = document.querySelector('.hero-search');
  const heroActions = document.querySelector('.hero-actions');

  const playHeroAnimation = () => {
    if (heroTitle) revealWords(heroTitle, { baseDelay: 0, step: 65, duration: 700 });
    if (heroSub) revealUp(heroSub, 650, 220, 16);
    if (heroSearch) revealUp(heroSearch, 680, 320, 18);
    if (heroActions) revealUp(heroActions, 680, 400, 16);
  };

  const resetHeroAnimation = () => {
    if (heroTitle) splitWords(heroTitle).forEach(hideElement);
    [heroSub, heroSearch, heroActions].forEach((el) => el && hideElement(el));
  };

  if (heroCard && 'IntersectionObserver' in window) {
    let hasLeftHero = false;
    playHeroAnimation();
    const heroObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (!entry.isIntersecting) {
          hasLeftHero = true;
          resetHeroAnimation();
        } else if (hasLeftHero) {
          hasLeftHero = false;
          playHeroAnimation();
        }
      },
      { threshold: 0.05 }
    );
    heroObserver.observe(heroCard);
  } else if (heroTitle) {
    playHeroAnimation();
  } else {
    // Subpage hero elements (doctors / book / login)
    document.querySelectorAll('[data-hero-anim]').forEach((element, index) => {
      if (element.matches('h1')) {
        revealWords(element, { baseDelay: 0, step: 60, duration: 680 });
      } else {
        revealUp(element, 640, index * 110, 16);
      }
    });
  }

  // Replayable scroll reveals for all sections
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        const sectionCounts = new Map();
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) {
            if (target.classList.contains('bento-item')) {
              target.classList.add('is-bars-active');
            }
            if (target.matches(wordRevealSelector)) {
              revealWords(target, { baseDelay: 0, step: 45, duration: 600 });
            } else {
              const section = target.closest('[data-reveal]') || target.parentElement;
              const idx = sectionCounts.get(section) || 0;
              sectionCounts.set(section, idx + 1);
              revealUp(target, 600, Math.min(idx * 70, 280), 16);
            }
          } else {
            if (target.classList.contains('bento-item')) {
              target.classList.remove('is-bars-active');
            }
            if (target.matches(wordRevealSelector)) {
              splitWords(target).forEach(hideElement);
            } else {
              hideElement(target);
            }
          }
        }
      },
      { threshold: 0.06 }
    );

    document.querySelectorAll(revealSelector).forEach((element) => observer.observe(element));
  }
}

reducedMotion.addEventListener('change', () => {
  if (!reducedMotion.matches) return;
  observer?.disconnect();
  for (const [el, anim] of activeAnimations) {
    anim.cancel();
    el.style.opacity = '';
  }
  activeAnimations.clear();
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
