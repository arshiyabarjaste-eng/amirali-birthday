import '@fontsource-variable/vazirmatn';
import '@fontsource-variable/manrope';
import './style.css';
import { icon } from './icons';
import { BirthdayScene, type StudioState, type Tool } from './scene';

const tools: { id: Tool; title: string; subtitle: string; icon: string; color: string }[] = [
  { id: 'chocolate', title: 'شکلات', subtitle: 'تلخ، ولی دوست‌داشتنی', icon: 'drop', color: '#6b3523' },
  { id: 'cream', title: 'خامه', subtitle: 'یک ابرِ شیرین', icon: 'cream', color: '#fff9e9' },
  { id: 'caramel', title: 'کارامل', subtitle: 'طلای خوردنی', icon: 'drop', color: '#c9822d' },
  { id: 'sprinkles', title: 'ترافل', subtitle: 'خرده‌ریزهای شادی', icon: 'sprinkles', color: '#ed9d9a' },
  { id: 'polish', title: 'لاک', subtitle: 'یک رنگِ تازه', icon: 'polish', color: '#ac3e42' },
];
const swatches = [
  { color: '#ad3446', name: 'آلبالویی' }, { color: '#f08e94', name: 'صورتی' },
  { color: '#b8b18b', name: 'پسته‌ای' }, { color: '#b8a2d3', name: 'یاسی' },
  { color: '#f7e9d2', name: 'صدفی' }, { color: '#323139', name: 'مشکی' },
];

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div class="page-grain" aria-hidden="true"></div>
  <header class="site-header wrap">
    <a class="brand" href="#" aria-label="استودیوی تولد امیرعلی">
      <span class="brand-mark">${icon('star')}</span>
      <span><strong>تولدت، به سبک خودت.</strong><small lang="en" dir="ltr">AMIRALI'S BIRTHDAY CLUB</small></span>
    </a>
    <div class="header-actions">
      <span class="birthday-pill"><span></span> یک نسخه، فقط برای تو</span>
      <button class="icon-button sound-button" id="sound-toggle" aria-label="روشن کردن صدا" aria-pressed="false" title="صدا">${icon('muted')}</button>
      <button class="icon-button" id="help-open" aria-label="راهنمای بازی" title="راهنمای بازی">${icon('help')}</button>
    </div>
  </header>

  <main class="wrap">
    <section class="birthday-layout" aria-label="هدیهٔ تولد امیرعلی">
      <div class="intro">
        <div class="eyebrow"><span class="tiny-star">✳</span> یک هدیهٔ معمولی نیست <span class="eyebrow-line"></span></div>
        <h1>تقدیم با بوی <br>جوراب مصرف شده <br>و <span class="love-word">کمی عشق<svg viewBox="0 0 280 18" aria-hidden="true"><path d="M4 12Q140-3 276 9M10 16Q140 5 260 13"/></svg></span> <br>برای <span class="name-word">امیرعلی</span><span class="title-star" aria-hidden="true">✳</span></h1>
        <p class="intro-copy">بعضی هدیه‌ها رو باز می‌کنن.<br>این یکی رو باید <strong>حسابی به‌هم بریزی.</strong></p>
        <button class="primary-button start-button" id="start-button">بزن بریم شیرین‌کاری ${icon('arrow')}</button>
        <div class="intro-footnote">${icon('heart')} با کمی بی‌سلیقگی، و کلی دوست‌داشتن.</div>
        <div class="gift-note"><span class="gift-doodle">${icon('gift')}</span><p>امروز روز توئه.<br><strong>اثر هنری بعدی هم مال تو.</strong></p><span class="note-arrow" aria-hidden="true">↙</span></div>
      </div>

      <section class="studio" id="studio" aria-label="استودیوی سه‌بعدی تزئین">
        <div class="stage" id="stage">
          <div class="stage-orbit orbit-one" aria-hidden="true"></div><div class="stage-orbit orbit-two" aria-hidden="true"></div>
          <div class="stage-topline"><span class="studio-label"><i></i> استودیوی شیرین‌کاری</span><span class="edition" dir="ltr">BIRTHDAY EDITION / 01</span></div>
          <div class="scene-mount" id="scene-mount" role="img" aria-label="مدل سه‌بعدی پا؛ برای چرخاندن بکشید و برای تزئین یک ابزار انتخاب کنید"></div>
          <div class="scene-loading" id="scene-loading" role="status"><div class="loading-flower">✳</div><strong>داریم هدیه‌ات رو آماده می‌کنیم…</strong><span>کمی صبر، کمی شکلات</span></div>
          <div class="stage-sticker" aria-hidden="true"><span>۱۰۰٪</span><small>قابلِ خرابکاری</small></div>
          <div class="stage-side-actions">
            <button class="icon-button stage-action" id="camera-reset" aria-label="برگرداندن زاویهٔ دوربین" title="زاویهٔ اولیه">${icon('rotate')}</button>
            <button class="icon-button stage-action" id="photo-button" aria-label="گرفتن عکس یادگاری" title="عکس یادگاری" disabled>${icon('camera')}</button>
          </div>
          <div class="stage-bottomline"><span class="stage-hint" id="stage-hint">${icon('hand')} برای چرخاندن، مدل رو بکش</span><span class="live-badge"><i></i> سه‌بعدی و زنده</span></div>
        </div>

        <div class="workbench">
          <div class="workbench-heading"><div><span class="step-number">۰۱</span><h2>چی روش بریزیم؟</h2></div><span class="optional-label">انتخاب با سرآشپزه!</span></div>
          <div class="tools" role="group" aria-label="انتخاب ابزار تزئین">
            ${tools.map((tool) => `<button class="tool-button" data-tool="${tool.id}" aria-pressed="false" title="${tool.subtitle}"><span class="tool-illustration tool-${tool.id}" style="--ingredient:${tool.color}">${icon(tool.icon)}</span><span>${tool.title}</span><i class="tool-dot"></i></button>`).join('')}
          </div>
          <div class="polish-options" id="polish-options" hidden><span>رنگِ امروزت؟</span><div class="swatches" role="group" aria-label="رنگ لاک">${swatches.map((swatch, i) => `<button class="swatch ${i === 0 ? 'is-selected' : ''}" style="--swatch:${swatch.color}" data-color="${swatch.color}" aria-label="لاک ${swatch.name}" aria-pressed="${i === 0}">${icon('check')}</button>`).join('')}</div></div>
          <div class="workbench-divider"></div>
          <div class="bench-bottom">
            <div class="mode-switch" role="group" aria-label="حالت تعامل"><button data-mode="rotate" aria-pressed="true">${icon('rotate')} چرخاندن</button><button data-mode="decorate" aria-pressed="false">${icon('drop')} تزئین</button></div>
            <div class="history-actions"><button class="icon-button" id="undo-button" aria-label="برگرداندن آخرین تغییر" title="یک قدم عقب" disabled>${icon('undo')}</button><button class="icon-button" id="clear-button" aria-label="پاک کردن همهٔ تزئینات" title="از اول" disabled>${icon('reset')}</button></div>
          </div>
          <p class="tool-instruction" id="tool-instruction">یک ابزار انتخاب کن؛ بعد روی مدل لمس کن و نگه دار.</p>
        </div>
        <button class="photo-cta" id="photo-cta" disabled><span>${icon('camera')} شاهکارت رو قاب بگیر</span><small>عکس یادگاریِ این تولد ${icon('arrow')}</small></button>
      </section>
    </section>

    <section class="little-rules" aria-label="روش بازی"><span class="rules-label">نسخهٔ کوتاهِ راهنما</span><div><span>۰۱</span> انتخاب کن.</div><i>✳</i><div><span>۰۲</span> خوش بگذرون.</div><i>✳</i><div><span>۰۳</span> یادگاری بگیر.</div><span class="rules-note">خوش‌سلیقه بودن اجباری نیست.</span></section>
    <footer class="site-footer"><span>برای امیرعلی، با عشق و اندکی شیطنت ${icon('heart')}</span><span lang="en" dir="ltr">A LITTLE MESS. A LOT OF LOVE.</span></footer>
  </main>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  <div class="confetti-container" id="confetti" aria-hidden="true"></div>

  <dialog class="modal" id="help-dialog" aria-labelledby="help-title"><button class="icon-button modal-close" data-close="help-dialog" aria-label="بستن راهنما">${icon('close')}</button><div class="modal-badge">${icon('star')}</div><span class="eyebrow">هیچ قانونی در کار نیست. تقریباً!</span><h2 id="help-title">سه قدم تا یک شاهکار.</h2><ol class="help-steps"><li><span>۱</span><div><strong>زاویه‌ات رو پیدا کن.</strong><p>در حالت چرخاندن، با کشیدن مدل دورش بچرخ. با دو انگشت یا چرخ موس زوم کن.</p></div></li><li><span>۲</span><div><strong>دست به کار شو.</strong><p>خامه، شکلات یا کارامل رو انتخاب کن و روی مدل نگه دار. برای ترافل ضربه بزن؛ برای لاک، رنگ رو انتخاب کن و مدل رو لمس کن.</p></div></li><li><span>۳</span><div><strong>این لحظه رو نگه دار.</strong><p>با دکمهٔ دوربین عکس بگیر و ذخیره‌اش کن. اگر خراب شد، یک قدم برگرد یا از نو شروع کن.</p></div></li></ol><button class="primary-button full-width" data-close="help-dialog">گرفتم، بریم بسازیم ${icon('arrow')}</button></dialog>
  <dialog class="modal photo-modal" id="photo-dialog" aria-labelledby="photo-title"><button class="icon-button modal-close" data-close="photo-dialog" aria-label="بستن عکس">${icon('close')}</button><span class="eyebrow">یک خاطرهٔ کمی متفاوت</span><h2 id="photo-title">این هم شاهکار امیرعلی.</h2><img id="photo-preview" alt="عکس یادگاری اثر سه‌بعدی تزئین‌شده برای تولد امیرعلی" /><div class="photo-modal-actions"><button class="primary-button" id="download-button">${icon('download')} ذخیرهٔ عکس</button><button class="secondary-button" id="share-button" hidden>${icon('share')} اشتراک‌گذاری</button></div><p class="modal-small">یک تولد. یک اثر هنری. یک خاطرهٔ تکرارنشدنی.</p></dialog>
  <dialog class="modal confirm-modal" id="clear-dialog" aria-labelledby="clear-title"><div class="modal-badge">${icon('reset')}</div><h2 id="clear-title">یک بومِ تمیز؟</h2><p>تمام تزئینات پاک می‌شن تا یک شاهکار تازه بسازی.</p><div class="confirm-actions"><button class="primary-button" id="confirm-clear">آره، از اول</button><button class="secondary-button" data-close="clear-dialog">نه، همین خوبه</button></div></dialog>
