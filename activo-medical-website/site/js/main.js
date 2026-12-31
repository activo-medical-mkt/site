// Site root (the folder above js/), so pages in subfolders build the same asset URLs.
const SITE_ROOT = new URL('../', document.currentScript.src);
const asset = (path) => new URL(path, SITE_ROOT).href;
// English pages (/en/) set <html lang="en">. tr() picks the text for the page's language.
const EN = document.documentElement.lang.startsWith('en');
const tr = (es, en) => (EN ? en : es);

const menu = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.preview-nav');

// Sticky header: the announcement scrolls away (its height is the negative sticky top) and the
// header row's height sets the anchor offset. A shadow appears once the row is pinned.
const masthead = document.querySelector('.masthead');
const announcement = masthead.querySelector('.announcement');
const headerRow = masthead.querySelector('.header-inner');
const sizeHeader = () => {
  document.documentElement.style.setProperty('--announcement-h', `${announcement.offsetHeight}px`);
  document.documentElement.style.setProperty('--header-h', `${headerRow.offsetHeight}px`);
};
const markStuck = () => masthead.classList.toggle('is-stuck', window.scrollY > announcement.offsetHeight);
new ResizeObserver(sizeHeader).observe(masthead);
sizeHeader();
window.addEventListener('scroll', markStuck, { passive: true });
markStuck();

menu.addEventListener('click', () => {
  const expanded = menu.getAttribute('aria-expanded') === 'true';
  // The phone menu fills the screen below the header row.
  if (!expanded) document.documentElement.style.setProperty('--nav-top', `${Math.round(headerRow.getBoundingClientRect().bottom)}px`);
  menu.setAttribute('aria-expanded', String(!expanded));
});
// Closing the menu brings it back to its main screen.
new MutationObserver(() => {
  if (menu.getAttribute('aria-expanded') !== 'true') {
    navigation.querySelectorAll('.nav-group-toggle[aria-expanded="true"]').forEach((toggle) => toggle.setAttribute('aria-expanded', 'false'));
  }
}).observe(menu, { attributes: true, attributeFilter: ['aria-expanded'] });

document.querySelector('.masthead').addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    menu.setAttribute('aria-expanded', 'false');
    menu.focus();
  }
});

navigation.addEventListener('click', (event) => {
  if (event.target.closest('a, [data-lead-practice]')) menu.setAttribute('aria-expanded', 'false');
});

// Above this width the header shows the full nav (and the "Servicios" mega menu) instead of the hamburger.
const desktopNav = window.matchMedia('(min-width: 768px)');
// Motion is on unless the visitor asked the system for less of it.
const siteMotion = window.matchMedia('(prefers-reduced-motion: no-preference)');

// Blog images live full size in the CMS bucket (R2, up to 2560px). On the live domain, Cloudflare
// Image Transformations serves them at the width each card needs, as AVIF or WebP. The post hero is
// up to 1100px wide, so retina screens need the 1600 and 2000 copies to stay sharp. Anywhere else
// (local, previews) the original stays. If a resized copy ever fails to load, the image falls
// back to its original src. blog.js and blog-post.js use window.activoCmsSrcset for the cards they build.
const CMS_MEDIA = /^https:\/\/pub-[a-f0-9]+\.r2\.dev\/cms\/media\//;
const resizeCmsImages = /(^|\.)activomedical\.com$/.test(location.hostname);
window.activoCmsSrcset = (url) => (resizeCmsImages && CMS_MEDIA.test(url || '')
  ? [400, 800, 1200, 1600, 2000].map((width) => `/cdn-cgi/image/width=${width},quality=80,format=auto,fit=scale-down/${url} ${width}w`).join(', ')
  : '');
if (resizeCmsImages) {
  document.addEventListener('error', (event) => {
    const img = event.target;
    if (img.tagName === 'IMG' && img.srcset.includes('/cdn-cgi/image/')) img.removeAttribute('srcset');
  }, true);
  // Article cards written into the HTML (lazy, so none has started loading yet).
  document.querySelectorAll('img[src*=".r2.dev/cms/media/"]:not([srcset])').forEach((img) => {
    img.sizes = '(max-width: 767px) calc(100vw - 2rem), 30vw';
    img.srcset = window.activoCmsSrcset(img.getAttribute('src'));
  });
}

// Header dropdowns ("Ubicaciones"): click to toggle, close on outside click, focus leaving or Escape.
document.querySelectorAll('.nav-group').forEach((group) => {
  const toggle = group.querySelector('.nav-group-toggle');
  const setOpen = (open) => toggle.setAttribute('aria-expanded', String(open));
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  // Phone menu: each mega menu is its own screen, with a button back to the main one.
  const mega = group.querySelector('.nav-mega');
  if (mega) {
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'nav-back';
    back.textContent = toggle.textContent.trim();
    back.setAttribute('aria-label', tr(`Volver al menú (${back.textContent})`, `Back to menu (${back.textContent})`));
    back.addEventListener('click', () => { setOpen(false); toggle.focus({ preventScroll: true }); });
    mega.prepend(back);
  }
  // A link to a section of this same page leaves the page in place, so close the menu here too.
  group.addEventListener('click', (event) => { if (event.target.closest('a, [data-lead-practice]')) setOpen(false); });
  group.addEventListener('focusout', (event) => { if (!group.contains(event.relatedTarget)) setOpen(false); });
  document.addEventListener('click', (event) => { if (!group.contains(event.target)) setOpen(false); });
  group.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      event.stopPropagation();
      setOpen(false);
      toggle.focus();
    }
  });
  group.querySelectorAll('a').forEach((link) => {
    const url = new URL(link.href);
    if (!url.hash && url.origin === location.origin && url.pathname === location.pathname) link.setAttribute('aria-current', 'page');
  });
});

// "Ubicaciones" country tabs. México has its own panel; the other countries share one, so picking
// one of them writes its two cities (and any others) into that panel. Arrow keys, Home and End move between tabs.
document.querySelectorAll('.nav-places-tabs').forEach((tablist) => {
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panels = [...new Set(tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls'))))];
  const select = (tab) => {
    tabs.forEach((other) => {
      other.setAttribute('aria-selected', String(other === tab));
      other.tabIndex = other === tab ? 0 : -1;
    });
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    panels.forEach((other) => { other.hidden = other !== panel; });
    panel.setAttribute('aria-labelledby', tab.id);
    if (tab.dataset.cities) {
      const cities = tab.dataset.cities.split('|');
      panel.querySelectorAll('[data-places-city]').forEach((name, index) => { name.textContent = cities[index]; });
      const more = panel.querySelector('[data-places-more]');
      more.querySelector('span').textContent = tab.dataset.more;
      more.hidden = !tab.dataset.more;
    }
    // The new country's cities slide in one block after another (also between two
    // countries that share a panel, where only the text changes).
    if (siteMotion.matches && typeof panel.animate === 'function') {
      [...panel.querySelectorAll('.nav-places-city, .nav-places-where')].filter((child) => !child.hidden).forEach((child, order) => {
        child.animate([
          { opacity: 0, transform: 'translateY(1.25rem)' },
          { opacity: 1, transform: 'none' },
        ], { duration: 850, delay: order * 120, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
      });
    }
  };
  tabs.forEach((tab) => tab.addEventListener('click', () => select(tab)));
  tablist.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    select(tab);
    tab.focus({ preventScroll: true });
    // Bring the tab into view inside the row (scrollIntoView would also move the page).
    const row = tablist.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    if (box.left < row.left + 48) tablist.scrollLeft -= row.left + 48 - box.left;
    else if (box.right > row.right - 48) tablist.scrollLeft += box.right - (row.right - 48);
  });

  // The row of tabs scrolls sideways: arrows at the ends (shown while there is more to see) and the mouse wheel.
  const arrows = tablist.parentElement.querySelectorAll('.nav-places-scroll');
  const updateArrows = () => {
    const max = tablist.scrollWidth - tablist.clientWidth;
    arrows.forEach((arrow) => {
      arrow.hidden = arrow.dataset.dir === '-1' ? tablist.scrollLeft <= 1 : tablist.scrollLeft >= max - 1;
    });
  };
  arrows.forEach((arrow) => arrow.addEventListener('click', () => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    tablist.scrollBy({ left: Number(arrow.dataset.dir) * tablist.clientWidth * .7, behavior: motion });
  }));
  tablist.addEventListener('scroll', updateArrows, { passive: true });
  tablist.addEventListener('wheel', (event) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || tablist.scrollWidth <= tablist.clientWidth) return;
    event.preventDefault();
    tablist.scrollLeft += event.deltaY;
  }, { passive: false });
  new ResizeObserver(updateArrows).observe(tablist);
});

const form = document.querySelector('.hero-form');
const input = document.getElementById('hero-practice');
const status = document.querySelector('.form-status');
const listbox = document.getElementById('practice-options');

