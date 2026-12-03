import '@fontsource-variable/vazirmatn';
import '@fontsource-variable/manrope';
import './experience.css';
import { icon } from './icons';
import type { BirthdayScene, StudioState, Tool } from './scene';

type View = 'gate' | 'paywall' | 'welcome' | 'experience';
const ingredients: { id: Tool; name: string; note: string; color: string; icon: string }[] = [
  { id: 'chocolate', name: 'شکلات', note: 'تلخ و براق', color: '#683d2b', icon: 'drop' },
  { id: 'cream', name: 'خامه', note: 'نرم و ابری', color: '#f4ead5', icon: 'cream' },
  { id: 'caramel', name: 'کارامل', note: 'طلایی و شیرین', color: '#ce9343', icon: 'drop' },
  { id: 'sprinkles', name: 'ترافل', note: 'یک مشت شادی', color: '#cf9caa', icon: 'sprinkles' },
];
const colors = [
  { value: '#a12d43', name: 'آلبالویی' }, { value: '#ec929b', name: 'صورتی' },
  { value: '#9fa98b', name: 'پسته‌ای' }, { value: '#ad95c8', name: 'یاسی' },
  { value: '#efe0c6', name: 'صدفی' }, { value: '#25272e', name: 'مشکی' },
];
const chapters = [
  { id: 'reveal', short: 'کشف', title: 'اول، شام مخصوصت رو ببین.', description: 'قرار نبود شام تولدت معمولی باشه. مدل رو بچرخون و از هر زاویه، پیشنهاد ویژهٔ امشب رو تماشا کن.', task: 'مدل رو لمس کن و بکش تا بچرخه.', next: 'بریم سراغ چاشنی‌ها', hint: 'با دو انگشت یا چرخ موس، نزدیک‌تر شو.' },
  { id: 'decorate', short: 'چاشنی', title: 'حالا نوبت چاشنی‌هاست.', description: 'شکلات، خامه یا کارامل؟ یک مزه انتخاب کن و روی مدل بریز؛ این شام دستور پخت نداره، سلیقهٔ خودت رو داره.', task: 'اولین چاشنی رو روی مدل بریز.', next: 'بریم سراغ تزئین آخر', hint: 'برای عوض‌کردن زاویه، حالت چرخاندن رو بزن.' },
  { id: 'polish', short: 'امضا', title: 'تزئین آخر، به رنگ خودت.', description: 'شام مخصوصت یک امضای آخر کم داره. رنگ دلخواهت رو انتخاب کن و مدل رو لمس کن تا ناخن‌ها رنگ بگیرن.', task: 'یک رنگ انتخاب کن و مدل رو لمس کن.', next: 'حالا وقت عکسِ شامه', hint: 'رنگ رو دوست نداشتی؟ یک رنگ دیگه امتحان کن.' },
  { id: 'photo', short: 'خاطره', title: 'قبل از اولین لقمه، یک عکس.', description: 'زاویهٔ دلخواهت رو انتخاب کن و از شام مخصوص امشب عکس بگیر؛ این یکی توی منوی هیچ رستورانی پیدا نمی‌شه.', task: 'قاب رو تنظیم کن و عکس بگیر.', next: 'عکس یادگاری بگیر', hint: 'عکس فقط روی دستگاهت ساخته می‌شه.' },
] as const;

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div class="ambient ambient-gold" aria-hidden="true"></div><div class="ambient ambient-blue" aria-hidden="true"></div><div class="film-grain" aria-hidden="true"></div>
  <header class="site-header shell">
    <a class="brand" href="#" id="brand-link" aria-label="دعوت‌نامهٔ شام امیرعلی"><span class="brand-symbol">${icon('star')}</span><span><strong>فقط برای امیرعلی.</strong><small lang="en" dir="ltr">A VERY PERSONAL DINNER</small></span></a>
    <div class="header-right"><span class="private-label">${icon('lock')} دعوت‌نامهٔ خصوصی</span><button class="icon-button" id="sound-toggle" aria-label="روشن کردن صدا" aria-pressed="false" title="صدا">${icon('muted')}</button><button class="icon-button" id="help-open" aria-label="راهنمای تجربه" title="راهنما" hidden>${icon('help')}</button></div>
  </header>

  <main>
    <section class="screen gate-screen shell" id="gate-screen" aria-label="ورودی دعوت‌نامهٔ شام"><div class="invitation-orbit" aria-hidden="true"><span class="orbit-star">✳</span><div class="orbit-circle"></div><div class="orbit-circle orbit-tilt"></div><span class="orbit-word" lang="en">ONE NAME.<br>ONE TABLE.</span></div><p class="gate-background-note">این میز فقط برای یک نفر رزرو شده.</p></section>

    <section class="screen paywall-screen shell" id="paywall-screen" aria-labelledby="paywall-title" hidden>
      <div class="paywall-copy"><span class="eyebrow">دعوت‌نامه پیدا نشد / کنجکاوی پیدا شد</span><h1 id="paywall-title" tabindex="-1">امیرعلی نیستی؟<br><em>پس شام گرون شد.</em></h1><p>برای ناخونک‌زدن به شام بقیه، باید مشترک باشی.<br>بله، ما هم از این تصمیم متعجبیم.</p><button class="text-button" id="paywall-back">${icon('chevron')} برگردیم به همون سؤال اول</button></div>
      <article class="subscription-card" aria-labelledby="plan-title"><div class="plan-top"><span class="plan-icon">${icon('lock')}</span><span class="plan-badge">واقعاً لازم نبود تا اینجا بیای</span></div><span class="eyebrow" lang="en" dir="ltr">UNREASONABLY EXCLUSIVE</span><h2 id="plan-title">اشتراکِ فضولی پلاس</h2><p class="plan-description">برای کسی که امیرعلی نیست، ولی اصرار داره.</p><div class="plan-price"><bdi>۹٬۹۹۹٬۹۹۹٬۹۹۹</bdi><span>تومان <small>/ ماهانه، ناقابل</small></span></div><ul class="plan-features"><li>${icon('check')} اجازهٔ رسمی برای گفتن «فقط داشتم نگاه می‌کردم»</li><li>${icon('check')} پشتیبانی ویژه از تصمیم‌های غیرمنطقی</li><li>${icon('check')} سهم شما از شام امشب: فقط تماشا</li></ul><button class="primary-button full-width" id="fake-subscribe">با این قیمت، منصرف شدم ${icon('arrow')}</button><p class="payment-disclaimer">این صفحه شوخی تولده؛ پرداخت واقعی و دریافت اطلاعات بانکی نداریم.</p></article>
    </section>

    <section class="screen welcome-screen shell" id="welcome-screen" aria-labelledby="welcome-title" hidden>
      <div class="welcome-copy"><span class="eyebrow"><i></i> میزت رزرو شده. خوش اومدی، امیرعلی.</span><h1 id="welcome-title" tabindex="-1">شام امشب،<br>با عطر جوراب<br>و <em>چاشنیِ عشق</em><br>برای امیرعلی<span class="inline-star" aria-hidden="true">✳</span></h1><p>امشب خودت سرآشپزی.<br>روکش رو کنار بزن؛ بعد با سلیقهٔ خودت مزه‌دارش کن.</p><button class="primary-button welcome-start" id="start-button">شامم رو سرو کن ${icon('arrow')}</button><button class="text-button identity-change" id="identity-change">صبر کن، شاید امیرعلی نباشم</button></div>
      <div class="gift-universe" id="gift-universe"><div class="gift-halo" aria-hidden="true"></div><span class="gift-float float-one" aria-hidden="true">✦</span><span class="gift-float float-two" aria-hidden="true">✧</span><span class="gift-orbit-caption" lang="en" dir="ltr" aria-hidden="true">NOT YOUR USUAL BIRTHDAY DINNER.</span>
        <button class="gift-hitarea" id="gift-button" aria-label="سرو شام مخصوص امیرعلی" aria-describedby="gift-status"><span class="gift-perspective" aria-hidden="true"><span class="gift-box">
          <span class="gift-core-glow"></span><span class="gift-face gift-front"></span><span class="gift-face gift-side"></span><span class="gift-face gift-back"></span><span class="gift-face gift-left"></span><span class="gift-face gift-bottom"></span>
          <span class="gift-paper paper-front"><span dir="ltr">A.</span></span><span class="gift-paper paper-side"></span><span class="gift-paper paper-left"></span>
          <span class="gift-lid"><span class="gift-face gift-top"></span><span class="gift-lid-edge lid-front"></span><span class="gift-lid-edge lid-side"></span><span class="gift-ribbon ribbon-top"></span><span class="gift-bow bow-one"></span><span class="gift-bow bow-two"></span><span class="gift-knot"></span></span>
          <span class="gift-ribbon ribbon-front"></span><span class="gift-ribbon ribbon-side"></span>
        </span></span></button>
        <div class="gift-motes" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<i style="--mote-x:${Math.cos(i * Math.PI / 6) * (100 + i * 6)}px;--mote-y:${-70 - Math.sin(i * Math.PI / 6) * 90 - i * 9}px;--mote-delay:${i * 35}ms"></i>`).join('')}</div><div class="gift-floor" aria-hidden="true"></div><span class="gift-caption" id="gift-status" role="status" aria-live="polite">با عشق آماده شده.<br><strong>بزن تا شام مخصوصت سرو بشه.</strong></span>
      </div>
    </section>

    <section class="screen experience-screen shell" id="experience-screen" aria-label="تجربهٔ مرحله‌به‌مرحلهٔ شام تولد" hidden>
      <div class="journey-top"><button class="text-button back-button" id="back-button">${icon('chevron')} <span>برگشت</span></button><ol class="chapter-progress" aria-label="مراحل تجربه">${chapters.map((chapter, index) => `<li><button class="chapter-step" data-chapter="${index}" ${index > 0 ? 'disabled' : ''} ${index === 0 ? 'aria-current="step"' : ''}><span class="chapter-step-number">${new Intl.NumberFormat('fa').format(index + 1)}</span><span>${chapter.short}</span></button></li>`).join('')}</ol><span class="journey-edition" lang="en" dir="ltr">THE BIRTHDAY DINNER</span></div>
      <div class="chapter-layout">
        <aside class="chapter-sidebar">
          <div class="chapter-heading" id="chapter-heading"><div class="eyebrow"><span id="chapter-counter">فصل اول / چهار</span><span class="small-rule"></span></div><h1 id="chapter-title" tabindex="-1">اول، شام مخصوصت رو ببین.</h1><p class="chapter-description" id="chapter-description"></p></div>
          <div class="chapter-controls" id="chapter-controls">
            <div class="reveal-note step-panel" id="reveal-panel"><span class="control-symbol">${icon('rotate')}</span><div><strong>این شام، از هر طرف سورپرایزه.</strong><p>یک بار بچرخونش تا بریم سراغ چاشنی‌ها.</p></div></div>
            <div class="step-panel" id="decorate-panel" hidden><div class="section-label"><span>چاشنیِ شام امشب رو انتخاب کن</span><small>۰۱ — ۰۴</small></div><div class="ingredient-tools" role="group" aria-label="مواد تزئین">${ingredients.map((ingredient) => `<button class="ingredient-button" data-tool="${ingredient.id}" aria-pressed="false"><span class="ingredient-object ingredient-${ingredient.id}" style="--ingredient:${ingredient.color}">${icon(ingredient.icon)}</span><strong>${ingredient.name}</strong><small>${ingredient.note}</small><i>${icon('check')}</i></button>`).join('')}</div></div>
            <div class="step-panel" id="polish-panel" hidden><div class="section-label"><span>رنگِ امروزت چیه؟</span><small id="color-name">آلبالویی</small></div><div class="color-swatches" role="group" aria-label="رنگ لاک">${colors.map((color, index) => `<button class="color-swatch ${index === 0 ? 'is-selected' : ''}" data-color="${color.value}" data-color-name="${color.name}" style="--swatch:${color.value}" aria-label="لاک ${color.name}" aria-pressed="${index === 0}">${icon('check')}</button>`).join('')}</div><p class="color-note">${icon('polish')} با لمس مدل، رنگ روی ناخن‌ها می‌شینه.</p></div>
            <div class="step-panel photo-note" id="photo-panel" hidden><span class="control-symbol">${icon('camera')}</span><div><strong>قاب شام امشبت آماده‌ست.</strong><p>عکس با اندازهٔ ۱۲۰۰ × ۱۴۴۰ ذخیره می‌شه؛ فقط روی دستگاه خودت.</p></div></div>
            <div class="editing-controls" id="editing-controls" hidden><div class="mode-switch" role="group" aria-label="حالت تعامل"><button data-mode="decorate" aria-pressed="false">${icon('drop')} تزئین</button><button data-mode="rotate" aria-pressed="true">${icon('rotate')} چرخاندن</button></div><div class="history-actions"><button class="icon-button" id="undo-button" aria-label="برگرداندن آخرین تغییر" title="یک قدم عقب" disabled>${icon('undo')}</button><button class="icon-button" id="clear-button" aria-label="پاک کردن همهٔ تزئینات" title="پاک کردن همه" disabled>${icon('reset')}</button></div></div>
            <div class="mission-card" role="status" aria-live="polite"><span class="mission-dot" id="mission-dot"></span><span id="mission-text">مدل رو لمس کن و بکش تا بچرخه.</span><span class="mission-check" id="mission-check" hidden>${icon('check')}</span></div>
          </div>
          <div class="chapter-navigation"><button class="primary-button full-width" id="next-button" disabled><span id="next-label">بریم سراغ چاشنی‌ها</span>${icon('arrow')}</button><button class="text-button skip-button" id="skip-button" disabled>فعلاً این مرحله رو رد کن</button><span class="chapter-hint" id="chapter-hint"></span></div>
        </aside>

        <div class="cinema-stage" id="stage"><div class="stage-topline"><span class="live-label"><i></i> یک شام، فقط برای تو</span><span class="stage-serial" lang="en" dir="ltr">PRIVATE TABLE — 01</span></div><div class="scene-mount" id="scene-mount" role="img" aria-label="مدل سه‌بعدی تعاملی؛ برای چرخاندن روی مدل بکشید"></div><div class="stage-vignette" aria-hidden="true"></div><span class="stage-watermark" aria-hidden="true">A.</span><div class="scene-loading" id="scene-loading" role="status"><span class="loading-star">✳</span><strong>شام مخصوصت داره آماده می‌شه…</strong><span>در حال آماده‌کردن میز و نورهای امشب</span></div><div class="stage-actions"><button class="icon-button" id="camera-reset" aria-label="برگرداندن زاویهٔ دوربین" title="زاویهٔ اولیه">${icon('rotate')}</button><button class="icon-button" id="photo-button" aria-label="گرفتن عکس یادگاری" title="عکس یادگاری" hidden disabled>${icon('camera')}</button></div><div class="stage-bottomline"><span class="stage-hint" id="stage-hint">${icon('hand')} بکش و کشف کن</span><span class="stage-detail" lang="en" dir="ltr">360° / REALTIME 3D</span></div><div class="reveal-flash" id="reveal-flash" aria-hidden="true"></div></div>
      </div>
    </section>
  </main>

  <footer class="site-footer shell"><span>برای امیرعلی، با عشق و یک منوی غیرمعمول ${icon('heart')}</span><span lang="en" dir="ltr">ONE PERSON. ONE UNREPEATABLE DINNER.</span></footer>
  <div class="toast" id="toast" role="status" aria-live="polite"></div><div class="confetti-container" id="confetti" aria-hidden="true"></div><div class="gift-transition" id="gift-transition" aria-hidden="true" hidden></div>

  <dialog class="identity-dialog modal" id="identity-dialog" aria-labelledby="identity-title" aria-describedby="identity-description"><span class="identity-seal">${icon('lock')}</span><span class="eyebrow">قبل از سرو شام…</span><h2 id="identity-title">تو امیرعلی هستی؟</h2><p id="identity-description">این میز فقط برای یک نفر رزرو شده.<br>بذار مطمئن شیم مهمون ویژه خودتی.</p><button class="primary-button full-width" id="identity-yes" autofocus>آره هستم ${icon('arrow')}</button><button class="secondary-button full-width" id="identity-no">نه نیستم</button><span class="identity-footnote" lang="en" dir="ltr">THE RIGHT PERSON. THE RIGHT KIND OF TROUBLE.</span></dialog>
  <dialog class="modal" id="help-dialog" aria-labelledby="help-title"><button class="icon-button modal-close" data-close="help-dialog" aria-label="بستن راهنما">${icon('close')}</button><span class="eyebrow">هر بار، فقط یک قدم</span><h2 id="help-title">منوی امشب رو خودت بساز.</h2><ol class="help-steps"><li><span>۱</span><div><strong>کشف کن.</strong><p>مدل رو با کشیدن بچرخون. با دو انگشت یا چرخ موس نزدیک‌تر شو.</p></div></li><li><span>۲</span><div><strong>مزه‌دار کن.</strong><p>در هر فصل فقط ابزار همون فصل ظاهر می‌شه. برای ریختن مواد روی مدل نگه دار؛ برای تغییر زاویه حالت چرخاندن رو انتخاب کن.</p></div></li><li><span>۳</span><div><strong>ادامه بده.</strong><p>بعد از انجام هر کار، دکمهٔ ادامه فعال می‌شه. اگر خواستی، می‌تونی از یک مرحله رد بشی یا به فصل‌های قبلی برگردی.</p></div></li></ol><button class="primary-button full-width" data-close="help-dialog">برگردیم سر میز ${icon('arrow')}</button></dialog>
  <dialog class="modal photo-modal" id="photo-dialog" aria-labelledby="photo-title"><button class="icon-button modal-close" data-close="photo-dialog" aria-label="بستن عکس">${icon('close')}</button><span class="eyebrow">یک خاطرهٔ تکرارنشدنی</span><h2 id="photo-title">شام امشب، با امضای خودت.</h2><img id="photo-preview" alt="عکس یادگاری شام مخصوص تولد امیرعلی"/><div class="photo-modal-actions"><button class="primary-button" id="download-button">${icon('download')} ذخیرهٔ عکس</button><button class="secondary-button" id="share-button" hidden>${icon('share')} اشتراک‌گذاری</button></div><p class="modal-small">تولدت مبارک، امیرعلی. نوش جانِ این همه خاطره.</p></dialog>
  <dialog class="modal confirm-modal" id="clear-dialog" aria-labelledby="clear-title"><span class="identity-seal">${icon('reset')}</span><h2 id="clear-title">از یک جای تمیز شروع کنیم؟</h2><p>تزئینات پاک می‌شن؛ فصل‌هایی که باز کردی، باز می‌مونن.</p><div class="confirm-actions"><button class="primary-button" id="confirm-clear">آره، پاک کن</button><button class="secondary-button" data-close="clear-dialog">نه، همین خوبه</button></div></dialog>
`;

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view: View = 'gate';
let admitted = false;
let chapter = 0;
let furthestChapter = 0;
let ready = false;
let openingGift = false;
let giftOpeningRun = 0;
const giftAnimations = new Set<Animation>();
let studio: BirthdayScene | undefined;
let bootPromise: Promise<void> | undefined;
let selectedTool: Tool = 'chocolate';
let selectedColor = colors[0].value;
const completed = new Set<number>();
let toastTimer: ReturnType<typeof setTimeout>;
function toast(message: string) { $('#toast').textContent = message; $('#toast').classList.add('is-visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('is-visible'), 3400); }

let audioEnabled = false;
let audioContext: AudioContext | undefined;
function sound(celebrate = false) {
  if (!audioEnabled) return;
  audioContext ??= new AudioContext();
  void audioContext.resume();
  (celebrate ? [392, 493.88, 587.33, 783.99] : [587.33]).forEach((frequency, index) => {
    const oscillator = audioContext!.createOscillator(), gain = audioContext!.createGain();
    const start = audioContext!.currentTime + index * 0.12;
    oscillator.type = 'sine'; oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(0.035, start + 0.02); gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
    oscillator.connect(gain).connect(audioContext!.destination); oscillator.start(start); oscillator.stop(start + 0.38);
  });
}
function confetti() {
  if (reducedMotion) return;
  const shades = ['#d6b67f', '#f3eadb', '#8a9fae', '#a77a65'];
  for (let i = 0; i < 42; i++) {
    const piece = document.createElement('i');
    piece.style.cssText = `--x:${Math.random() * 100}vw;--delay:${Math.random() * 0.5}s;--turn:${Math.random() * 900}deg;--drift:${(Math.random() - 0.5) * 200}px;background:${shades[i % shades.length]}`;
    $('#confetti').append(piece); piece.addEventListener('animationend', () => piece.remove(), { once: true });
  }
}

function showView(next: View, pushHistory = true) {
  if (openingGift) cancelGiftOpening();
  if ((next === 'welcome' || next === 'experience') && !admitted) next = 'gate';
  view = next;
  document.querySelectorAll<HTMLElement>('.screen').forEach((screen) => { screen.hidden = screen.id !== `${next}-screen`; });
  document.body.dataset.screen = next;
  if (next !== 'experience') studio?.setMode('rotate');
  $('#help-open').hidden = next !== 'experience';
  const gate = $<HTMLDialogElement>('#identity-dialog');
  if (next === 'gate') { if (!gate.open) gate.showModal(); }
  else if (gate.open) gate.close();
  if (pushHistory) history.pushState({ birthdayView: next, chapter }, '', `#${next === 'experience' ? chapters[chapter].id : next}`);
  window.scrollTo({ top: 0, behavior: 'instant' });
  const title = $(`#${next}-screen`).querySelector<HTMLElement>('h1');
  if (title) title.focus({ preventScroll: true });
}

function updateNavigation() {
  const done = completed.has(chapter);
  $('#next-button').toggleAttribute('disabled', !ready || (chapter !== 3 && !done));
  $('#skip-button').toggleAttribute('disabled', !ready);
  $('#skip-button').hidden = chapter === 3;
  $('#mission-dot').classList.toggle('is-complete', done);
  $('#mission-check').hidden = !done;
  $('#mission-text').textContent = done ? (chapter === 3 ? 'این خاطره آمادهٔ نگه‌داشتنه.' : 'خودشه! هر وقت خواستی، ادامه بده.') : chapters[chapter].task;
  $('#next-label').textContent = chapters[chapter].next;
  document.querySelectorAll<HTMLButtonElement>('[data-chapter]').forEach((button) => {
    const index = Number(button.dataset.chapter);
    button.disabled = index > furthestChapter;
    button.toggleAttribute('aria-current', index === chapter);
    if (index === chapter) button.setAttribute('aria-current', 'step');
    button.classList.toggle('is-complete', completed.has(index));
  });
}

function onInteraction(kind: 'rotate' | 'decorate' | 'polish') {
  const index = kind === 'rotate' ? 0 : kind === 'decorate' ? 1 : 2;
  if (!completed.has(index)) { completed.add(index); updateNavigation(); }
}
function updateStudio(state: StudioState) {
  $('#undo-button').toggleAttribute('disabled', !state.canUndo);
  $('#clear-button').toggleAttribute('disabled', !state.hasDecorations);
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode)));
  $('#stage-hint').innerHTML = state.mode === 'rotate' ? `${icon('hand')} بکش و کشف کن` : `${icon(state.tool === 'polish' ? 'polish' : 'drop')} ${state.tool === 'polish' ? 'مدل رو لمس کن؛ رنگ رو ببین' : state.tool === 'sprinkles' ? 'لمس کن و شادی بپاش' : 'نگه دار، بریز، حرکت بده'}`;
}