`;

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const toastElement = $('#toast');
let toastTimer: ReturnType<typeof setTimeout>;
function toast(message: string) {
  toastElement.textContent = message;
  toastElement.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.remove('is-visible'), 3100);
}

let audioEnabled = false;
let audioContext: AudioContext | undefined;
function sound(celebrate = false) {
  if (!audioEnabled) return;
  audioContext ??= new AudioContext();
  void audioContext.resume();
  const notes = celebrate ? [523.25, 659.25, 783.99, 1046.5] : [660];
  notes.forEach((frequency, index) => {
    const oscillator = audioContext!.createOscillator();
    const gain = audioContext!.createGain();
    const start = audioContext!.currentTime + index * 0.11;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.045, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    oscillator.connect(gain).connect(audioContext!.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.3);
  });
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const container = $('#confetti');
  const colors = ['#bd563b', '#d8a63e', '#a8b997', '#d6a0ad', '#f9e8c9'];
  for (let i = 0; i < 52; i++) {
    const piece = document.createElement('i');
    piece.style.cssText = `--x:${Math.random() * 100}vw;--delay:${Math.random() * 0.7}s;--turn:${Math.random() * 900}deg;--drift:${(Math.random() - 0.5) * 260}px;background:${colors[i % colors.length]};border-radius:${i % 3 === 0 ? '50%' : '1px'}`;
    container.append(piece);
    piece.addEventListener('animationend', () => piece.remove(), { once: true });
  }
}

let studio: BirthdayScene | undefined;
let selectedTool: Tool | null = null;
function updateState(state: StudioState) {
  $('#undo-button').toggleAttribute('disabled', !state.canUndo);
  $('#clear-button').toggleAttribute('disabled', !state.hasDecorations);
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode)));
  const tool = tools.find((item) => item.id === state.tool);
  $('#stage-hint').innerHTML = state.mode === 'rotate' ? `${icon('hand')} برای چرخاندن، مدل رو بکش` : `${icon(state.tool === 'polish' ? 'polish' : 'drop')} ${state.tool === 'polish' ? 'برای رنگ‌کردن ناخن‌ها، مدل رو لمس کن' : state.tool === 'sprinkles' ? 'روی مدل ضربه بزن؛ شادی بپاش' : 'روی مدل نگه دار و بکش'}`;
  $('#tool-instruction').textContent = state.mode === 'rotate' ? 'یک ابزار انتخاب کن؛ بعد روی مدل لمس کن و نگه دار.' : state.tool === 'polish' ? 'رنگ رو انتخاب کن؛ با یک لمس روی مدل، ناخن‌ها رنگ می‌گیرن.' : `${tool?.title ?? 'ابزار'} آماده‌ست؛ ${state.tool === 'sprinkles' ? 'روی مدل ضربه بزن.' : 'روی مدل لمس کن و نگه دار.'}`;
}

async function boot() {
  try {
    studio = new BirthdayScene($('#scene-mount'), updateState, toast);
    await studio.load();
    $('#scene-loading').classList.add('is-loaded');
    $('#stage').classList.add('is-ready');
    $('#photo-button').removeAttribute('disabled');
    $('#photo-cta').removeAttribute('disabled');
    if (import.meta.env.DEV) {
      Object.assign(window, { __birthdayStudio: { getState: () => studio!.getDiagnostics(), getPaintPoint: () => studio!.getPaintPoint() } });
    }
  } catch (error) {
    console.error('Birthday studio failed to load:', error);
    $('#scene-loading').innerHTML = `<div class="loading-flower">✳</div><strong>مدل هنوز آماده نشده.</strong><span>اتصال و پشتیبانی WebGL مرورگرت رو بررسی کن.</span><button class="secondary-button" id="retry-button">دوباره تلاش کن</button>`;
    $('#retry-button').addEventListener('click', () => location.reload());
    toast('بارگذاری مدل انجام نشد؛ می‌تونی دوباره امتحان کنی.');
  }
}
void boot();

$('#start-button').addEventListener('click', () => {
  $('#studio').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  document.querySelector<HTMLButtonElement>('[data-tool="chocolate"]')!.click();
  confetti();
  sound(true);
});
document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((button) => {
  button.addEventListener('click', () => {
    selectedTool = button.dataset.tool as Tool;
    studio?.setTool(selectedTool);
    document.querySelectorAll('[data-tool]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    $('#polish-options').hidden = selectedTool !== 'polish';
    sound();
  });
});
document.querySelectorAll<HTMLButtonElement>('[data-color]').forEach((button) => {
  button.addEventListener('click', () => {
    studio?.setNailColor(button.dataset.color!);
    document.querySelectorAll('[data-color]').forEach((item) => { item.classList.toggle('is-selected', item === button); item.setAttribute('aria-pressed', String(item === button)); });
    sound();
  });
});
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => button.addEventListener('click', () => {
  studio?.setMode(button.dataset.mode as 'rotate' | 'decorate');
  if (button.dataset.mode === 'decorate' && !selectedTool) document.querySelector<HTMLButtonElement>('[data-tool="chocolate"]')!.click();
}));
$('#camera-reset').addEventListener('click', () => studio?.resetCamera());
$('#undo-button').addEventListener('click', () => { studio?.undo(); sound(); });
$('#clear-button').addEventListener('click', () => $<HTMLDialogElement>('#clear-dialog').showModal());
$('#confirm-clear').addEventListener('click', () => { studio?.clear(); $<HTMLDialogElement>('#clear-dialog').close(); toast('یک بوم تمیز، برای یک ایدهٔ تازه.'); });
$('#help-open').addEventListener('click', () => $<HTMLDialogElement>('#help-dialog').showModal());
document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach((button) => button.addEventListener('click', () => $<HTMLDialogElement>(`#${button.dataset.close}`).close()));
document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } }));