// Suggestions for the practice field. Text after "|" is extra search words, not shown.
const PRACTICE_GROUPS_EN = [
  ['Private practice', [
    'Primary care|general practitioner family medicine', 'Internal medicine|internist',
    'Pediatrics|pediatrician children', 'OB/GYN|obstetrics gynecology pregnancy',
    'General surgery|surgeon', 'Plastic and cosmetic surgery|plastic surgeon',
    'Bariatric surgery|weight loss gastric sleeve bypass', 'Orthopedics|orthopedic surgeon sports',
    'Spine surgery|back neck', 'Sports medicine',
    'Cardiology|cardiologist heart', 'Vascular surgery|varicose veins',
    'Neurology|neurologist', 'Neurosurgery|neurosurgeon', 'Ophthalmology|ophthalmologist eye cataract lasik',
    'ENT|otolaryngology ear nose throat', 'Dermatology|dermatologist skin',
    'Urology|urologist', 'Gastroenterology|gastroenterologist', 'Colorectal surgery|proctology',
    'Endocrinology|endocrinologist diabetes thyroid', 'Nephrology|nephrologist kidney',
    'Pulmonology|pulmonologist lung', 'Oncology|oncologist cancer', 'Hematology|hematologist',
    'Rheumatology|rheumatologist', 'Allergy and immunology|allergist',
    'Infectious disease', 'Geriatrics|elderly',
    'Pain management|anesthesiology', 'Oral and maxillofacial surgery',
    'Fertility and reproductive medicine|ivf', 'Aesthetic medicine|botox fillers',
    'Regenerative medicine|stem cells', 'Physical medicine and rehabilitation|physiatry',
    'Psychiatry|psychiatrist', 'Psychology|psychologist therapy', 'Nutrition|dietitian',
    'Physical therapy|physiotherapy', 'General dentistry|dentist', 'Orthodontics|orthodontist braces',
    'Endodontics|endodontist root canal', 'Periodontics|periodontist', 'Dental implants|implantologist',
    'Pediatric dentistry|kids dentist', 'Prosthodontics|dentures crowns',
    'Optometry|optometrist glasses', 'Audiology|audiologist hearing', 'Podiatry|podiatrist foot',
    'Chiropractic|chiropractor',
  ]],
  ['Clinics and centers', [
    'Dental clinic|dentist', 'Plastic surgery clinic', 'Med spa|aesthetic clinic',
    'Fertility clinic|ivf', 'Eye clinic|ophthalmology', 'Orthopedic clinic',
    'Bariatric clinic|weight loss', 'Dermatology clinic|skin', 'Physical therapy and rehab clinic',
    'Nutrition clinic', 'Mental health clinic|psychology psychiatry', 'Primary care clinic',
    'Cancer center|oncology', 'Hospital', 'Medical tower or center', 'Multispecialty medical group',
    'Clinical laboratory|lab', 'Imaging center|x-ray mri ultrasound',
    'Medical tourism facilitator|broker', 'Urgent care',
  ]],
];
const PRACTICE_GROUPS = EN ? PRACTICE_GROUPS_EN : [
  ['Práctica individual', [
    'Medicina general|medico general', 'Medicina familiar', 'Medicina interna|internista',
    'Pediatría|pediatra niños', 'Ginecología y obstetricia|ginecologo obstetra embarazo',
    'Cirugía general|cirujano', 'Cirugía plástica y estética|cirujano plastico',
    'Cirugía bariátrica|obesidad manga gastrica bypass', 'Ortopedia y traumatología|ortopedista traumatologo',
    'Cirugía de columna|columna espalda', 'Medicina del deporte|deportiva',
    'Cardiología|cardiologo corazon', 'Angiología y cirugía vascular|varices venas',
    'Neurología|neurologo', 'Neurocirugía|neurocirujano', 'Oftalmología|oftalmologo ojos vista',
    'Otorrinolaringología|otorrino oido nariz garganta', 'Dermatología|dermatologo piel',
    'Urología|urologo', 'Gastroenterología|gastroenterologo', 'Coloproctología|proctologo',
    'Endocrinología|endocrinologo diabetes tiroides', 'Nefrología|nefrologo riñon',
    'Neumología|neumologo pulmon', 'Oncología|oncologo cancer', 'Hematología|hematologo',
    'Reumatología|reumatologo', 'Alergología e inmunología|alergologo',
    'Infectología|infectologo', 'Geriatría|geriatra adulto mayor',
    'Anestesiología y clínica del dolor|dolor', 'Cirugía maxilofacial',
    'Biología de la reproducción|fertilidad', 'Medicina estética|estetica botox',
    'Medicina regenerativa|celulas madre', 'Medicina de rehabilitación|fisiatra',
    'Psiquiatría|psiquiatra', 'Psicología|psicologo terapia', 'Nutrición|nutriologo nutricionista',
    'Fisioterapia|fisioterapeuta', 'Odontología general|dentista', 'Ortodoncia|ortodoncista brackets',
    'Endodoncia|endodoncista', 'Periodoncia|periodoncista', 'Implantología dental|implantes',
    'Odontopediatría|dentista niños', 'Rehabilitación oral y prostodoncia|protesis',
    'Optometría|optometrista lentes', 'Audiología|audiologo', 'Podología|podologo pies',
    'Quiropráctica|quiropractico',
  ]],
  ['Clínicas y centros', [
    'Clínica dental|dentista', 'Clínica de cirugía plástica', 'Clínica de medicina estética|med spa',
    'Clínica de fertilidad|reproduccion', 'Clínica oftalmológica|ojos', 'Clínica de ortopedia',
    'Clínica bariátrica|obesidad', 'Clínica dermatológica|piel', 'Clínica de fisioterapia y rehabilitación',
    'Clínica de nutrición', 'Clínica de salud mental|psicologia psiquiatria', 'Clínica de medicina general',
    'Centro oncológico|cancer', 'Hospital', 'Torre o centro médico', 'Grupo médico multidisciplinario',
    'Laboratorio clínico|analisis', 'Centro de imagenología|rayos x resonancia ultrasonido',
  ]],
];

const fold = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Specialty combobox: type to filter the list, or keep your own text if it's not there.
// Used by the hero form and the contact form. `onChange` runs whenever the value changes.
function setUpPracticePicker(input, listbox, onChange = () => {}, onPick = () => {}) {
  const practices = [];
  PRACTICE_GROUPS.forEach(([groupName, entries], groupIndex) => {
    const group = document.createElement('div');
    group.className = 'practice-group';
    group.setAttribute('role', 'group');
    const label = document.createElement('p');
    label.className = 'practice-group-label';
    label.id = `${listbox.id}-group-${groupIndex}`;
    label.textContent = groupName;
    group.setAttribute('aria-labelledby', label.id);
    group.append(label);
    entries.forEach((entry, index) => {
      const [name, extra = ''] = entry.split('|');
      const option = document.createElement('div');
      option.className = 'practice-option';
      option.id = `${listbox.id}-${groupIndex}-${index}`;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.textContent = name;
      group.append(option);
      practices.push({ name, option, terms: fold(`${name} ${extra}`) });
    });
    listbox.append(group);
  });
  const emptyNote = document.createElement('p');
  emptyNote.className = 'practice-empty';
  emptyNote.textContent = tr('No está en la lista, pero puedes continuar con lo que escribiste.', "It's not on the list, but you can keep what you typed.");
  listbox.append(emptyNote);

  let visible = [];
  let active = -1;

  const setActive = (index) => {
    visible[active]?.option.classList.remove('is-active');
    active = index;
    const current = visible[active];
    if (current) {
      current.option.classList.add('is-active');
      current.option.scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', current.option.id);
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  // showAll: open on the whole list whatever the field says (used by the popup title).
  const openList = (showAll) => {
    const query = showAll === true ? '' : fold(input.value);
    const exact = practices.find((item) => fold(item.name) === fold(input.value));
    // After a pick, show the whole list again so people can change their mind.
    const words = query.split(/\s+/);
    visible = practices.filter((item) => exact || !query || words.every((word) => item.terms.includes(word)));
    practices.forEach((item) => {
      item.option.hidden = !visible.includes(item);
      item.option.setAttribute('aria-selected', String(item === exact));
    });
    listbox.querySelectorAll('.practice-group').forEach((group) => {
      group.hidden = !group.querySelector('.practice-option:not([hidden])');
    });
    emptyNote.hidden = visible.length > 0;
    setActive(-1);
    listbox.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    fitList();
  };

  // Phones: the keyboard covers the bottom half, so on focus the page slides the field up under the header and the
  // list takes only the room left between the field and the keyboard (visualViewport), scrolling inside itself.
  const phone = window.matchMedia('(max-width: 767px)');
  const fitList = () => {
    if (listbox.hidden || !phone.matches) { listbox.style.maxHeight = ''; return; }
    const view = window.visualViewport;
    const bottom = view ? view.offsetTop + view.height : window.innerHeight;
    listbox.style.maxHeight = `${Math.max(150, bottom - listbox.getBoundingClientRect().top - 12)}px`;
  };
  const liftField = () => {
    if (!phone.matches || input.closest('dialog')) return;
    const header = document.querySelector('.masthead');
    const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    // Measure the whole search box (its border sits above the input), with clear room under the header.
    const box = input.closest('.hero-form, .practice-field') || input;
    const gap = box.getBoundingClientRect().top - headerBottom - 20;
    if (Math.abs(gap) > 8) window.scrollBy({ top: gap, behavior: 'smooth' });
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fitList);
    window.visualViewport.addEventListener('scroll', fitList);
  }
  window.addEventListener('scroll', fitList, { passive: true });

  const closeList = () => {
    setActive(-1);
    listbox.hidden = true;
    listbox.style.maxHeight = '';
    input.setAttribute('aria-expanded', 'false');
  };

  const choose = (item) => {
    input.value = item.name;
    input.setCustomValidity('');
    onChange();
    closeList();
    onPick(item.name);
  };

  input.addEventListener('focus', () => {
    openList();
    liftField();
    setTimeout(liftField, 350); // again once the keyboard is up (iOS scrolls the page itself as it opens)
  });
  input.addEventListener('click', () => { if (listbox.hidden) openList(); });
  input.addEventListener('blur', closeList);
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    onChange();
    openList();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (listbox.hidden) openList();
      if (!visible.length) return;
      const last = visible.length - 1;
      if (event.key === 'ArrowDown') setActive(active >= last ? 0 : active + 1);
      else setActive(active <= 0 ? last : active - 1);
    } else if (event.key === 'Enter' && !listbox.hidden && visible[active]) {
      event.preventDefault();
      choose(visible[active]);
    } else if (event.key === 'Escape' && !listbox.hidden) {
      event.preventDefault();
      closeList();
    }
  });
  // Keep focus in the field on mouse down so blur doesn't close the list before the pick lands.
  listbox.addEventListener('mousedown', (event) => event.preventDefault());
  listbox.addEventListener('click', (event) => {
    const option = event.target.closest('.practice-option');
    const item = practices.find((entry) => entry.option === option);
    if (item) choose(item);
  });

  return { open: () => openList(true), close: closeList };
}

// Typed placeholder: a layer over the empty field types the placeholder in, letter by letter,
// then a caret keeps blinking after it (the real placeholder stays for screen readers, made
// transparent); it hides on focus or once there's text. start(step) decides when typing begins.
function typePlaceholder(form, input, start) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const text = input.placeholder;
  const typing = document.createElement('span');
  typing.className = 'hero-typing';
  typing.setAttribute('aria-hidden', 'true');
  const typed = document.createElement('span');
  const caret = document.createElement('span');
  caret.className = 'hero-typing-caret';
  typing.append(typed, caret);
  form.append(typing);
  form.classList.add('has-typing');
  const place = () => {
    typing.style.left = `${input.offsetLeft}px`;
    typing.style.top = `${input.offsetTop}px`;
    typing.style.width = `${input.offsetWidth}px`;
    typing.style.height = `${input.offsetHeight}px`;
  };
  const sync = () => { typing.hidden = document.activeElement === input || input.value !== ''; };
  place();
  sync();
  new ResizeObserver(place).observe(form);
  ['focus', 'blur', 'input'].forEach((type) => input.addEventListener(type, sync));
  let shown = 0;
  const step = () => {
    typed.textContent = text.slice(0, ++shown);
    if (shown < text.length) setTimeout(step, 45 + Math.random() * 45);
    else typing.classList.add('is-done');
  };
  start(step);
}

if (form) {
  const heroPractice = setUpPracticePicker(input, listbox, () => { status.textContent = ''; });

  // Placeholder types itself in, letter by letter, then a caret keeps blinking after it.
  typePlaceholder(form, input, (step) => setTimeout(step, 1100)); // after the form has risen into place

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    heroPractice.close();
    const practice = input.value.trim();
    if (!practice) {
      input.setCustomValidity(tr('Elige o escribe tu especialidad o tipo de clínica.', 'Pick or type your specialty or type of clinic.'));
      input.reportValidity();
      return;
    }
    openLeadDialog(practice);
    track('strategy_step_1_complete', { form_origin: 'hero' });
  });
}