async function boot() {
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    try {
      const { BirthdayScene } = await import('./scene');
      studio = new BirthdayScene($('#scene-mount'), updateStudio, toast, onInteraction);
      await studio.load();
      ready = true;
      $('#scene-loading').classList.add('is-loaded');
      $('#stage').classList.add('is-ready');
      $('#photo-button').removeAttribute('disabled');
      applyChapterScene();
      updateNavigation();
      if (import.meta.env.DEV) Object.assign(window, { __birthdayStudio: { getState: () => ({ ...studio!.getDiagnostics(), view, chapter, furthestChapter, completed: [...completed], openingGift }), getPaintPoint: () => studio!.getPaintPoint(), dispose: () => studio!.dispose() } });
    } catch (error) {
      console.error('Birthday experience failed to load:', error);
      $('#scene-loading').innerHTML = `<span class="loading-star">✳</span><strong>شام هنوز آماده نشده.</strong><span>مرورگر باید WebGL 2 رو پشتیبانی کنه.</span><button class="secondary-button" id="retry-button">دوباره امتحان کن</button>`;
      $('#retry-button').addEventListener('click', () => location.reload());
      toast('بارگذاری مدل انجام نشد؛ می‌تونی دوباره تلاش کنی.');
    }
  })();
  return bootPromise;
}
function applyChapterScene() {
  if (!ready || !studio) return;
  if (chapter === 1) studio.setTool(selectedTool);
  else if (chapter === 2) { studio.setNailColor(selectedColor); studio.setTool('polish'); }
  else studio.setMode('rotate');
  studio.focusChapter(chapters[chapter].id);
}
function showChapter(index: number, pushHistory = true) {
  chapter = Math.max(0, Math.min(3, index));
  furthestChapter = Math.max(furthestChapter, chapter);
  showView('experience', pushHistory);
  document.body.dataset.chapter = chapters[chapter].id;
  $('#chapter-title').textContent = chapters[chapter].title;
  $('#chapter-description').textContent = chapters[chapter].description;
  $('#chapter-counter').textContent = `فصل ${['اول', 'دوم', 'سوم', 'چهارم'][chapter]} / چهار`;
  $('#chapter-hint').textContent = chapters[chapter].hint;
  ['reveal', 'decorate', 'polish', 'photo'].forEach((id, i) => { $(`#${id}-panel`).hidden = chapter !== i; });
  $('#editing-controls').hidden = chapter !== 1 && chapter !== 2;
  $('#photo-button').hidden = chapter !== 3;
  $('#chapter-title').focus({ preventScroll: true });
  if (!reducedMotion) $('#chapter-heading').animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 550, easing: 'cubic-bezier(.2,.7,.2,1)' });
  applyChapterScene();
  updateNavigation();
  void boot();
}

