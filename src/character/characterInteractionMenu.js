/**
 * Contextual circular action menu for nearby crew members.
 * The menu is anchored to the crew member's projected screen position.
 */
export function createCharacterInteractionMenu({ root, camera, actor, onConfirm }) {
  if (!root || !camera || !actor) throw new TypeError('Menu de tripulante sem dependências.');
  const menu = document.createElement('section');
  menu.className = 'crew-wheel hidden';
  menu.setAttribute('aria-label', 'Interação com Alexia');
  menu.innerHTML = `
    <div class="crew-wheel-title">ALEXIA <small>INTERAÇÃO</small></div>
    <button class="crew-wheel-option crew-power" type="button" data-action="power-on" aria-label="Ligar Alexia">⏻<span>LIGAR</span></button>
    <button class="crew-wheel-option crew-follow" type="button" data-action="follow" aria-label="Seguir jogador">↗<span>SEGUIR</span></button>
    <button class="crew-wheel-option crew-console" type="button" disabled aria-label="Ocupar console e trabalhar">⌘<span>OCUPAR CONSOLE</span><small>EM BREVE</small></button>
    <button class="crew-wheel-close" type="button" aria-label="Fechar menu">×</button>
    <div class="crew-confirm hidden" role="dialog" aria-label="Confirmar ação">
      <b>CONFIRMAR AÇÃO?</b>
      <span class="crew-confirm-description">Alexia seguirá você.</span>
      <div><button type="button" data-confirm="yes">CONFIRMAR</button><button type="button" data-confirm="back">VOLTAR</button></div>
    </div>`;
  root.appendChild(menu);

  const confirmPanel = menu.querySelector('.crew-confirm');
  const followButton = menu.querySelector('.crew-follow');
  const powerButton = menu.querySelector('.crew-power');
  const confirmDescription = menu.querySelector('.crew-confirm-description');
  let selectedAction = null;
  let following = false;
  let powered = false;

  function syncFollowAction() {
    const action = following ? 'stop-follow' : 'follow';
    followButton.dataset.action = action;
    followButton.setAttribute('aria-label', following ? 'Parar de seguir' : 'Seguir jogador');
    followButton.querySelector('span').textContent = following ? 'PARAR DE SEGUIR' : 'SEGUIR';
    confirmDescription.textContent = following
      ? 'Alexia permanecerá onde está.'
      : 'Alexia seguirá você.';
  }

  function setFollowing(value) {
    following = Boolean(value);
    syncFollowAction();
  }

  function setPowered(value) {
    powered = Boolean(value);
    powerButton.dataset.action = powered ? 'power-off' : 'power-on';
    powerButton.setAttribute('aria-label', powered ? 'Desligar Alexia' : 'Ligar Alexia');
    powerButton.querySelector('span').textContent = powered ? 'DESLIGAR' : 'LIGAR';
    powerButton.classList.toggle('is-powered', powered);
    followButton.disabled = !powered;
    if (!powered) setFollowing(false);
  }

  function close() {
    menu.classList.add('hidden');
    confirmPanel.classList.add('hidden');
    menu.classList.remove('is-confirming');
    selectedAction = null;
  }

  function open() {
    menu.classList.remove('hidden');
    confirmPanel.classList.add('hidden');
    menu.classList.remove('is-confirming');
    selectedAction = null;
    updatePosition();
  }

  function updatePosition() {
    if (menu.classList.contains('hidden')) return;
    actor.updateWorldMatrix(true, false);
    const point = actor.getWorldPosition(actor.position.clone());
    point.y += 1.05;
    point.project(camera);
    const rect = root.getBoundingClientRect();
    const x = (point.x * 0.5 + 0.5) * rect.width;
    const y = (-point.y * 0.5 + 0.5) * rect.height;
    menu.style.left = Math.max(92, Math.min(rect.width - 92, x)) + 'px';
    menu.style.top = Math.max(110, Math.min(rect.height - 100, y)) + 'px';
  }

  function requestAction(action, description) {
    selectedAction = action;
    confirmDescription.textContent = description;
    confirmPanel.classList.remove('hidden');
    menu.classList.add('is-confirming');
  }

  powerButton.addEventListener('click', () => {
    const action = powered ? 'power-off' : 'power-on';
    requestAction(action, powered
      ? 'Alexia salvará seu estado e desligará o núcleo positrônico.'
      : 'Alexia inicializará a consciência operacional e executará o autodiagnóstico.');
  });

  followButton.addEventListener('click', () => {
    selectedAction = followButton.dataset.action;
    syncFollowAction();
    requestAction(selectedAction, following
      ? 'Alexia permanecerá onde está.'
      : 'Alexia seguirá você.');
  });
  menu.querySelector('[data-confirm="back"]').addEventListener('click', () => {
    selectedAction = null;
    confirmPanel.classList.add('hidden');
    menu.classList.remove('is-confirming');
  });
  menu.querySelector('[data-confirm="yes"]').addEventListener('click', () => {
    if (selectedAction) onConfirm?.(selectedAction);
    close();
  });
  menu.querySelector('.crew-wheel-close').addEventListener('click', close);

  syncFollowAction();
  setPowered(false);

  return Object.freeze({
    open, close, updatePosition, setFollowing, setPowered,
    dispose: () => menu.remove(),
    isOpen: () => !menu.classList.contains('hidden')
  });
}