// "¿Cuál es la tuya?" under the specialties: same picker and lead dialog as the hero field.
document.querySelectorAll('.specialty-search').forEach((searchForm) => {
  const field = searchForm.querySelector('input');
  const picker = setUpPracticePicker(field, searchForm.querySelector('.practice-options'));
  typePlaceholder(searchForm, field, (step) => {
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      setTimeout(step, 300);
    }, { threshold: 1 });
    seen.observe(searchForm);
  });
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    picker.close();
    const practice = field.value.trim();
    if (!practice) { field.focus(); picker.open(); return; }
    openLeadDialog(practice, { from: field, origin: 'specialties' });
    track('strategy_step_1_complete', { form_origin: 'specialties' });
  });
});

// Phone field with a country picker (flag + dialing code). Flags: flagcdn.com (public domain),
// self-hosted in images/banderas/. "digits" is the national number length, used to check the input.
const PHONE_COUNTRIES = [
  ['mx', 'México', '+52', 10, '664 123 4567'],
  ['us', 'Estados Unidos', '+1', 10, '(619) 555 0123'],
  ['es', 'España', '+34', 9, '612 34 56 78'],
  ['ar', 'Argentina', '+54', 10, '11 2345 6789'],
  ['bo', 'Bolivia', '+591', 8, '7123 4567'],
  ['cl', 'Chile', '+56', 9, '9 6123 4567'],
  ['co', 'Colombia', '+57', 10, '301 234 5678'],
  ['cr', 'Costa Rica', '+506', 8, '8312 3456'],
  ['cu', 'Cuba', '+53', 8, '5 123 4567'],
  ['ec', 'Ecuador', '+593', 9, '99 123 4567'],
  ['sv', 'El Salvador', '+503', 8, '7012 3456'],
  ['gt', 'Guatemala', '+502', 8, '5123 4567'],
  ['hn', 'Honduras', '+504', 8, '9123 4567'],
  ['ni', 'Nicaragua', '+505', 8, '8123 4567'],
  ['pa', 'Panamá', '+507', 8, '6123 4567'],
  ['py', 'Paraguay', '+595', 9, '961 456 789'],
  ['pe', 'Perú', '+51', 9, '912 345 678'],
  ['pr', 'Puerto Rico', '+1', 10, '787 234 5678'],
  ['do', 'República Dominicana', '+1', 10, '809 234 5678'],
  ['uy', 'Uruguay', '+598', 8, '94 231 234'],
  ['ve', 'Venezuela', '+58', 10, '412 123 4567'],
].map(([code, name, dial, digits, example]) => ({ code, name, dial, digits, example }));
if (EN) {
  const regionName = new Intl.DisplayNames(['en'], { type: 'region' });
  PHONE_COUNTRIES.forEach((country) => { country.name = regionName.of(country.code.toUpperCase()); });
  PHONE_COUNTRIES.unshift(...PHONE_COUNTRIES.splice(PHONE_COUNTRIES.findIndex((country) => country.code === 'us'), 1));
}

const foldText = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function setUpPhoneField(group) {
  const button = group.querySelector('.phone-country');
  const flag = button.querySelector('img');
  const dialText = button.querySelector('.phone-dial');
  const list = group.querySelector('.phone-country-options');
  const field = group.querySelector('.phone-field');
  const input = group.querySelector('input[type="tel"]');
  const dialInput = group.querySelector('input[name="lada"]');
  const container = group.closest('dialog');
  let current = PHONE_COUNTRIES[0];
  let active = -1;
  let typed = '';
  let typedTimer;

  const options = PHONE_COUNTRIES.map((country, index) => {
    const option = document.createElement('li');
    option.id = `${list.id}-${country.code}`;
    option.setAttribute('role', 'option');
    option.dataset.index = index;
    const img = document.createElement('img');
    Object.assign(img, { src: asset(`images/banderas/${country.code}.webp`), alt: '', width: 20, height: 14, loading: 'lazy' });
    const name = document.createElement('span');
    name.className = 'phone-option-name';
    name.textContent = country.name;
    const dial = document.createElement('span');
    dial.className = 'phone-option-dial';
    dial.textContent = country.dial;
    option.append(img, name, dial);
    list.append(option);
    return option;
  });

  const mark = (index) => {
    options[active]?.classList.remove('is-active');
    active = index;
    if (!options[index]) return list.removeAttribute('aria-activedescendant');
    options[index].classList.add('is-active');
    options[index].scrollIntoView({ block: 'nearest' });
    list.setAttribute('aria-activedescendant', options[index].id);
  };

  const select = (country) => {
    current = country;
    flag.src = asset(`images/banderas/${country.code}.webp`);
    dialText.textContent = country.dial;
    dialInput.value = country.dial;
    input.placeholder = country.example;
    button.setAttribute('aria-label', `${tr('Lada', 'Country code')}: ${country.name} ${country.dial}`);
    options.forEach((option, index) => option.setAttribute('aria-selected', String(PHONE_COUNTRIES[index] === country)));
  };

  const open = () => {
    list.hidden = false;
    // Open upward when the space below (inside the popup, or on screen) is too short.
    const area = container ? container.getBoundingClientRect() : { top: 0, bottom: innerHeight };
    const box = field.getBoundingClientRect();
    const below = area.bottom - box.bottom - 12;
    const above = box.top - area.top - 12;
    const up = below < 200 && above > below;
    list.classList.toggle('opens-up', up);
    list.style.maxHeight = `${Math.min(264, Math.max(140, up ? above : below))}px`;
    button.setAttribute('aria-expanded', 'true');
    mark(PHONE_COUNTRIES.indexOf(current));
    list.focus({ preventScroll: true });
  };

  const close = (returnFocus = true) => {
    if (list.hidden) return;
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    mark(-1);
    if (returnFocus) button.focus({ preventScroll: true });
  };

  const pick = (index) => {
    select(PHONE_COUNTRIES[index]);
    input.removeAttribute('aria-invalid');
    close(false);
    input.focus();
  };

  button.addEventListener('click', () => (list.hidden ? open() : close()));
  button.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      open();
    }
  });
  list.addEventListener('keydown', (event) => {
    const last = options.length - 1;
    if (event.key === 'ArrowDown') mark(Math.min(active + 1, last));
    else if (event.key === 'ArrowUp') mark(Math.max(active - 1, 0));
    else if (event.key === 'Home') mark(0);
    else if (event.key === 'End') mark(last);
    else if (event.key === 'Enter' || event.key === ' ') pick(active);
    else if (event.key === 'Escape') close(); // preventDefault keeps the popup open
    else if (event.key === 'Tab') return close(false);
    else if (event.key.length === 1 && /\p{L}/u.test(event.key)) {
      // Type a country's first letters to jump to it.
      clearTimeout(typedTimer);
      typed += foldText(event.key);
      typedTimer = setTimeout(() => { typed = ''; }, 700);
      const match = PHONE_COUNTRIES.findIndex((country) => foldText(country.name).startsWith(typed));
      if (match >= 0) mark(match);
    } else return;
    event.preventDefault();
  });
  list.addEventListener('click', (event) => {
    const option = event.target.closest('[role="option"]');
    if (option) pick(Number(option.dataset.index));
  });
  list.addEventListener('pointermove', (event) => {
    const option = event.target.closest('[role="option"]');
    if (option && Number(option.dataset.index) !== active) mark(Number(option.dataset.index));
  });
  document.addEventListener('pointerdown', (event) => {
    if (!group.contains(event.target)) close(false);
  });
  list.addEventListener('focusout', (event) => {
    if (!group.contains(event.relatedTarget)) close(false);
  });

  select(current);
  return {
    input,
    isValid: () => input.value.replace(/\D/g, '').length >= current.digits,
    message: () => tr(`Escribe tu número de ${current.digits} dígitos, sin la lada.`, `Enter your ${current.digits}-digit number, without the country code.`),
    reset: () => select(PHONE_COUNTRIES[0]),
    country: () => current,
    setCountry: (country) => select(country),
  };
}

// Step 2: short contact form in a modal dialog.
const leadDialog = document.getElementById('lead-dialog');
const leadForm = leadDialog.querySelector('.lead-form');
const leadDone = leadDialog.querySelector('.lead-done');
const leadError = leadDialog.querySelector('.lead-error');
const challenge = leadDialog.querySelector('.lead-challenge');
const challengeValue = leadDialog.querySelector('#reto-value');
const challengeList = leadDialog.querySelector('.lead-select-options');

