import * as THREE from 'three';
import { createExplorationShip } from '../exploration.js';
import { createProceduralShip } from '../procedural/shipGenerator.js';
import { createShipOwnershipManager } from './shipOwnershipManager.js';

const CLASS_LABELS = Object.freeze({
  scout: 'Batedora',
  escort: 'Escolta',
  frigate: 'Fragata',
  explorer: 'Exploração'
});

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function disposeObject(root) {
  root?.traverse?.(object => {
    object.geometry?.dispose?.();
    const materials = Array.isArray(object.material)
      ? object.material
      : object.material ? [object.material] : [];
    materials.forEach(material => material?.dispose?.());
  });
}

/**
 * Main-menu shipyard. It owns only the fleet UI and preview renderer;
 * flight systems remain under the game runtime and are not mutated here.
 */
export function createShipyardApp({ container, state, persist = () => {} } = {}) {
  if (!container || !state) throw new TypeError('Container e estado do personagem são obrigatórios.');

  const ownership = createShipOwnershipManager({ state, persist });
  let visible = false;
  let renderer = null;
  let scene = null;
  let camera = null;
  let previewModel = null;
  let animationFrame = null;
  let resizeHandler = null;

  function stopPreview() {
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
    if (resizeHandler) window.removeEventListener('resize', resizeHandler);
    resizeHandler = null;
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss?.();
      renderer.domElement?.remove?.();
    }
    disposeObject(previewModel);
    previewModel = null;
    renderer = null;
    scene = null;
    camera = null;
  }

  function renderPreview(ship) {
    stopPreview();
    const canvas = container.querySelector('#shipyard-preview-canvas');
    if (!canvas) return;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x061321);
    camera = new THREE.PerspectiveCamera(34, 1, 0.1, 1200);
    const isAurora = ship.id === 'aurora-7';
    const distance = isAurora ? 155 : ({ scout: 72, escort: 94, frigate: 125, explorer: 112 }[ship.classId] || 82);
    camera.position.set(distance * 0.72, distance * 0.42, distance);
    camera.lookAt(0, 0, 0);

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        powerPreference: 'low-power'
      });
    } catch (error) {
      const note = document.createElement('p');
      note.className = 'shipyard-preview-fallback';
      note.textContent = 'A visualização 3D não pôde ser iniciada neste momento. A frota continua disponível.';
      canvas.replaceWith(note);
      stopPreview();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
    renderer.setClearColor(0x061321, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const ambient = new THREE.HemisphereLight(0xb9e5ff, 0x172638, 1.75);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(80, 110, 90);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x39cfff, 1.15);
    rim.position.set(-90, 25, -75);
    scene.add(rim);

    try {
      if (isAurora) {
        const original = createExplorationShip();
        previewModel = original.visual;
        previewModel.scale.setScalar(0.72);
      } else {
        previewModel = createProceduralShip({
          THREE,
          seed: ship.seed,
          classId: ship.classId,
          name: ship.name
        });
      }
      previewModel.rotation.y = -0.35;
      scene.add(previewModel);
    } catch (error) {
      const note = document.createElement('p');
      note.className = 'shipyard-preview-fallback';
      note.textContent = 'Não foi possível montar esta visualização. Os dados da nave foram preservados.';
      canvas.replaceWith(note);
      stopPreview();
      return;
    }

    const resize = () => {
      if (!renderer || !canvas.isConnected) return;
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resizeHandler = resize;
    window.addEventListener('resize', resize);
    resize();

    let lastFrameAt = 0;
    const tick = timestamp => {
      if (!visible || !renderer || !scene || !camera) return;
      if (timestamp - lastFrameAt >= 33) {
        previewModel.rotation.y += 0.0036;
        renderer.render(scene, camera);
        lastFrameAt = timestamp;
      }
      animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);
  }

  function render() {
    const snapshot = ownership.getSnapshot();
    const selected = snapshot.selectedShip;
    const shipCards = snapshot.ships.map(ship => {
      const isSelected = ship.id === snapshot.selectedShipId;
      const type = ship.kind === 'historical' ? 'NAVE HISTÓRICA' : 'PROJETO DO PERSONAGEM';
      return `
        <button class="shipyard-fleet-card ${isSelected ? 'is-selected' : ''}" type="button" data-ship-select="${escapeHtml(ship.id)}" aria-pressed="${isSelected}">
          <span class="shipyard-fleet-type">${type}</span>
          <b>${escapeHtml(ship.name)}</b>
          <small>${escapeHtml(CLASS_LABELS[ship.classId] || 'Exploração')} · ${ship.status === 'operational' ? 'OPERACIONAL' : escapeHtml(ship.status.toUpperCase())}</small>
          <span class="shipyard-fleet-owner">CAPITÃO: ${escapeHtml(ship.captainId)}</span>
          <span class="shipyard-fleet-state">${isSelected ? 'NAVE SELECIONADA' : 'SELECIONAR ↗'}</span>
        </button>`;
    }).join('');

    container.innerHTML = `
      <header class="aurora-page-heading shipyard-heading">
        <div><span class="aurora-eyebrow">STAR FRONTIER // FROTA PESSOAL</span><h1>Hangar de Naves</h1><p>As naves pertencem ao personagem. O proprietário é o capitão.</p></div>
        <button class="aurora-back-button" type="button" data-aurora-view="home">← INÍCIO</button>
      </header>
      <section class="shipyard-layout">
        <aside class="shipyard-fleet">
          <div class="shipyard-section-heading"><div><span class="aurora-eyebrow">REGISTRO DE PROPRIEDADE</span><h2>Minha frota</h2></div><span class="aurora-chip">${snapshot.ships.length} NAVES</span></div>
          <div class="shipyard-fleet-list">${shipCards}</div>
          <section class="shipyard-create-card">
            <span class="aurora-eyebrow">ESTALEIRO</span>
            <h3>Construir nave</h3>
            <label for="shipyard-new-name">Nome da nave</label>
            <input id="shipyard-new-name" maxlength="32" placeholder="Ex.: Aurora Explorer">
            <label for="shipyard-new-class">Classe inicial</label>
            <select id="shipyard-new-class">
              <option value="scout">Batedora</option>
              <option value="escort">Escolta</option>
              <option value="frigate">Fragata</option>
              <option value="explorer">Exploração</option>
            </select>
            <button class="aurora-action-button" type="button" data-shipyard-create>GERAR E ADICIONAR À FROTA</button>
            <small>A nova nave será registrada no personagem atual, que será seu proprietário e capitão.</small>
          </section>
        </aside>
        <section class="shipyard-detail">
          <div class="shipyard-preview-wrap">
            <div class="shipyard-preview-top"><span class="aurora-eyebrow">VISUALIZAÇÃO 3D</span><span class="aurora-chip">${selected.kind === 'historical' ? 'MODELO ORIGINAL' : 'GERAÇÃO PROCEDURAL'}</span></div>
            <canvas id="shipyard-preview-canvas" aria-label="Visualização tridimensional da nave selecionada"></canvas>
            <div class="shipyard-preview-caption"><b>${escapeHtml(selected.name)}</b><span>${escapeHtml(CLASS_LABELS[selected.classId] || 'Nave histórica')} · ${selected.editable ? 'EDIÇÃO DISPONÍVEL' : 'EDIÇÃO PROTEGIDA'}</span></div>
          </div>
          <div class="shipyard-detail-card">
            <div class="shipyard-section-heading"><div><span class="aurora-eyebrow">COMANDO E PROPRIEDADE</span><h2>${escapeHtml(selected.name)}</h2></div><span class="aurora-chip">${selected.editable ? 'EDITÁVEL' : 'PROTEGIDA'}</span></div>
            <div class="shipyard-ownership-grid">
              <div><small>PROPRIETÁRIO</small><b>${escapeHtml(selected.ownerId)}</b></div>
              <div><small>CAPITÃO</small><b>${escapeHtml(selected.captainId)}</b></div>
              <div><small>REGISTRO</small><b>${escapeHtml(selected.id.toUpperCase())}</b></div>
              <div><small>ESTADO</small><b>${selected.status === 'operational' ? 'OPERACIONAL' : escapeHtml(selected.status.toUpperCase())}</b></div>
            </div>
            ${selected.editable ? `
              <form class="shipyard-editor" data-shipyard-editor>
                <h3>Editar projeto</h3>
                <label for="shipyard-edit-name">Nome</label>
                <input id="shipyard-edit-name" maxlength="32" value="${escapeHtml(selected.name)}">
                <label for="shipyard-edit-class">Classe</label>
                <select id="shipyard-edit-class">
                  <option value="scout" ${selected.classId === 'scout' ? 'selected' : ''}>Batedora</option>
                  <option value="escort" ${selected.classId === 'escort' ? 'selected' : ''}>Escolta</option>
                  <option value="frigate" ${selected.classId === 'frigate' ? 'selected' : ''}>Fragata</option>
                  <option value="explorer" ${selected.classId === 'explorer' ? 'selected' : ''}>Exploração</option>
                </select>
                <div class="shipyard-editor-actions"><button class="aurora-action-button" type="submit">SALVAR ALTERAÇÕES</button><button class="aurora-action-button secondary" type="button" data-shipyard-randomize>GERAR OUTRO VISUAL</button></div>
              </form>
            ` : `
              <div class="shipyard-locked-note"><b>AURORA-7 · RELÍQUIA HISTÓRICA</b><p>Disponível para seleção e uso. O projeto original está protegido contra alterações. A edição só será liberada quando o proprietário decidir.</p></div>
            `}
          </div>
        </section>
      </section>
      <p class="aurora-footnote">A seleção e a propriedade são salvas no perfil local. A integração da nave procedural como veículo completo de voo — com interior, sistemas e física — será conectada em uma etapa própria; esta tela não substitui nem modifica a nave atualmente carregada no Runtime.</p>
    `;

    renderPreview(selected);
    bindActions();
  }

  function bindActions() {
    container.querySelectorAll('[data-ship-select]').forEach(button => {
      button.addEventListener('click', () => {
        const result = ownership.selectShip(button.dataset.shipSelect);
        if (result.ok) render();
      });
    });

    container.querySelector('[data-shipyard-create]')?.addEventListener('click', () => {
      const name = container.querySelector('#shipyard-new-name')?.value?.trim();
      const classId = container.querySelector('#shipyard-new-class')?.value || 'scout';
      const seed = Math.floor(Math.random() * 0xffffffff) >>> 0;
      ownership.createShip({ name, classId, seed });
      render();
    });

    container.querySelector('[data-shipyard-editor]')?.addEventListener('submit', event => {
      event.preventDefault();
      const selected = ownership.getSnapshot().selectedShip;
      ownership.updateShip(selected.id, {
        name: container.querySelector('#shipyard-edit-name')?.value,
        classId: container.querySelector('#shipyard-edit-class')?.value
      });
      render();
    });

    container.querySelector('[data-shipyard-randomize]')?.addEventListener('click', () => {
      const selected = ownership.getSnapshot().selectedShip;
      ownership.updateShip(selected.id, { seed: Math.floor(Math.random() * 0xffffffff) >>> 0 });
      render();
    });
  }

  function show() {
    visible = true;
    render();
  }

  function hide() {
    visible = false;
    stopPreview();
  }

  function destroy() {
    hide();
    container.replaceChildren();
  }

  return Object.freeze({ show, hide, destroy, getSnapshot: ownership.getSnapshot });
}
