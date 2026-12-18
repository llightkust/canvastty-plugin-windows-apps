const host = window.CanvasTTYPlugin;
const windows = host.desktopWindows;
const $ = selector => document.querySelector(selector);
const hint = $('p');
let entries = [], busy = false, initialized = false;

function render() {
  const query = $('input').value.trim().toLowerCase().replace(/\.exe$/, '');
  const rows = entries.filter(w => `${w.process} ${w.title}`.toLowerCase().includes(query));
  $('section').replaceChildren(...rows.map(w => {
    const button = document.createElement('button');
    const process = document.createElement('b');
    const title = document.createElement('span');
    process.textContent = w.process;
    title.textContent = w.title;
    button.title = `${w.process} — ${w.title}`;
    button.append(process, title, 'Встроить →');
    button.onclick = () => run(async () => {
      await windows.attach(w.id, 64);
      show(true);
    });
    return button;
  }));
  if (!rows.length) $('section').textContent = 'Окон не найдено. Проверь поиск или обнови список.';
}

function show(attached) {
  $('#back').hidden = !attached;
  $('main').hidden = attached;
}

async function refresh() {
  entries = await windows.list();
  render();
  hint.textContent = 'Выбери окно для этой карточки. Если программа ещё запускается, обнови список.';
}

async function run(action) {
  if (busy) return;
  busy = true;
  try { await action(); }
  catch (error) {
    const message = String(error.message || error);
    hint.textContent = /DPI/.test(message) ? 'Разные режимы DPI. Приложение останется на рабочем столе.' : message;
    if ($('main').hidden) $('#back').title = message;
  } finally { busy = false; }
}

$('input').oninput = render;
$('#refresh').onclick = () => run(refresh);
$('#open').onclick = () => run(() => host.canvas.open('windows'));
$('#back').onclick = () => run(async () => {
  await windows.detach();
  show(false);
  await refresh();
});
$('#pick').onclick = () => run(async () => {
  try {
    await host.service.request('picker', 'pick', {});
    hint.textContent = 'Выбери доверенный .exe в окне Windows. Открытие файла запускает программу.';
  } catch (e) {
    hint.textContent = `Для запуска нужна разрешённая служба Windows EXE picker в настройках агентов. ${e.message}`;
  }
});

host.onContext(context => {
  if (initialized) return;
  initialized = true;
  if (context.contribution.kind === 'home-widget') {
    $('#open').hidden = false;
    return;
  }
  host.service.onEvent(({ serviceId, event, data }) => {
    if (serviceId !== 'picker' || event !== 'picker' || $('main').hidden) return;
    if (data !== 'started') {
      hint.textContent = data === 'cancelled' ? 'Запуск отменён.' : 'Не удалось запустить файл. Попробуй открыть его через Windows.';
      return;
    }
    $('input').value = '';
    hint.textContent = 'Программа запущена. Ожидаем окно…';
    setTimeout(() => { if (!$('main').hidden) run(refresh); }, 1500);
  });
  show(false);
  run(async () => {
    const { attached } = await windows.status();
    show(attached);
    if (!attached) await refresh();
  });
  setInterval(() => {
    if ($('#back').hidden || document.hidden) return;
    run(async () => {
      if (!(await windows.status()).attached) {
        show(false);
        await refresh();
      }
    });
  }, 2500);
});
host.ready();