// iPhone Safari doesn't shrink the page when the keyboard opens, so the bottom sheet would sit
// behind it. Size and lift the sheet to the visible area instead (CSS reads --vv-h / --vv-bottom).
if (window.visualViewport) {
  const viewport = window.visualViewport;
  const fitSheet = () => {
    if (!leadDialog.open) return;
    leadDialog.style.setProperty('--vv-h', `${viewport.height}px`);
    leadDialog.style.setProperty('--vv-bottom', `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
  };
  viewport.addEventListener('resize', fitSheet);
  viewport.addEventListener('scroll', fitSheet);
  new MutationObserver(fitSheet).observe(leadDialog, { attributes: true, attributeFilter: ['open'] });
}
const challengeOptions = [...challengeList.querySelectorAll('[role="option"]')];
const otherBox = leadDialog.querySelector('.lead-other');
const otherText = otherBox.querySelector('textarea');
const leadPhone = setUpPhoneField(leadDialog.querySelector('.phone-group'));
let challengeActive = -1;

// Custom dropdown instead of a native <select>: the native list is drawn by the browser
// and drops below the screen on phones. This one opens upward when there's no room below.
challengeOptions.forEach((option, index) => { option.id = `reto-option-${index}`; });

const markChallenge = (index) => {
  challengeOptions[challengeActive]?.classList.remove('is-active');
  challengeActive = index;
  const option = challengeOptions[index];
  if (!option) return challengeList.removeAttribute('aria-activedescendant');
  option.classList.add('is-active');
  option.scrollIntoView({ block: 'nearest' });
  challengeList.setAttribute('aria-activedescendant', option.id);
};

const openChallenge = () => {
  challengeList.hidden = false;
  const box = leadDialog.getBoundingClientRect();
  const button = challenge.getBoundingClientRect();
  challengeList.classList.toggle('opens-up', box.bottom - button.bottom < challengeList.offsetHeight + 12);
  challenge.setAttribute('aria-expanded', 'true');
  const selected = challengeOptions.findIndex((option) => option.getAttribute('aria-selected') === 'true');
  markChallenge(selected >= 0 ? selected : 0);
  challengeList.focus({ preventScroll: true });
};

const closeChallenge = (returnFocus = true) => {
  if (challengeList.hidden) return;
  challengeList.hidden = true;
  challenge.setAttribute('aria-expanded', 'false');
  markChallenge(-1);
  if (returnFocus) challenge.focus({ preventScroll: true });
};

const challengeOf = (option) => option.dataset.value || option.textContent;
const setChallenge = (value) => {
  leadForm.elements.reto.value = value;
  const chosen = challengeOptions.find((option) => challengeOf(option) === value);
  challengeValue.textContent = chosen?.textContent || tr('Selecciona una opción', 'Select an option');
  challengeValue.classList.toggle('is-placeholder', !value);
  challengeOptions.forEach((option) => option.setAttribute('aria-selected', String(challengeOf(option) === value)));
  // "Otro" opens a text box for their own answer.
  const isOther = value === 'Otro';
  otherBox.hidden = !isOther;
  otherText.required = isOther;
};

const pickChallenge = (index) => {
  setChallenge(challengeOf(challengeOptions[index]));
  challenge.removeAttribute('aria-invalid');
  leadError.textContent = '';
  closeChallenge(false);
  if (leadForm.elements.reto.value === 'Otro') otherText.focus();
  else challenge.focus({ preventScroll: true });
};

challenge.addEventListener('click', () => (challengeList.hidden ? openChallenge() : closeChallenge()));
challenge.addEventListener('keydown', (event) => {
  if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    openChallenge();
  }
});
challengeList.addEventListener('keydown', (event) => {
  const last = challengeOptions.length - 1;
  if (event.key === 'ArrowDown') markChallenge(Math.min(challengeActive + 1, last));
  else if (event.key === 'ArrowUp') markChallenge(Math.max(challengeActive - 1, 0));
  else if (event.key === 'Home') markChallenge(0);
  else if (event.key === 'End') markChallenge(last);
  else if (event.key === 'Enter' || event.key === ' ') pickChallenge(challengeActive);
  else if (event.key === 'Escape') closeChallenge(); // preventDefault keeps the dialog open
  else if (event.key === 'Tab') return closeChallenge(false);
  else return;
  event.preventDefault();
});
challengeList.addEventListener('click', (event) => {
  const index = challengeOptions.indexOf(event.target.closest('[role="option"]'));
  if (index >= 0) pickChallenge(index);
});
challengeList.addEventListener('pointermove', (event) => {
  const index = challengeOptions.indexOf(event.target.closest('[role="option"]'));
  if (index >= 0 && index !== challengeActive) markChallenge(index);
});
// Close when focus or a click goes anywhere else in the dialog.
leadDialog.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('.lead-select')) closeChallenge(false);
});
challengeList.addEventListener('focusout', (event) => {
  if (!event.relatedTarget?.closest('.lead-select')) closeChallenge(false);
});

// Title "Tu estrategia para <specialty>": the specialty is a button. Clicking it swaps in the
// same specialty list as the hero so it can be changed without closing the popup.
const titleButton = leadDialog.querySelector('.lead-practice');
const titleInput = leadDialog.querySelector('.lead-practice-input');
const titleList = leadDialog.querySelector('.lead-practice-options');

function setLeadPractice(practice) {
  titleButton.textContent = practice;
  titleButton.setAttribute('aria-label', `${practice}. ${tr('Cambiar especialidad', 'Change specialty')}`);
  leadForm.elements.especialidad.value = practice;
}

function closeTitlePicker(commit = true, returnFocus = false) {
  if (titleInput.hidden) return;
  const typed = titleInput.value.trim();
  if (commit && typed) setLeadPractice(typed);
  titlePicker.close();
  titleInput.hidden = true;
  titleButton.hidden = false;
  if (returnFocus) titleButton.focus({ preventScroll: true });
}

const titlePicker = setUpPracticePicker(titleInput, titleList, () => {}, () => closeTitlePicker(true, true));

titleButton.addEventListener('click', () => {
  titleInput.value = leadForm.elements.especialidad.value;
  titleButton.hidden = true;
  titleInput.hidden = false;
  // Keep the list inside the popup so it never makes the popup scroll.
  const room = leadDialog.getBoundingClientRect().bottom - titleInput.getBoundingClientRect().bottom - 20;
  titleList.style.maxHeight = `${Math.max(160, Math.min(320, room))}px`;
  titleInput.focus();
  titleInput.select();
  titlePicker.open();
});
titleInput.addEventListener('keydown', (event) => {
  if (event.defaultPrevented) return; // the picker already handled it (a pick, or closing the list)
  if (event.key === 'Enter') {
    event.preventDefault(); // keep Enter from sending the form
    closeTitlePicker(true, true);
  } else if (event.key === 'Escape') {
    event.preventDefault(); // keep the popup open
    closeTitlePicker(false, true);
  }
});
titleInput.addEventListener('blur', () => closeTitlePicker(true));

// Opened by the hero form or by "Iniciar" in the contact section. `from` is that form's button
// (focus goes back there on close); `prefill` carries over a name and phone already typed.
let leadOpener = null;
let leadOnDone = null;
let leadOrigin = 'hero';

function openLeadDialog(practice, { from = null, prefill = null, onDone = null, origin = 'hero' } = {}) {
  leadOpener = from;
  leadOnDone = onDone;
  leadOrigin = origin;
  setLeadPractice(practice);
  closeTitlePicker(false);
  if (prefill) {
    leadForm.elements.nombre.value = prefill.nombre;
    leadForm.elements.telefono.value = prefill.telefono;
    leadPhone.setCountry(prefill.country);
  }
  leadForm.hidden = false;
  leadDone.hidden = true;
  leadError.textContent = '';
  leadDialog.querySelectorAll('[aria-invalid]').forEach((field) => field.removeAttribute('aria-invalid'));
  leadDialog.showModal();
  // Start on the first field still empty.
  const firstEmpty = ['nombre', 'telefono', 'email'].find((name) => !leadForm.elements[name].value.trim());
  (firstEmpty ? leadForm.elements[firstEmpty] : challenge).focus();
}

document.querySelectorAll('[data-lead-practice]').forEach((button) => {
  // The menu card hides with its menu, so focus returns to the button that opened that menu.
  const inMenu = button.closest('.nav-mega, .nav-ctas');
  button.addEventListener('click', () => openLeadDialog(button.dataset.leadPractice, {
    from: inMenu ? (desktopNav.matches && inMenu.matches('.nav-mega') ? inMenu.previousElementSibling : menu) : button,
    origin: inMenu ? 'menu' : 'hero',
  }));
});


leadDialog.addEventListener('click', (event) => {
  // A click on the backdrop lands on the dialog element itself.
  if (event.target === leadDialog || event.target.closest('[data-close-dialog]')) leadDialog.close();
});
// Return focus to the button that opened it (focusing the hero field would reopen its suggestion list).
leadDialog.addEventListener('close', () => (leadOpener || form?.querySelector('button'))?.focus({ preventScroll: true }));

const leadChecks = [
  ['nombre', (value) => value.length >= 2, tr('Escribe tu nombre o el de tu clínica.', 'Enter your name or your clinic’s name.')],
  ['telefono', () => leadPhone.isValid(), () => leadPhone.message()],
  ['email', (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), tr('Escribe un correo válido, como doctor@clinica.com.', 'Enter a valid email, like doctor@clinic.com.')],
];

leadForm.addEventListener('input', (event) => {
  event.target.removeAttribute('aria-invalid');
  leadError.textContent = '';
});

function showLeadValidationError(field, message) {
  field.setAttribute('aria-invalid', 'true');
  leadError.textContent = message;
  track('strategy_form_error', { form_origin: leadOrigin, error_type: 'validation' });
  field.focus();
}

leadForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!event.isTrusted || leadForm.elements._gotcha.value) return;
  for (const [name, isValid, message] of leadChecks) {
    const field = leadForm.elements[name];
    if (!isValid(field.value.trim())) {
      showLeadValidationError(field, typeof message === 'function' ? message() : message);
      return;
    }
  }
  if (!leadForm.elements.reto.value) {
    showLeadValidationError(challenge, tr('Elige tu principal reto.', 'Pick your main challenge.'));
    return;
  }
  if (leadForm.elements.reto.value === 'Otro' && otherText.value.trim().length < 3) {
    showLeadValidationError(otherText, tr('Cuéntanos brevemente cuál es tu reto.', 'Tell us briefly what your challenge is.'));
    return;
  }
  sendLead();
});

async function sendLead() {
  const button = leadForm.querySelector('.lead-submit');
  if (button.disabled) return;
  const formOrigin = leadOrigin;
  const data = Object.fromEntries(new FormData(leadForm));
  const value = (name) => String(data[name] || '').trim();
  const reto = value('reto') === 'Otro' ? `Otro: ${value('reto_otro')}` : value('reto');
  button.disabled = true;
  button.textContent = tr('Verificando…', 'Verifying…');
  leadError.textContent = '';
  try {
    await submitVerifiedLead('contact', button, {
      firstname: value('nombre'),
      phone: `${value('lada')} ${value('telefono')}`,
      email: value('email'),
      especialidad: value('especialidad'),
      principal_reto: reto,
    });
  } catch (error) {
    leadError.textContent = error.message;
    track('strategy_form_error', { form_origin: formOrigin, error_type: 'submission' });
    return;
  } finally {
    button.disabled = false;
    button.textContent = tr('Enviar solicitud', 'Send request');
  }
  track('form_submit_success', { form_id: 'popup_estrategia', form_origin: formOrigin, especialidad: value('especialidad'), reto });
  leadDialog.querySelector('.lead-name').textContent = value('nombre');
  leadForm.hidden = true;
  leadDone.hidden = false;
  leadDone.querySelector('h2').focus();
  leadForm.reset();
  setChallenge('');
  leadPhone.reset();
  leadOnDone?.();
}

const IS_LIVE_SITE = /(^|\.)activomedical\.com$/.test(location.hostname);
// Public site key from the current website's Turnstile widget.
const TURNSTILE_SITE_KEY = '0x4AAAAAAC1hiFONSvY2jnAM';
const TURNSTILE_ERROR = tr('No pudimos completar la verificación. Intenta de nuevo.', "We couldn't complete the verification. Please try again.");
let turnstileReady;

function loadTurnstile() {
  if (window.turnstile?.render) return Promise.resolve(window.turnstile);
  turnstileReady ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error(TURNSTILE_ERROR));
    };
    const timeout = setTimeout(fail, 12000);
    script.addEventListener('error', fail, { once: true });
    script.addEventListener('load', () => {
      if (!window.turnstile?.render) return fail();
      clearTimeout(timeout);
      resolve(window.turnstile);
    }, { once: true });
    document.head.append(script);
  }).catch((error) => {
    turnstileReady = undefined;
    throw error;
  });
  return turnstileReady;
}

async function submitVerifiedLead(channel, button, fields) {
  if (!IS_LIVE_SITE) {
    console.info(`[preview] Envío de ${channel} simulado.`);
    return;
  }
  const api = await loadTurnstile();
  const container = document.createElement('div');
  button.before(container);
  let widget;
  let timeout;
  try {
    const token = await new Promise((resolve, reject) => {
      const fail = () => reject(new Error(TURNSTILE_ERROR));
      timeout = setTimeout(fail, 120000);
      try {
        widget = api.render(container, {
          sitekey: TURNSTILE_SITE_KEY,
          action: `lead_${channel}`,
          execution: 'execute',
          appearance: 'interaction-only',
          size: container.clientWidth < 300 ? 'compact' : 'flexible',
          retry: 'never',
          'response-field': false,
          callback: resolve,
          'error-callback': fail,
          'expired-callback': fail,
          'timeout-callback': fail,
          'unsupported-callback': fail,
        });
        api.execute(container);
      } catch {
        fail();
      }
    });
    button.textContent = tr('Enviando…', 'Sending…');
    let response;
    try {
      response = await fetch(asset(`api/leads/${channel}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ token, fields, pageUri: location.href, pageName: document.title }),
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      throw new Error(tr('Error de conexión. Verifica tu internet e intenta de nuevo.', 'Connection error. Check your internet and try again.'));
    }
    if (!response.ok) {
      const { error } = await response.json().catch(() => ({}));
      if (error === 'turnstile' || error === 'verification_unavailable') throw new Error(TURNSTILE_ERROR);
      throw new Error(tr('No pudimos enviar tu solicitud. Intenta de nuevo.', "We couldn't send your request. Please try again."));
    }
  } finally {
    clearTimeout(timeout);
    if (widget != null) api.remove(widget);
    container.remove();
  }
}