function resetGift() {
  $('#gift-universe').classList.remove('is-opening');
  $('#welcome-screen').removeAttribute('aria-busy');
  $('#start-button').removeAttribute('disabled');
  $('#gift-button').removeAttribute('disabled');
  $('#identity-change').removeAttribute('disabled');
  $('#gift-status').innerHTML = 'با عشق آماده شده.<br><strong>بزن تا شام مخصوصت سرو بشه.</strong>';
}
function cancelGiftOpening() {
  openingGift = false;
  giftOpeningRun++;
  for (const animation of giftAnimations) animation.cancel();
  giftAnimations.clear();
  $('#gift-transition').hidden = true;
  resetGift();
}
async function openGift() {
  if (openingGift || view !== 'welcome' || !admitted) return;
  openingGift = true;
  const run = ++giftOpeningRun;
  const box = $('#gift-button').getBoundingClientRect();
  const origin = `${box.left + box.width / 2}px ${box.top + box.height / 2}px`;
  const transition = $('#gift-transition');
  transition.style.setProperty('--gift-origin', origin);
  transition.hidden = false;
  $('#welcome-screen').setAttribute('aria-busy', 'true');
  for (const id of ['start-button', 'gift-button', 'identity-change']) $(`#${id}`).setAttribute('disabled', '');
  $('#gift-status').textContent = 'روکش کنار می‌ره… شام مخصوصت داره سرو می‌شه.';
  $('#gift-universe').classList.add('is-opening');
  // Loading begins only after an intentional open, while the wrapping is moving.
  void boot();
  sound();
  const cover = transition.animate(reducedMotion ? [{ opacity: 0 }, { opacity: 1 }] : [
    { opacity: 0, clipPath: `circle(0px at ${origin})`, offset: 0 },
    { opacity: 0, clipPath: `circle(25px at ${origin})`, offset: 0.76 },
    { opacity: 1, clipPath: `circle(36px at ${origin})`, offset: 0.82, easing: 'cubic-bezier(.45,0,.2,1)' },
    { opacity: 1, clipPath: `circle(150vmax at ${origin})`, offset: 1 },
  ], { duration: reducedMotion ? 160 : 3600, easing: reducedMotion ? 'ease-out' : 'linear', fill: 'forwards' });
  giftAnimations.add(cover);
  try {
    await cover.finished;
    if (run !== giftOpeningRun || view !== 'welcome') return;
    openingGift = false;
    showChapter(0);
    resetGift();
    sound(true);
    const uncover = transition.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reducedMotion ? 100 : 700, easing: 'ease-out', fill: 'forwards' });
    giftAnimations.add(uncover);
    await uncover.finished;
  } catch (error) {
    if ((error as Error).name !== 'AbortError') console.error('Gift opening failed:', error);
  } finally {
    if (run === giftOpeningRun) {
      for (const animation of giftAnimations) animation.cancel();
      giftAnimations.clear();
      transition.hidden = true;
    }
  }
}

