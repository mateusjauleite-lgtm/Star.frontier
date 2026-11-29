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
    dispose() { disposed = true; }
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