// Keep the published GTM events and give widget submissions their own event.
function track(event, details = {}) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, page_path: location.pathname, ...details });
}

// form_start: first time someone focuses a field in each form.
[[form, 'hero'], [leadForm, 'popup_estrategia'], [document.querySelector('.contact-preview-form'), 'contacto']]
  .forEach(([target, id]) => target?.addEventListener('focusin', () => track('form_start', { form_id: id }), { once: true }));

// Checkout clicks: the consultoría's "Reservar" buttons go to its Mercado Pago payment link.
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-checkout]');
  if (link) track('begin_checkout', { button_location: link.dataset.checkout, value: 3000, currency: 'MXN' });
}, true);

// WhatsApp clicks: verified when it's a real click after 2.5 s on the page. Links on the page open the
// WhatsApp widget instead (see the end of this file), so only the widget's own link opens WhatsApp;
// the widget emits its own whatsapp_click_verified when it opens WhatsApp automatically.
const pageStart = Date.now();
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href*="api.whatsapp.com"], a[href*="wa.me"]');
  const waWidget = document.getElementById('wa-widget');
  if (!link || (waWidget && !waWidget.contains(link))) return;
  const elapsed = Date.now() - pageStart;
  const buttonLocation = link.closest('#wa-widget') ? 'widget' : link.closest('.contact-section') ? 'contact_section' : link.closest('.preview-footer') ? 'footer_cta' : 'body_cta';
  const verified = event.isTrusted && elapsed >= 2500;
  track(verified ? 'whatsapp_click_verified' : 'whatsapp_click_unverified', {
    button_location: buttonLocation,
    button_text: (link.innerText || link.getAttribute('aria-label') || '').trim(),
    ...(verified ? { time_spent_seconds: Math.round(elapsed / 1000) } : { time_spent_ms: elapsed, is_trusted: event.isTrusted }),
  });
}, true);

// Scroll entrances (every page), played once. Section headings and their intros rise in;
// the items of card grids and lists follow one another. A page can add its own with
// [data-home-reveal] (one block) or [data-home-stagger] (each child). Only elements that start
// below the fold are hidden (.is-reveal-pending), so nothing on screen at load ever blinks,
// and without JS or with reduced motion everything is simply visible.
const REVEAL_BLOCKS = [
  '[data-home-reveal]', 'main section h2', 'main section h2 + p',
  '.services-heading', '.cases-heading', '.about-copy', '.locations-copy', '.articles-heading',
  '.contact-copy', '.coverage-copy', '.related-services-heading', '.case-carousel',
  '.post-related-header', '.post-cta',
].join(', ');
const REVEAL_GROUPS = [
  '[data-home-stagger]', '.journey-grid', '.search-story-grid', '.services-list', '.specialties-grid',
  '.about-credentials', '.articles-grid', '.contact-channels', '.faq-list', '.service-benefits-grid',
  '.service-mistakes-grid', '.coverage-groups', '.blog-grid',
  '.post-services-grid', '.sitemap-groups',
].join(', ');
// Heroes have their own CSS entrance; long-form article text, sliders, menus and dialogs keep still,
// and so do the stacked related-service cards, whose sticky scroll is their own motion.
const REVEAL_SKIP = '.hero, .service-hero, .blog-hero, .post-hero, .post-article, .cases-track, .platform-marquee, .nav-mega, dialog, .related-services-stack';

if (siteMotion.matches && 'IntersectionObserver' in window && 'animate' in Element.prototype) {
  const entrances = new IntersectionObserver((entries, observer) => {
    const entering = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target);
    // Whatever enters together staggers in reading order (top, then left), at most ~0.7s.
    entering.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    entering.forEach((target, order) => {
      observer.unobserve(target);
      target.classList.remove('is-reveal-pending');
      target.animate([
        // No scale: scaling makes the browser re-raster the whole block when it settles, which cost
        // a repaint per entrance; a move plus a fade stays on the GPU.
        { opacity: 0, transform: 'translateY(3rem)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 1100, delay: Math.min(order, 5) * 140, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
    });
  // Starts once the element is ~20% up from the bottom edge, so the move happens where the eye is.
  }, { rootMargin: '0px 0px -20% 0px' });

  const watch = (elements, onlyBelowFold) => {
    // One batch of layout reads before any class is written.
    const fold = innerHeight * .92;
    const hide = elements.filter((el) => !onlyBelowFold || el.getBoundingClientRect().top > fold);
    for (const el of hide) {
      el.classList.add('is-reveal-pending');
      entrances.observe(el);
    }
  };

  const groups = [...document.querySelectorAll(REVEAL_GROUPS)].filter((group) => !group.closest(REVEAL_SKIP));
  // A group that scrolls sideways (the specialties row on phones) enters as one block: its off-screen
  // cards would otherwise rise in one by one while being swiped, which made the row jump.
  const scrollsSideways = (group) => /auto|scroll/.test(getComputedStyle(group).overflowX);
  const found = new Set([
    ...[...document.querySelectorAll(REVEAL_BLOCKS)].filter((el) => !el.closest(REVEAL_SKIP)),
    ...groups.flatMap((group) => (scrollsSideways(group) ? [group] : [...group.children])),
  ]);
  // A block inside another block (or inside a card) moves with it, never twice.
  const hasMovingAncestor = (el) => {
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      if (found.has(node)) return true;
    }
    return false;
  };
  watch([...found].filter((el) => !hasMovingAncestor(el)), true);

  // Cards a script adds later (blog list, filters, "load more") enter the same way.
  const added = new MutationObserver((records) => {
    watch(records.flatMap((record) => [...record.addedNodes].filter((node) => node.nodeType === 1)), false);
  });
  groups.forEach((group) => added.observe(group, { childList: true }));

  // The blog's featured post is rewritten in place (first load, filters, search): each time it
  // enters like a card, together with the cards under it, instead of popping in.
  document.querySelectorAll('.blog-featured').forEach((featured) => {
    new MutationObserver(() => { if (!featured.hidden) watch([featured], false); }).observe(featured, { childList: true });
  });
}

// Funnel line fills in once the section is mostly on screen (skipped for reduced motion).
const funnel = document.querySelector('.measurement');
if (funnel && 'IntersectionObserver' in window &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  funnel.classList.add('will-reveal');
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      funnel.classList.add('is-revealed');
      observer.disconnect();
    }
  }, { threshold: 0.6 });
  observer.observe(funnel);
}

// H1 rotating word. The HTML keeps "pacientes" (the keyword) as the real text; the
// other words only appear after the page has loaded, one at a time.
const rotator = document.querySelector('.hero-rotator');
if (rotator && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const words = rotator.dataset.words.split(',');
  let index = 0;
  let current = rotator.querySelector('.hero-word');

  // Fix the box to the widest word so the rest of the line never shifts.
  const fitWidest = () => {
    const probe = document.createElement('span');
    probe.className = 'hero-word';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;visibility:hidden';
    rotator.append(probe);
    let widest = 0;
    for (const word of words) {
      probe.textContent = word;
      widest = Math.max(widest, probe.getBoundingClientRect().width);
    }
    probe.remove();
    rotator.style.width = Math.ceil(widest) + 'px';
  };
  fitWidest();
  document.fonts?.ready.then(fitWidest);
  addEventListener('resize', fitWidest);

  const flip = () => {
    if (document.hidden) return;
    index = (index + 1) % words.length;
    const next = document.createElement('span');
    next.className = 'hero-word is-entering';
    next.textContent = words[index];
    current.classList.add('is-leaving');
    current.setAttribute('aria-hidden', 'true');
    rotator.append(next);
    const leaving = current;
    leaving.addEventListener('animationend', () => leaving.remove(), { once: true });
    next.addEventListener('animationend', () => next.classList.remove('is-entering'), { once: true });
    current = next;
  };

  setTimeout(() => setInterval(flip, 4200), 1200);
}

const searchVideo = document.getElementById('patient-search-video');
const videoToggle = document.querySelector('.search-video-toggle');

// The poster waits in data-poster: as a plain poster="" the browser would download it at load and
// it would compete with the hero image (the page's LCP). It is set shortly before the video scrolls in.
if (searchVideo?.dataset.poster) {
  const showPoster = () => { searchVideo.poster = searchVideo.dataset.poster; };
  if ('IntersectionObserver' in window) {
    const posterObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        posterObserver.disconnect();
        showPoster();
      }
    }, { rootMargin: '800px 0px' });
    posterObserver.observe(searchVideo);
  } else {
    showPoster();
  }
}

if (searchVideo && videoToggle) {
  const syncVideoToggle = () => {
    videoToggle.classList.toggle('is-playing', !searchVideo.paused);
    videoToggle.setAttribute('aria-label', searchVideo.paused ? tr('Reproducir video', 'Play video') : tr('Pausar video', 'Pause video'));
  };
  const playVideo = () => searchVideo.play().catch(syncVideoToggle);
  let videoObserver;

  searchVideo.addEventListener('play', syncVideoToggle);
  searchVideo.addEventListener('pause', syncVideoToggle);
  videoToggle.addEventListener('click', () => {
    videoObserver?.disconnect();
    if (searchVideo.paused) playVideo();
    else searchVideo.pause();
  });
  searchVideo.controls = false;
  videoToggle.hidden = false;

  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if ('IntersectionObserver' in window) {
      videoObserver = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          videoObserver.disconnect();
          playVideo();
        }
      }, { threshold: .35 });
      videoObserver.observe(searchVideo);
    } else {
      playVideo();
    }
  }
}

