const finite = value => Number.isFinite(value);
function fallbackMovementDelta(axisX, axisY, speed, deltaSeconds) {
  if (![axisX, axisY, speed, deltaSeconds].every(finite) || speed < 0 || deltaSeconds < 0) return null;
  const magnitude = Math.hypot(axisX, axisY);
  if (magnitude <= 1e-12) return [0, 0];
  const scale = speed * deltaSeconds / Math.max(1, magnitude);
  return [axisX * scale, -axisY * scale];
}
export function createPositronicKernel(module = null) {
  let disposed = false;
  const fallbackIndex = new Set();
  const indexKey = (branch, record, token) => branch + ':' + record + ':' + token;
  const hasMemoryExports = Boolean(module &&
    typeof module._alexia_memory_index_reset === 'function' &&
    typeof module._alexia_memory_index_add === 'function' &&
    typeof module._alexia_memory_index_score === 'function' &&
    typeof module._alexia_memory_index_count === 'function');
  return {
    backend: module ? 'wasm-c++' : 'javascript-fallback',
    movementDelta(axisX, axisY, speed, deltaSeconds) {
      if (disposed) return null;
      if (![axisX, axisY, speed, deltaSeconds].every(finite) || speed < 0 || deltaSeconds < 0) return null;
      if (!module) return fallbackMovementDelta(axisX, axisY, speed, deltaSeconds);
      const x = module._positronic_movement_delta_x(axisX, axisY, speed, deltaSeconds);
      const z = module._positronic_movement_delta_z(axisX, axisY, speed, deltaSeconds);
      return finite(x) && finite(z) ? [x, z] : null;
    },
    memoryIndexReset() {
      if (disposed) return false;
      fallbackIndex.clear();
      if (hasMemoryExports) module._alexia_memory_index_reset();
      return true;
    },
    memoryIndexAdd(branch, record, token) {
      if (disposed || ![branch, record, token].every(Number.isInteger)) return false;
      if (hasMemoryExports) return module._alexia_memory_index_add(branch >>> 0, record >>> 0, token >>> 0) === 1;
      fallbackIndex.add(indexKey(branch >>> 0, record >>> 0, token >>> 0));
      return true;
    },
    memoryIndexScore(branch, record, token) {
      if (disposed || ![branch, record, token].every(Number.isInteger)) return 0;
      if (hasMemoryExports) return module._alexia_memory_index_score(branch >>> 0, record >>> 0, token >>> 0);
      return fallbackIndex.has(indexKey(branch >>> 0, record >>> 0, token >>> 0)) ? 1 : 0;
    },
    memoryIndexCount() {
      if (disposed) return 0;
      return hasMemoryExports ? module._alexia_memory_index_count() : fallbackIndex.size;
    },
    dispose() {
      if (disposed) return;
      if (hasMemoryExports) module._alexia_memory_index_reset();
      fallbackIndex.clear();
      disposed = true;
    }
  };
}
export async function loadPositronicKernel() {
  const base = import.meta.env?.BASE_URL ?? './';
  const moduleUrl = new URL(base + 'core/positronicKernel.js', globalThis.location?.href ?? 'http://localhost/');
  try {
    const imported = await import(/* @vite-ignore */ moduleUrl.href);
    if (typeof imported.default !== 'function') throw new Error('Positronic WASM factory is missing');
    const wasm = await imported.default({ locateFile: file => new URL(file, moduleUrl).href });
    return createPositronicKernel(wasm);
  } catch {
    return createPositronicKernel();
  }
}
