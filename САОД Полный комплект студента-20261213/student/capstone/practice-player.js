/* Автономный просмотр состояний алгоритма внутри тренажёра. */
(() => {
  'use strict';
  function mount() {
    const root = document.querySelector('#practice');
    const scenes = window.PRACTICE_SCENES;
    if (!root || !scenes) return;

    root.innerHTML = `
      <h2 data-role="title"></h2>
      <p data-role="objective"></p>
      <label data-role="variant-label" hidden>Индекс
        <select data-role="variant"></select>
      </label>
      <p class="practice-input"><strong>Входные данные</strong> <span data-role="input"></span></p>
      <label class="practice-mode"><input type="checkbox" data-role="forecast"> Предсказать шаг</label>
      <div class="practice-frame" aria-live="polite" aria-atomic="true">
        <p data-role="step"></p>
        <h3 data-role="action"></h3>
        <dl>
          <dt>Состояние</dt><dd data-role="structure"></dd>
          <dt>Что изменилось</dt><dd data-role="change"></dd>
          <dt>Почему</dt><dd data-role="reason"></dd>
        </dl>
      </div>
      <div data-role="prediction" hidden>
        <fieldset><legend data-role="question"></legend><div class="practice-choices" data-role="choices"></div></fieldset>
        <button type="button" data-act="skip">Пропустить прогноз</button>
        <p role="status" data-role="feedback"></p>
      </div>
      <div class="practice-controls" role="group" aria-label="Переход между шагами">
        <button type="button" data-act="back">Назад</button>
        <button type="button" data-act="next">Далее</button>
        <button type="button" data-act="reset">Сначала</button>
      </div>`;
    const role = name => root.querySelector('[data-role="' + name + '"]');
    const control = name => root.querySelector('[data-act="' + name + '"]');
    let scene, index = 0, responses = new Map();
    const forecast = role('forecast'), selector = role('variant');

    function render() {
      const current = scene.frames[index];
      const last = index === scene.frames.length - 1;
      const predict = forecast.checked && current.question && !last;
      const answered = responses.has(index);
      role('step').textContent = 'Шаг ' + (index + 1) + ' из ' + scene.frames.length +
        (index === 0 ? ' · Начало' : last ? ' · Итог' : '');
      for (const field of ['action', 'structure', 'change', 'reason'])
        role(field).textContent = current[field];
      control('back').disabled = index === 0;
      control('next').disabled = last || (predict && !answered);
      role('prediction').hidden = !predict;
      role('question').textContent = predict ? current.question : '';
      role('feedback').textContent = '';
      role('choices').replaceChildren();
      control('skip').hidden = !predict || answered;
      if (!predict) return;
      for (const [i, label] of current.choices.entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.choice = String(i);
        button.textContent = label;
        button.disabled = answered;
        role('choices').append(button);
      }
      if (answered) {
        const decision = responses.get(index);
        const prefix = decision === null ? 'Прогноз пропущен.' :
          (decision === current.answer ? 'Верно.' : 'Ваш выбор: ' + current.choices[decision] + '.');
        role('feedback').textContent = prefix + ' Следующий шаг: ' + current.choices[current.answer] +
          '. ' + scene.frames[index + 1].reason;
      }
    }

    function start(selected) {
      scene = selected;
      index = 0;
      responses = new Map();
      forecast.checked = false;
      role('title').textContent = scene.title;
      role('objective').textContent = scene.objective;
      role('input').textContent = scene.inputLabel;
      render();
    }

    function load() {
      const requested = window.SCORM_MODULE || location.hash.slice(1);
      const id = root.dataset.module || document.body.dataset.module ||
        (document.querySelector('#method') && scenes['05-ann'] && !document.querySelector('#panel-lab') ? '05-ann' : requested);
      const entry = scenes[id] || (!id && Object.values(scenes)[0]);
      root.hidden = !entry;
      if (!entry) return;
      selector.replaceChildren();
      for (const key of Object.keys(entry.variants || {}))
        selector.add(new Option(key, key));
      role('variant-label').hidden = !entry.variants;
      selector.onchange = () => start(entry.variants[selector.value]);
      start(entry.variants ? entry.variants[selector.value] : entry);
    }

    forecast.addEventListener('change', render);
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const action = button.dataset.act;
      if (button.hasAttribute('data-choice') || action === 'skip') {
        responses.set(index, action === 'skip' ? null : Number(button.dataset.choice));
        render();
        control('next').focus();
      } else if (action === 'reset') {
        start(scene);
      } else if (action === 'back' || action === 'next') {
        index += action === 'back' ? -1 : 1;
        render();
        // Если кнопка стала недоступной, оставьте фокус внутри этого примера.
        if (button.disabled) {
          const target = role('prediction').hidden ? control(action === 'next' ? 'back' : 'next')
            : role('choices').querySelector('button:not(:disabled)');
          (target || control('reset')).focus();
        }
      }
    });
    root.addEventListener('keydown', event => {
      // Стрелки остаются у собственных кнопок навигации по шагам.
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') event.stopPropagation();
    });
    window.addEventListener('hashchange', load);
    load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once: true});
  else mount();
})();