const servicesCatalog = document.querySelector('.services-catalog');

// A link to #lista-servicios (from another page or from the "Servicios" menu on this one) opens the list.
window.addEventListener('hashchange', () => {
  if (servicesCatalog && location.hash === '#lista-servicios') {
    servicesCatalog.open = true;
    document.getElementById('lista-servicios').scrollIntoView();
  }
});

if (servicesCatalog && location.hash === '#lista-servicios') {
  servicesCatalog.open = true;
  window.addEventListener('pageshow', () => {
    requestAnimationFrame(() => {
      if (location.hash === '#lista-servicios' && servicesCatalog.open) {
        document.getElementById('lista-servicios').scrollIntoView();
      }
    });
  }, { once: true });
}

const servicesList = document.querySelector('.services-list');
const serviceImage = document.querySelector('.services-media img');

// Only react to mouse movement so a row shifting under the cursor can't open itself.
servicesList?.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || event.buttons !== 0) return;

  const service = event.target.closest('.services-list summary')?.parentElement;
  if (service && !service.open) service.open = true;
});

if (servicesList && serviceImage) {
  if (typeof serviceImage.animate === 'function') {
    let imageEntrance;
    serviceImage.addEventListener('load', () => {
      if (!siteMotion.matches) return;
      imageEntrance?.cancel();
      imageEntrance = serviceImage.animate([{ opacity: .72 }, { opacity: 1 }], {
        duration: 240, easing: 'ease-out',
      });
    });
  }

  servicesList.addEventListener('toggle', (event) => {
    const service = event.target;
    if (service.open && service.dataset.service) {
      const src = asset(`images/servicios/${service.dataset.service}.webp`);
      if (serviceImage.src !== src) serviceImage.src = src;
      serviceImage.alt = service.dataset.alt || '';
    }
  }, { capture: true });
}

const caseTrack = document.querySelector('.cases-track');
const caseControls = document.querySelector('.cases-controls');

if (caseTrack && caseControls) {
  const indicators = [...caseControls.querySelectorAll('.case-indicator')];
  const currentCase = () => Math.round(caseTrack.scrollLeft / caseTrack.clientWidth);
  const showCase = (index) => {
    const position = (index + indicators.length) % indicators.length;
    caseTrack.scrollTo({ left: position * caseTrack.clientWidth });
  };

  indicators.forEach((button, index) => button.addEventListener('click', () => showCase(index)));
  caseControls.querySelectorAll('[data-case-step]').forEach((button) => {
    button.addEventListener('click', () => showCase(currentCase() + Number(button.dataset.caseStep)));
  });
  caseTrack.addEventListener('scroll', () => {
    const index = currentCase();
    indicators.forEach((button, position) => button.setAttribute('aria-current', String(index === position)));
  }, { passive: true });
  caseControls.hidden = false;
}

// Consultoría landing: name and WhatsApp only, sent like the WhatsApp widget (no email needed).
const consultForm = document.querySelector('.consult-form');
if (consultForm) {
  const consultPhone = setUpPhoneField(consultForm.querySelector('.phone-group'));
  const consultName = consultForm.elements.nombre;
  const consultButton = consultForm.querySelector('.consult-form-submit');
  const consultError = consultForm.querySelector('.consult-form-error');
  const consultDone = consultForm.parentElement.querySelector('.consult-form-done');
  const buttonText = consultButton.textContent;
  consultForm.addEventListener('focusin', () => track('form_start', { form_id: 'consultoria' }), { once: true });
  consultForm.addEventListener('input', () => {
    consultError.textContent = '';
    consultName.removeAttribute('aria-invalid');
    consultPhone.input.removeAttribute('aria-invalid');
  });
  consultForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!event.isTrusted || consultForm.elements._gotcha.value || consultButton.disabled) return;
    const name = consultName.value.trim();
    const invalid = name.length < 2 ? [consultName, 'Escribe tu nombre.'] : !consultPhone.isValid() ? [consultPhone.input, consultPhone.message()] : null;
    if (invalid) {
      invalid[0].setAttribute('aria-invalid', 'true');
      consultError.textContent = invalid[1];
      invalid[0].focus();
      return;
    }
    consultButton.disabled = true;
    consultButton.textContent = 'Verificando…';
    try {
      await submitVerifiedLead('whatsapp', consultButton, {
        firstname: name,
        phone: `${consultForm.elements.lada.value} ${consultPhone.input.value.trim()}`,
        country: consultPhone.country().name || '',
        topic: 'Consultoría AEO 1:1 ($3,000 MXN): agendar sesión',
        date: new Date().toLocaleString('es-MX', { timeZone: 'America/Tijuana' }),
      });
    } catch (error) {
      consultError.textContent = error.message;
      track('consult_form_error', { error_type: 'submission' });
      return;
    } finally {
      consultButton.disabled = false;
      consultButton.textContent = buttonText;
    }
    track('form_submit_success', { form_id: 'consultoria' });
    consultDone.querySelector('.consult-form-name').textContent = name;
    consultForm.hidden = true;
    consultDone.hidden = false;
    consultDone.querySelector('h2').focus();
  });
}

const contactForm = document.querySelector('.contact-preview-form');
if (contactForm) {
  const contactPhone = setUpPhoneField(contactForm.querySelector('.phone-group'));
  const contactPracticeInput = contactForm.elements.especialidad;
  const contactPractice = setUpPracticePicker(contactPracticeInput, document.getElementById('contact-practice-options'));
  contactForm.addEventListener('input', () => {
    contactPhone.input.setCustomValidity('');
    contactPhone.input.removeAttribute('aria-invalid');
  });
  contactForm.addEventListener('submit', (event) => {
    event.preventDefault();
    contactPractice.close();
    if (!contactPhone.isValid()) {
      contactPhone.input.setCustomValidity(contactPhone.message());
      contactPhone.input.setAttribute('aria-invalid', 'true');
      contactPhone.input.reportValidity();
      return;
    }
    // Same popup as the hero button: the name and phone come along, only email and reto are left.
    openLeadDialog(contactForm.elements.especialidad.value.trim(), {
      from: contactForm.querySelector('button[type="submit"]'),
      origin: 'contacto',
      prefill: {
        nombre: contactForm.elements.nombre.value.trim(),
        telefono: contactPhone.input.value.trim(),
        country: contactPhone.country(),
      },
      onDone: () => {
        contactForm.reset();
        contactPhone.reset();
      },
    });
    track('strategy_step_1_complete', { form_origin: 'contacto' });
  });
}

// "Dónde trabajamos" map. The static SVG <img> is swapped for the same file inline once the
// section gets close, then: drag to pan; zoom with the buttons, Ctrl/⌘ + wheel (also trackpad
// pinch), double click, two-finger pinch, or the keyboard (arrows, + / −, 0 to reset).
const locationsMap = document.querySelector('.locations-map');
if (locationsMap && 'IntersectionObserver' in window) {
  const mapObserver = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    mapObserver.disconnect();
    setUpMap(locationsMap);
  }, { rootMargin: '400px' });
  mapObserver.observe(locationsMap);

  // The pins' pulse is an SVG animation, which the browser repaints on every frame (it cannot hand
  // it to the GPU). It only runs while the map is on screen (CSS: .locations-map.is-on-screen).
  new IntersectionObserver((entries) => {
    locationsMap.classList.toggle('is-on-screen', entries[entries.length - 1].isIntersecting);
  }).observe(locationsMap);
}

// The map's country names are in Spanish; English pages show these instead.
const MAP_NAMES_EN = {
  'España': 'Spain', 'Estados Unidos': 'United States', 'México': 'Mexico', 'Panamá': 'Panama',
  'Perú': 'Peru', 'República Dominicana': 'Dominican Republic',
};