$('#identity-yes').addEventListener('click', () => { admitted = true; showView('welcome'); sound(true); });
$('#identity-no').addEventListener('click', () => { admitted = false; showView('paywall'); sound(); });
$('#paywall-back').addEventListener('click', () => showView('gate'));
$('#fake-subscribe').addEventListener('click', () => showView('gate'));
$('#identity-change').addEventListener('click', () => { admitted = false; showView('gate'); });
$<HTMLDialogElement>('#identity-dialog').addEventListener('cancel', (event) => event.preventDefault());
$<HTMLDialogElement>('#identity-dialog').addEventListener('keydown', (event) => {
  if (event.key !== 'Tab') return;
  if (!event.shiftKey && document.activeElement === $('#identity-no')) { event.preventDefault(); $('#identity-yes').focus(); }
  else if (event.shiftKey && document.activeElement === $('#identity-yes')) { event.preventDefault(); $('#identity-no').focus(); }
});
$('#brand-link').addEventListener('click', (event) => { event.preventDefault(); showView(admitted ? 'welcome' : 'gate'); });
$('#start-button').addEventListener('click', () => void openGift());
$('#gift-button').addEventListener('click', () => void openGift());
$('#next-button').addEventListener('click', () => { if (chapter === 3) void capturePhoto(); else { showChapter(chapter + 1); sound(); } });
$('#skip-button').addEventListener('click', () => { if (chapter < 3 && ready) showChapter(chapter + 1); });
$('#back-button').addEventListener('click', () => { if (chapter > 0) showChapter(chapter - 1); else showView('welcome'); });
document.querySelectorAll<HTMLButtonElement>('[data-chapter]').forEach((button) => button.addEventListener('click', () => { const index = Number(button.dataset.chapter); if (index <= furthestChapter) showChapter(index); }));
document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((button) => button.addEventListener('click', () => {
  selectedTool = button.dataset.tool as Tool;
  studio?.setTool(selectedTool);
  document.querySelectorAll('[data-tool]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
  sound();
}));
document.querySelector<HTMLButtonElement>('[data-tool="chocolate"]')!.setAttribute('aria-pressed', 'true');
document.querySelectorAll<HTMLButtonElement>('[data-color]').forEach((button) => button.addEventListener('click', () => {
  selectedColor = button.dataset.color!;
  studio?.setNailColor(selectedColor);
  studio?.setMode('decorate');
  $('#color-name').textContent = button.dataset.colorName!;
  document.querySelectorAll('[data-color]').forEach((item) => { item.classList.toggle('is-selected', item === button); item.setAttribute('aria-pressed', String(item === button)); });
  sound();
}));
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => button.addEventListener('click', () => studio?.setMode(button.dataset.mode as 'rotate' | 'decorate')));
$('#camera-reset').addEventListener('click', () => studio?.resetCamera());
$('#undo-button').addEventListener('click', () => { studio?.undo(); sound(); });
$('#clear-button').addEventListener('click', () => $<HTMLDialogElement>('#clear-dialog').showModal());
$('#confirm-clear').addEventListener('click', () => { studio?.clear(); completed.delete(1); completed.delete(2); completed.delete(3); updateNavigation(); $<HTMLDialogElement>('#clear-dialog').close(); toast('بوم تمیز شد. از نو، به سبک خودت.'); });
$('#help-open').addEventListener('click', () => $<HTMLDialogElement>('#help-dialog').showModal());
document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach((button) => button.addEventListener('click', () => $<HTMLDialogElement>(`#${button.dataset.close}`).close()));
document.querySelectorAll<HTMLDialogElement>('dialog:not(#identity-dialog)').forEach((dialog) => dialog.addEventListener('click', (event) => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } }));
$('#sound-toggle').addEventListener('click', () => { audioEnabled = !audioEnabled; $('#sound-toggle').setAttribute('aria-pressed', String(audioEnabled)); $('#sound-toggle').setAttribute('aria-label', audioEnabled ? 'خاموش کردن صدا' : 'روشن کردن صدا'); $('#sound-toggle').innerHTML = icon(audioEnabled ? 'sound' : 'muted'); sound(true); });
document.addEventListener('keydown', (event) => { if (view === 'experience' && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !document.querySelector('dialog[open]')) { event.preventDefault(); studio?.undo(); } });
window.addEventListener('popstate', (event: PopStateEvent) => { const state = event.state as { birthdayView?: View; chapter?: number } | null; if (state?.birthdayView === 'experience' && admitted) showChapter(state.chapter ?? 0, false); else showView(state?.birthdayView ?? 'gate', false); });
window.addEventListener('pagehide', (event: PageTransitionEvent) => { cancelGiftOpening(); if (!event.persisted) studio?.dispose(); });

