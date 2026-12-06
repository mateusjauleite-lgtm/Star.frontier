// Identidades de portadores e formas de energia; não são itens de matéria-prima.
export const ENERGY_IDS = Object.freeze({
  STABILIZED_PLASMA: 'energy:plasma-stabilized',
  EPS: 'energy:electro-plasma-system'
});

export const ENERGY_CATALOG = Object.freeze({
  [ENERGY_IDS.STABILIZED_PLASMA]: Object.freeze({
    id: ENERGY_IDS.STABILIZED_PLASMA,
    name: 'Plasma estabilizado',
    category: 'energy-carrier',
    medium: 'ionized-plasma',
    unit: 'u',
    inventoryItem: false,
    producedBy: 'dilithium-energy-matrix',
    consumedBy: 'warp-core'
  }),
  [ENERGY_IDS.EPS]: Object.freeze({
    id: ENERGY_IDS.EPS,
    name: 'Energia EPS',
    category: 'distributed-energy',
    medium: 'electro-plasma',
    unit: 'u',
    inventoryItem: false,
    producedBy: 'warp-core',
    distributedBy: 'energy-matrix'
  })
});

export function getEnergyDefinition(energyId) {
  return ENERGY_CATALOG[energyId] ?? null;
}