async function setUpMap(figure) {
  const viewport = figure.querySelector('.map-viewport');
  const fallback = viewport.querySelector('.map-fallback');
  const controls = figure.querySelector('.map-controls');
  const tip = figure.querySelector('.map-tip');
  const hint = figure.querySelector('.map-hint');

  let svg;
  try {
    const response = await fetch(fallback.currentSrc || fallback.src);
    if (!response.ok) return;
    const parsed = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    svg = document.importNode(parsed.documentElement, true);
  } catch {
    return; // keep the static image
  }
  svg.querySelector('style')?.remove(); // page CSS takes over
  svg.setAttribute('role', 'group');
  fallback.replaceWith(svg);
  controls.hidden = false;

  const { width: mapW, height: mapH } = svg.viewBox.baseVal;
  const [fx, fy, fw, fh] = svg.dataset.focus.split(' ').map(Number);
  const labels = [...svg.querySelectorAll('.map-pins a')].map((pin) => ({
    text: pin.querySelector('text'), x: Number(pin.dataset.x), y: Number(pin.dataset.y),
  }));
  const zoomIn = controls.querySelector('[data-map-zoom="in"]');
  const zoomOut = controls.querySelector('[data-map-zoom="out"]');
  const MAX_ZOOM = 10;
  // View state: the map point at the center of the frame, and map units per screen pixel.
  let cx = 0;
  let cy = 0;
  let upp = 1;
  let fitUpp = 1;
  let maxUpp = 1;
  let touched = false;

  const frame = () => viewport.getBoundingClientRect();
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  const render = () => {
    const { width, height } = frame();
    if (!width || !height) return;
    cx = clamp(cx, 0, mapW);
    cy = clamp(cy, 0, mapH);
    const w = width * upp;
    const h = height * upp;
    svg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
    svg.style.setProperty('--u', upp);
    labels.forEach(({ text, x, y }) => {
      text.setAttribute('x', x + 10 * upp);
      text.setAttribute('y', y - 7 * upp);
    });
    zoomIn.disabled = upp <= fitUpp / MAX_ZOOM + 1e-9;
    zoomOut.disabled = upp >= maxUpp - 1e-9;
  };

  // Opening view: the Americas and Spain. On desktop the copy sits over the left of the map,
  // so the focus area goes in the space to the right of it.
  const copy = figure.closest('.locations-feature')?.querySelector('.locations-copy');
  const fit = () => {
    const box = frame();
    const { width, height } = box;
    if (!width || !height) return;
    const overlaid = copy && matchMedia('(min-width: 48rem)').matches;
    const left = overlaid ? clamp(copy.getBoundingClientRect().right - box.left + 32, 0, width * 0.6) : 0;
    fitUpp = Math.max(fw / (width - left), fh / height) * 1.04;
    maxUpp = Math.max(fitUpp, mapW / width, mapH / height);
    upp = fitUpp;
    cx = fx + fw / 2 - (left + (width - left) / 2 - width / 2) * upp;
    cy = fy + fh / 2;
    render();
  };

  // Zoom by a factor around a point given in frame pixels (defaults to the center).
  const zoomAt = (factor, px, py) => {
    const { width, height } = frame();
    const sx = (px ?? width / 2) - width / 2;
    const sy = (py ?? height / 2) - height / 2;
    const mx = cx + sx * upp;
    const my = cy + sy * upp;
    upp = clamp(upp / factor, fitUpp / MAX_ZOOM, maxUpp);
    cx = mx - sx * upp;
    cy = my - sy * upp;
    touched = true;
    render();
  };

  const panBy = (dx, dy) => {
    cx -= dx * upp;
    cy -= dy * upp;
    touched = true;
    render();
  };

  const reset = () => {
    touched = false;
    fit();
  };

  fit();
  new ResizeObserver(() => {
    if (!touched) return fit();
    const zoom = fitUpp / upp;
    const keepX = cx;
    const keepY = cy;
    fit();
    upp = clamp(fitUpp / zoom, fitUpp / MAX_ZOOM, maxUpp);
    cx = keepX;
    cy = keepY;
    touched = true;
    render();
  }).observe(viewport);

  controls.addEventListener('click', (event) => {
    const action = event.target.closest('[data-map-zoom]')?.dataset.mapZoom;
    if (action === 'in') zoomAt(1.6);
    else if (action === 'out') zoomAt(1 / 1.6);
    else if (action === 'reset') reset();
  });

  // Drag (mouse, pen, one finger sideways) and two-finger pinch.
  const pointers = new Map();
  let dragging = false;
  let suppressClick = false;
  let pinch = null;
  const local = (event) => {
    const box = frame();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const pinchState = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  viewport.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    pointers.set(event.pointerId, local(event));
    if (pointers.size === 2) pinch = pinchState();
  });
  viewport.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const point = local(event);
    if (pointers.size === 1) {
      // Small wobbles during a click don't count as a drag.
      if (!dragging && Math.hypot(point.x - last.x, point.y - last.y) < 4) return;
      if (!dragging) {
        dragging = true;
        viewport.classList.add('is-dragging');
        viewport.setPointerCapture(event.pointerId);
        tip.hidden = true;
      }
      pointers.set(event.pointerId, point);
      panBy(point.x - last.x, point.y - last.y);
    } else if (pointers.size === 2) {
      pointers.set(event.pointerId, point);
      const now = pinchState();
      if (pinch && pinch.d > 0) {
        panBy(now.x - pinch.x, now.y - pinch.y);
        zoomAt(now.d / pinch.d, now.x, now.y);
      }
      pinch = now;
      dragging = true;
    }
  });
  const release = (event) => {
    pointers.delete(event.pointerId);
    pinch = pointers.size === 2 ? pinchState() : null;
    if (pointers.size === 0 && dragging) {
      dragging = false;
      // A drag that ends over a city pin shouldn't open its page.
      suppressClick = true;
      setTimeout(() => { suppressClick = false; });
      viewport.classList.remove('is-dragging');
    }
  };
  viewport.addEventListener('pointerup', release);
  viewport.addEventListener('pointercancel', release);
  viewport.addEventListener('click', (event) => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  // Keep two-finger gestures for the map instead of the page.
  const holdTwoFingers = (event) => {
    if (event.touches.length > 1) event.preventDefault();
  };
  viewport.addEventListener('touchstart', holdTwoFingers, { passive: false });
  viewport.addEventListener('touchmove', holdTwoFingers, { passive: false });

  viewport.addEventListener('dblclick', (event) => {
    const point = local(event);
    zoomAt(event.shiftKey ? 1 / 2 : 2, point.x, point.y);
  });

  // A plain wheel keeps scrolling the page; Ctrl/⌘ + wheel (and trackpad pinch) zooms.
  let hintTimer;
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  viewport.addEventListener('wheel', (event) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const point = local(event);
      zoomAt(Math.exp(-event.deltaY * 0.0022), point.x, point.y);
      return;
    }
    hint.textContent = tr(`Usa ${isMac ? '⌘' : 'Ctrl'} + rueda para hacer zoom`, `Use ${isMac ? '⌘' : 'Ctrl'} + scroll to zoom`);
    hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hint.hidden = true; }, 1400);
  }, { passive: false });

  viewport.addEventListener('keydown', (event) => {
    const step = 80;
    const keys = {
      ArrowLeft: () => panBy(step, 0),
      ArrowRight: () => panBy(-step, 0),
      ArrowUp: () => panBy(0, step),
      ArrowDown: () => panBy(0, -step),
      '+': () => zoomAt(1.6),
      '=': () => zoomAt(1.6),
      '-': () => zoomAt(1 / 1.6),
      0: reset,
    };
    if (event.target !== viewport || !keys[event.key]) return;
    event.preventDefault();
    keys[event.key]();
  });

  // Country name next to the pointer.
  let hovered = null;
  viewport.addEventListener('pointermove', (event) => {
    const country = dragging ? null : event.target.closest('[data-country]');
    if (country !== hovered) {
      hovered?.classList.remove('is-active');
      hovered = country;
      country?.classList.add('is-active');
    }
    tip.hidden = !country;
    if (!country) return;
    const box = figure.getBoundingClientRect();
    tip.textContent = tr(country.dataset.country, MAP_NAMES_EN[country.dataset.country] || country.dataset.country);
    tip.style.left = `${event.clientX - box.left}px`;
    tip.style.top = `${event.clientY - box.top}px`;
  });
  viewport.addEventListener('pointerleave', () => {
    hovered?.classList.remove('is-active');
    hovered = null;
    tip.hidden = true;
  });
}

// City list: the heading links to the city page; the toggle shows that city's other pages.
document.querySelectorAll('.city-toggle').forEach((toggle) => {
  const pages = document.getElementById(toggle.getAttribute('aria-controls'));
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    pages.hidden = !open;
  });
});

// Country columns carousel: arrows scroll one screen of columns; each hides at its end.
const locationsTrack = document.getElementById('locations-track');
if (locationsTrack) {
  const navButtons = document.querySelectorAll('.locations-nav');
  const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const syncNav = () => {
    const max = locationsTrack.scrollWidth - locationsTrack.clientWidth;
    navButtons.forEach((button) => {
      button.hidden = max <= 1;
      button.disabled = button.dataset.dir === '-1' ? locationsTrack.scrollLeft <= 1 : locationsTrack.scrollLeft >= max - 1;
    });
  };
  navButtons.forEach((button) => button.addEventListener('click', () => {
    locationsTrack.scrollBy({ left: Number(button.dataset.dir) * locationsTrack.clientWidth, behavior: smooth });
  }));
  locationsTrack.addEventListener('scroll', syncNav, { passive: true });
  new ResizeObserver(syncNav).observe(locationsTrack);
  syncNav();
}

// Country columns show the first 5 cities; the rest stay in the HTML behind a "Ver más ciudades" toggle.
const VISIBLE_CITIES = 5;
document.querySelectorAll('.locations-cities').forEach((list, index) => {
  const extra = [...list.children].slice(VISIBLE_CITIES);
  if (!extra.length) return;
  list.id ||= `locations-cities-${index}`;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'cities-more';
  toggle.setAttribute('aria-controls', list.id);
  const setOpen = (open) => {
    extra.forEach((item) => { item.hidden = !open; });
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? tr('Ver menos', 'Show less') : tr('Ver más ciudades', 'Show more cities');
  };
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    setOpen(open);
    if (open) extra[0].querySelector('a, button')?.focus();
  });
  setOpen(false);
  list.after(toggle);
});

