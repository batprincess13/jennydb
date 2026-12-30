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

  // Rotate the operational scenarios continuously, unless hovered or tab is hidden.
  const scenarioSection = document.querySelector('#familiar');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let scenarioTimer = null;
  let scenarioHovered = false;
  function scheduleScenarioRotation() {
    if (scenarioTimer !== null) clearInterval(scenarioTimer);
    scenarioTimer = null;
    if (scenarios.length < 2 || !scenarioSection || reducedMotion.matches) return;
    scenarioTimer = setInterval(() => {
      if (!scenarioHovered && !document.hidden &&
          !scenarioSection.querySelector('.scenario-tabs:hover, .scenario-stage:not([hidden]):hover') &&
          !scenarioSection.querySelector(':focus-visible')) {
        showScenario(scenarioIndex + 1);
      }
    }, 12000);
  }
  if (scenarioSection && scenarios.length > 1) {
    scenarioSection.addEventListener('mouseover', event => {
      scenarioHovered = !!event.target.closest('.scenario-tabs, .scenario-stage');
    });
    scenarioSection.addEventListener('mouseout', event => {
      scenarioHovered = !!event.relatedTarget?.closest?.('.scenario-tabs, .scenario-stage');
    });
    scenarioSection.addEventListener('mouseleave', () => {
      scenarioHovered = false;
      scheduleScenarioRotation();
    });
    scenarioSection.addEventListener('click', scheduleScenarioRotation);
    document.addEventListener('visibilitychange', scheduleScenarioRotation);
    reducedMotion.addEventListener?.('change', scheduleScenarioRotation);
    scheduleScenarioRotation();
  }

  // Three-card, continuously looping recommendations carousel.
  const proof = document.querySelector('#proof');
  const track = proof?.querySelector('.testimonial-track');
  if (!track) return;
  const cards = [...track.querySelectorAll('.testimonial-card')];
  const dots = [...proof.querySelectorAll('.testimonial-dots button')];
  const arrows = [...proof.querySelectorAll('.testimonial-arrows button')];
  let index = 0, timer = null, moving = false;
  const count = () => Number(getComputedStyle(track).getPropertyValue('--visible').trim()) || 3;
  function render() {
    cards.forEach((card,i) => {
      const offset=(i-index+cards.length)%cards.length;
      track.appendChild(card);
      card.style.order=offset;
      card.tabIndex=offset<count()?0:-1;
      card.querySelectorAll('.testimonial-profile-link').forEach(link => {link.tabIndex=offset<count()?0:-1;});
      card.setAttribute('aria-hidden',offset<count()?'false':'true');
      card.setAttribute('aria-live','off');
    });
    dots.forEach((dot,i)=>{
      dot.classList.toggle('active',i===index);
      if(i===index) dot.setAttribute('aria-current','true'); else dot.removeAttribute('aria-current');
    });
  }
  function go(target, animate=true) {
    if(moving||!cards.length) return;
    target=(target+cards.length)%cards.length;
    if(target===index) return;
    const forward=target===(index+1)%cards.length;
    if(!animate||!forward||reducedMotion.matches||!track.animate){index=target;render();return;}
    moving=true;
    const step=cards[index].getBoundingClientRect().width+parseFloat(getComputedStyle(track).columnGap);
    const motion=track.animate([{transform:'translateX(0)'},{transform:'translateX(-'+step+'px)'}],{duration:450,easing:'ease-in-out'});
    const finish=()=>{index=target;render();moving=false;};
    motion.onfinish=finish;
    motion.oncancel=finish;
  }
  function schedule(){
    if(timer!==null) clearInterval(timer);
    timer=null;
    if(cards.length<2||reducedMotion.matches) return;
    timer=setInterval(()=>{
      if(!document.hidden&&!proof.matches(':hover')&&!proof.querySelector(':focus-visible')) go(index+1);
    },7000);
  }
  dots.forEach((dot,i)=>dot.addEventListener('click',()=>{go(i,false);schedule();}));
  arrows[0]?.addEventListener('click',()=>{go(index-1,false);schedule();});
  arrows[1]?.addEventListener('click',()=>{go(index+1);schedule();});
  proof.addEventListener('mouseleave',schedule);
  window.addEventListener('resize',render);
  document.addEventListener('visibilitychange',schedule);
  reducedMotion.addEventListener?.('change',schedule);
  render();schedule();
})();
