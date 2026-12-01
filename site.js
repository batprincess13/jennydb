(() => {
  const scenarios = [...document.querySelectorAll('.scenario-stage')];
  const tabs = [...document.querySelectorAll('.scenario-tabs button')];
  let scenarioIndex = 0;
  function showScenario(index, focus = false) {
    if (!scenarios.length) return;
    scenarioIndex = (index + scenarios.length) % scenarios.length;
    scenarios.forEach((panel, i) => {
      const active = i === scenarioIndex;
      panel.hidden = !active;
      panel.setAttribute('aria-live', active ? 'polite' : 'off');
      panel.tabIndex = active ? 0 : -1;
    });
    tabs.forEach((tab, i) => {
      const active = i === scenarioIndex;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (focus) scenarios[scenarioIndex].focus({preventScroll:true});
  }
  tabs.forEach((tab, i) => tab.addEventListener('click', () => showScenario(i)));
  scenarios.forEach((panel, i) => {
    const buttons = panel.querySelectorAll('.scenario-controls button');
    buttons[0]?.addEventListener('click', () => showScenario(i - 1, true));
    buttons[1]?.addEventListener('click', () => showScenario(i + 1, true));
  });

  // Rotate only the operational scenarios; preserve manual navigation.
  const scenarioSection = document.querySelector('#familiar');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let scenarioTimer = null;
  let scenarioHovered = false;
  let scenarioVisible = !('IntersectionObserver' in window);
  function stopScenarioRotation() {
    if (scenarioTimer !== null) clearTimeout(scenarioTimer);
    scenarioTimer = null;
  }
  function scheduleScenarioRotation() {
    stopScenarioRotation();
    if (scenarios.length < 2 || !scenarioSection || scenarioHovered ||
        scenarioSection.contains(document.activeElement) || document.hidden ||
        !scenarioVisible || reducedMotion.matches) return;
    scenarioTimer = setTimeout(() => {
      scenarioTimer = null;
      showScenario(scenarioIndex + 1);
      scheduleScenarioRotation();
    }, 12000);
  }
  if (scenarioSection && scenarios.length > 1) {
    scenarioSection.addEventListener('mouseenter', () => {
      scenarioHovered = true;
      stopScenarioRotation();
    });
    scenarioSection.addEventListener('mouseleave', () => {
      scenarioHovered = false;
      scheduleScenarioRotation();
    });
    scenarioSection.addEventListener('focusin', stopScenarioRotation);
    scenarioSection.addEventListener('focusout', () => {
      setTimeout(scheduleScenarioRotation, 0);
    });
    scenarioSection.addEventListener('click', scheduleScenarioRotation);
    document.addEventListener('visibilitychange', scheduleScenarioRotation);
    reducedMotion.addEventListener?.('change', scheduleScenarioRotation);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        scenarioVisible = entries[0].isIntersecting;
        scheduleScenarioRotation();
      }, {threshold: 0.2}).observe(scenarioSection.querySelector('.scenario-tabs') || scenarioSection);
    }
    scheduleScenarioRotation();
  }

  const cards = [...document.querySelectorAll('.testimonial-card')];
  const dots = [...document.querySelectorAll('.testimonial-dots button')];
  const arrows = [...document.querySelectorAll('.testimonial-arrows button')];
  let testimonialIndex = 0;
  function showTestimonial(index, focus = false) {
    if (!cards.length) return;
    testimonialIndex = (index + cards.length) % cards.length;
    cards.forEach((card, i) => {
      const active = i === testimonialIndex;
      card.hidden = !active;
      card.setAttribute('aria-live', active ? 'polite' : 'off');
      card.tabIndex = active ? 0 : -1;
    });
    dots.forEach((dot, i) => {
      const active = i === testimonialIndex;
      dot.classList.toggle('active', active);
      if (active) dot.setAttribute('aria-current','true'); else dot.removeAttribute('aria-current');
    });
    if (focus) cards[testimonialIndex].focus({preventScroll:true});
  }
  dots.forEach((dot, i) => dot.addEventListener('click', () => showTestimonial(i)));
  arrows[0]?.addEventListener('click', () => showTestimonial(testimonialIndex - 1, true));
  arrows[1]?.addEventListener('click', () => showTestimonial(testimonialIndex + 1, true));
})();