$('#sound-toggle').addEventListener('click', () => {
  audioEnabled = !audioEnabled;
  $('#sound-toggle').setAttribute('aria-pressed', String(audioEnabled));
  $('#sound-toggle').setAttribute('aria-label', audioEnabled ? 'خاموش کردن صدا' : 'روشن کردن صدا');
  $('#sound-toggle').innerHTML = icon(audioEnabled ? 'sound' : 'muted');
  sound(true);
});
document.addEventListener('keydown', (event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !document.querySelector('dialog[open]')) { event.preventDefault(); studio?.undo(); } });

let photoBlob: Blob | undefined;
let photoURL: string | undefined;
async function capturePhoto() {
  if (!studio) return;
  try {
    if (photoURL) URL.revokeObjectURL(photoURL);
    photoBlob = await studio.capture();
    photoURL = URL.createObjectURL(photoBlob);
    $<HTMLImageElement>('#photo-preview').src = photoURL;
    const file = new File([photoBlob], 'amirali-birthday.png', { type: 'image/png' });
    $('#share-button').hidden = !navigator.canShare?.({ files: [file] });
    $<HTMLDialogElement>('#photo-dialog').showModal();
    confetti();
    sound(true);
  } catch (error) {
    console.error('Photo capture failed:', error);
    toast('عکس ذخیره نشد؛ یک بار دیگه امتحان کن.');
  }
}
$('#photo-button').addEventListener('click', () => void capturePhoto());
$('#photo-cta').addEventListener('click', () => void capturePhoto());
$('#download-button').addEventListener('click', () => {
  if (!photoURL) return;
  const anchor = document.createElement('a');
  anchor.href = photoURL;
  anchor.download = 'amirali-birthday.png';
  anchor.click();
  toast('عکس یادگاری آمادهٔ ذخیره شد.');
});
$('#share-button').addEventListener('click', async () => {
  if (!photoBlob) return;
  try { await navigator.share({ files: [new File([photoBlob], 'amirali-birthday.png', { type: 'image/png' })], title: 'شاهکار تولد امیرعلی' }); } catch (error) { if ((error as Error).name !== 'AbortError') toast('اشتراک‌گذاری انجام نشد؛ عکس رو ذخیره کن.'); }
});