// WhatsApp widget. The Worker verifies the submission and delivers it through Formspree before
// the browser offers to open the WhatsApp conversation with the details already filled in.
(() => {
  const WA_NUMBER = '526644159650';
  const path = location.pathname;

  // What the visitor was reading becomes the "Motivo" of the email and the WhatsApp message.
  const topic = [
    [/seo-(aeo-)?para-medicos/, 'Posicionamiento en Google e IA'],
    [/google-ads-(para-)?medicos/, 'Anuncios en Google'],
    [/paginas-web-para-medicos/, 'Páginas web'],
    [/marketing-dentistas-/, 'Marketing para dentistas'],
    [/marketing-cirujanos-plasticos-/, 'Marketing para cirujanos plásticos'],
    [/marketing-ortopedistas-/, 'Marketing para ortopedistas'],
    [/medical-tourism-marketing/, tr('Marketing de turismo médico', 'Medical tourism marketing')],
  ].find(([pattern]) => pattern.test(path))?.[1] || tr('Marketing médico', 'Medical marketing');
  const city = /tijuana/.test(path) ? { name: 'Tijuana', tz: 'America/Tijuana' }
    : /guadalajara/.test(path) ? { name: 'Guadalajara', tz: 'America/Mexico_City' } : null;
  const practice = document.querySelector('[data-lead-practice]:not([data-lead-practice=""])')?.dataset.leadPractice || '';

  const widget = document.createElement('div');
  widget.className = 'wa-widget';
  widget.id = 'wa-widget';
  widget.innerHTML = `
    <div class="wa-panel" id="wa-panel" role="dialog" aria-labelledby="wa-title" hidden>
      <div class="wa-panel-header">
        <img class="wa-avatar" src="${asset('images/marca/favicon-96x96.png')}" alt="" width="40" height="40">
        <div class="wa-who">
          <p class="wa-name" id="wa-title">Activo Medical</p>
          <p class="wa-status">${tr('Te respondemos por WhatsApp', 'We reply on WhatsApp')}</p>
        </div>
        <button class="wa-close" type="button" aria-label="${tr('Cerrar', 'Close')}">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="wa-panel-body">
        <div class="wa-bubble"><p>${tr('¡Hola! Déjanos tu nombre y tu número, y seguimos la conversación por WhatsApp.', 'Hi! Leave your name and number, and we’ll continue the conversation on WhatsApp.')}</p></div>
      </div>
      <form class="wa-form" novalidate>
        <input class="wa-gotcha" type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="wa-field">
          <label class="wa-label" for="wa-name">${tr('Nombre del doctor o clínica', 'Doctor or clinic name')}</label>
          <input class="wa-input" id="wa-name" type="text" autocomplete="name" placeholder="${tr('Dr. Martínez / Clínica Salud', 'Dr. Miller / Bright Smile Dental')}" maxlength="80" required aria-describedby="wa-name-error">
          <span class="wa-error" id="wa-name-error" aria-live="polite"></span>
        </div>
        <div class="wa-field">
          <label class="wa-label" for="wa-phone">${tr('Teléfono con WhatsApp', 'WhatsApp number')}</label>
          <div class="wa-phone">
            <span class="wa-cc">
              <img class="wa-cc-flag" src="${asset(`images/banderas/${PHONE_COUNTRIES[0].code}.webp`)}" alt="" width="20" height="14">
              <span class="wa-cc-dial">${PHONE_COUNTRIES[0].dial}</span>
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 3.5 3 3 3-3"/></svg>
              <select class="wa-cc-select" aria-label="${tr('País del teléfono', 'Phone country')}">
                ${PHONE_COUNTRIES.map((c) => `<option value="${c.code}">${c.name} (${c.dial})</option>`).join('')}
              </select>
            </span>
            <input class="wa-input" id="wa-phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" required aria-describedby="wa-phone-error">
          </div>
          <span class="wa-error" id="wa-phone-error" aria-live="polite"></span>
        </div>
        <button class="wa-submit" type="submit" aria-disabled="true">${tr('Continuar en WhatsApp', 'Continue on WhatsApp')}</button>
        <p class="wa-error wa-form-error" role="alert"></p>
        <p class="wa-privacy">${tr('Al enviar aceptas nuestra', 'By sending, you accept our')} <a href="${asset('politica-de-privacidad/')}" target="_blank" rel="noopener">${tr('política de privacidad', 'privacy policy')}</a>.</p>
      </form>
      <div class="wa-done" role="status" tabindex="-1">
        <p>${tr('¡Gracias! Ya recibimos tus datos. Si WhatsApp no se abrió, toca el botón:', 'Thanks! We got your details. If WhatsApp didn’t open, tap the button:')}</p>
        <a class="wa-submit" href="#" target="_blank" rel="noopener noreferrer">${tr('Abrir WhatsApp', 'Open WhatsApp')}</a>
      </div>
    </div>
    <button class="wa-fab" type="button" aria-label="${tr('Escríbenos por WhatsApp', 'Message us on WhatsApp')}" aria-expanded="false" aria-controls="wa-panel">
      <img src="${asset('images/iconos/whatsapp-logo.svg')}" alt="" width="64" height="64">
    </button>`;
  document.body.append(widget);

  const panel = widget.querySelector('.wa-panel');
  const fab = widget.querySelector('.wa-fab');
  const closeButton = widget.querySelector('.wa-close');
  const waForm = widget.querySelector('.wa-form');
  const nameInput = widget.querySelector('#wa-name');
  const phoneInput = widget.querySelector('#wa-phone');
  const nameError = widget.querySelector('#wa-name-error');
  const phoneError = widget.querySelector('#wa-phone-error');
  const phoneBox = widget.querySelector('.wa-phone');
  const select = widget.querySelector('.wa-cc-select');
  const submit = waForm.querySelector('.wa-submit');
  const doneLink = widget.querySelector('.wa-done a');
  const desktop = window.matchMedia('(min-width: 768px)');
  let country = PHONE_COUNTRIES[0];
  let openedFrom = 'floating_button';
  let panelOpener = fab;

  const setCountry = (code) => {
    country = PHONE_COUNTRIES.find((c) => c.code === code) || PHONE_COUNTRIES[0];
    select.value = country.code;
    widget.querySelector('.wa-cc-flag').src = asset(`images/banderas/${country.code}.webp`);
    widget.querySelector('.wa-cc-dial').textContent = country.dial;
    phoneInput.placeholder = country.example;
  };
  setCountry(PHONE_COUNTRIES[0].code);

  const cleanName = () => nameInput.value.replace(/\s+/g, ' ').trim();
  // The national number, also when it was typed with the country code in front.
  const nationalDigits = () => {
    let digits = phoneInput.value.replace(/\D/g, '');
    const dial = country.dial.slice(1);
    if (digits.length === dial.length + country.digits && digits.startsWith(dial)) digits = digits.slice(dial.length);
    if (country.code === 'mx' && digits.length === 13 && digits.startsWith('521')) digits = digits.slice(3);
    return digits;
  };
  const nameOk = () => cleanName().length >= 2;
  const phoneOk = () => nationalDigits().length === country.digits;
  const updateSubmit = () => submit.setAttribute('aria-disabled', String(!(nameOk() && phoneOk())));

  const showErrors = () => {
    const n = nameOk();
    const p = phoneOk();
    nameInput.classList.toggle('is-invalid', !n);
    phoneBox.classList.toggle('is-invalid', !p);
    nameInput.setAttribute('aria-invalid', String(!n));
    phoneInput.setAttribute('aria-invalid', String(!p));
    nameError.textContent = n ? '' : tr('Escribe tu nombre.', 'Enter your name.');
    phoneError.textContent = p ? '' : tr(`Escribe tu número a ${country.digits} dígitos.`, `Enter your ${country.digits}-digit number.`);
    if (!n) nameInput.focus();
    else if (!p) phoneInput.focus();
    return n && p;
  };

  select.addEventListener('change', () => { setCountry(select.value); updateSubmit(); phoneInput.focus(); });
  [nameInput, phoneInput].forEach((input) => input.addEventListener('input', () => {
    const ok = input === nameInput ? nameOk() : phoneOk();
    if (ok && input.getAttribute('aria-invalid') === 'true') {
      input.setAttribute('aria-invalid', 'false');
      (input === nameInput ? nameInput : phoneBox).classList.remove('is-invalid');
      (input === nameInput ? nameError : phoneError).textContent = '';
    }
    updateSubmit();
  }));
  waForm.addEventListener('focusin', () => track('form_start', { form_id: 'widget_whatsapp' }), { once: true });

  const isOpen = () => fab.getAttribute('aria-expanded') === 'true';
  const openPanel = (source, opener = fab) => {
    if (isOpen()) return;
    openedFrom = source;
    panelOpener = opener;
    panel.hidden = false;
    fab.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (isOpen()) panel.classList.add('is-open');
    }));
    track('whatsapp_widget_open', { widget_source: source, form_origin: topic });
    updateSubmit();
    // On a phone the keyboard should not pop up as soon as it opens.
    setTimeout(() => {
      if (!isOpen()) return;
      (desktop.matches && !panel.classList.contains('is-sent') ? nameInput : closeButton).focus({ preventScroll: true });
    }, 260);
  };
  const closePanel = (returnFocus = true) => {
    if (!isOpen()) return;
    panel.classList.remove('is-open');
    fab.setAttribute('aria-expanded', 'false');
    if (returnFocus) (panelOpener.getClientRects().length ? panelOpener : fab).focus({ preventScroll: true });
    setTimeout(() => { if (!isOpen()) panel.hidden = true; }, 220);
  };

  fab.addEventListener('click', () => (isOpen() ? closePanel() : openPanel('floating_button')));
  closeButton.addEventListener('click', () => closePanel());
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && isOpen()) closePanel(); });
  document.addEventListener('click', (event) => { if (isOpen() && !widget.contains(event.target)) closePanel(false); });

  // Marked CTAs and WhatsApp links open the same form.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-wa-open], a[href*="api.whatsapp.com"], a[href*="wa.me/"]');
    if (!link || widget.contains(link)) return;
    if (link.hasAttribute('data-wa-open') && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    event.preventDefault();
    event.stopPropagation();
    // A link in the phone menu closes the menu (this stops the menu's own click handler), and
    // focus goes back to the hamburger when the form closes, since the link is hidden then.
    const inMenu = navigation.contains(link) && menu.getAttribute('aria-expanded') === 'true';
    if (inMenu) menu.setAttribute('aria-expanded', 'false');
    // A card in a desktop dropdown ("Auditoría gratuita") closes the dropdown, and focus goes back
    // to its toggle when the form closes.
    const openToggle = !inMenu && link.closest('.nav-group')?.querySelector('.nav-group-toggle[aria-expanded="true"]');
    if (openToggle) openToggle.setAttribute('aria-expanded', 'false');
    openPanel(link.dataset.waOpen || 'page_link', inMenu ? menu : openToggle || link);
  }, true);

  const whatsappUrl = (name, phone) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent((EN ? [
    `Hi, Activo Medical! I'm interested in ${topic.charAt(0).toLowerCase()}${topic.slice(1)}.`,
    '',
    `• Name: ${name}`,
    `• Phone: ${phone}`,
    ...(practice ? [`• Specialty: ${practice}`] : []),
  ] : [
    `¡Hola, Activo Medical! Me interesa ${topic.charAt(0).toLowerCase()}${topic.slice(1)}${city ? ` en ${city.name}` : ''}.`,
    '',
    `• Nombre: ${name}`,
    `• Teléfono: ${phone}`,
    ...(practice ? [`• Especialidad: ${practice}`] : []),
  ]).join('\n'))}`;

  const formError = waForm.querySelector('.wa-form-error');
  waForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled || waForm.elements._gotcha.value || !showErrors()) return;
    submit.disabled = true;
    submit.textContent = tr('Verificando…', 'Verifying…');
    formError.textContent = '';
    const name = cleanName();
    const digits = nationalDigits();
    const grouped = digits.length === 10 ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}` : digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    const phone = `${country.dial} ${grouped}`;
    const url = whatsappUrl(name, phone);
    try {
      await submitVerifiedLead('whatsapp', submit, {
        firstname: name,
        phone,
        country: country.name,
        topic,
        city: city?.name || '',
        especialidad: practice,
        date: new Date().toLocaleString(tr('es-MX', 'en-US'), { timeZone: city?.tz || 'America/Tijuana' }),
      });
    } catch (error) {
      formError.textContent = error.message;
      return;
    } finally {
      submit.disabled = false;
      submit.textContent = tr('Continuar en WhatsApp', 'Continue on WhatsApp');
    }
    track('whatsapp_widget_submit_success', { form_id: 'widget_whatsapp', form_origin: openedFrom });
    doneLink.href = url;
    panel.classList.add('is-sent');
    widget.querySelector('.wa-done').focus({ preventScroll: true });
    if (!desktop.matches || navigator.userActivation?.isActive) {
      track('whatsapp_click_verified', { button_location: 'widget', button_text: submit.textContent.trim() });
      if (desktop.matches) window.open(url, '_blank', 'noopener');
      else location.href = url;
    }
  });

  // Phone keyboard: keep the form above it while typing.
  const viewport = window.visualViewport;
  const phoneSize = window.matchMedia('(max-width: 767px)');
  const fitToKeyboard = () => {
    const typing = phoneSize.matches && isOpen() && [nameInput, phoneInput, select].includes(document.activeElement);
    widget.classList.toggle('is-typing', typing);
    if (!typing) { widget.style.removeProperty('--wa-kb'); widget.style.removeProperty('--wa-vh'); return; }
    const keyboard = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
    widget.style.setProperty('--wa-kb', `${Math.round(keyboard)}px`);
    widget.style.setProperty('--wa-vh', `${Math.round(viewport ? viewport.height : window.innerHeight)}px`);
  };
  viewport?.addEventListener('resize', fitToKeyboard);
  viewport?.addEventListener('scroll', fitToKeyboard);
  [nameInput, phoneInput].forEach((input) => {
    input.addEventListener('focus', fitToKeyboard);
    input.addEventListener('blur', () => setTimeout(fitToKeyboard, 300));
  });
})();