let photoBlob: Blob | undefined, photoURL: string | undefined;
let capturing = false;
async function capturePhoto() {
  if (!ready || !studio || capturing) return;
  capturing = true;
  $('#next-button').setAttribute('disabled', '');
  try {
    const blob = await studio.capture();
    if (photoURL) URL.revokeObjectURL(photoURL);
    photoBlob = blob; photoURL = URL.createObjectURL(blob);
    $<HTMLImageElement>('#photo-preview').src = photoURL;
    const file = new File([blob], 'amirali-birthday.png', { type: 'image/png' });
    $('#share-button').hidden = !navigator.canShare?.({ files: [file] });
    $<HTMLDialogElement>('#photo-dialog').showModal();
    completed.add(3); updateNavigation(); confetti(); sound(true);
  } catch (error) { console.error('Photo capture failed:', error); toast('عکس آماده نشد؛ یک بار دیگه امتحان کن.'); }
  finally { capturing = false; updateNavigation(); }
}
$('#photo-button').addEventListener('click', () => void capturePhoto());
$('#download-button').addEventListener('click', () => { if (!photoURL) return; const anchor = document.createElement('a'); anchor.href = photoURL; anchor.download = 'amirali-birthday.png'; anchor.click(); toast('خاطره‌ات آمادهٔ ذخیره شد.'); });
$('#share-button').addEventListener('click', async () => { if (!photoBlob) return; try { await navigator.share({ files: [new File([photoBlob], 'amirali-birthday.png', { type: 'image/png' })], title: 'یادگاری تولد امیرعلی' }); } catch (error) { if ((error as Error).name !== 'AbortError') toast('اشتراک‌گذاری انجام نشد؛ می‌تونی عکس رو ذخیره کنی.'); } });

history.replaceState({ birthdayView: 'gate', chapter: 0 }, '', location.pathname + location.search);
showView('gate', false);
