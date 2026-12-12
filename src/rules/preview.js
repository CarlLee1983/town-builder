import { buildDistrict } from './district.js';
import { generateLake, validLake } from './lake.js';
import { planOpening } from './opening.js';
import { generateTerrain } from './terrain.js';
import { createState } from './state.js';
import { tutorialStep } from './tutorial.js';
import { PREVIEW } from './tuning.js';

export function buildPreview(type, seed, shouldContinue = () => true) {
  if (!shouldContinue() || (type !== 'lake' && type !== 'river')) return null;
  const source = type === 'lake' ? generateLake(seed) : generateTerrain(seed);
  if (!shouldContinue() || (type === 'lake' && !validLake(source))) return null;
  const layout = buildDistrict(type, seed, source, shouldContinue);
  if (!layout) return null;

  const { terrain, district } = layout;
  const plan = type === 'lake' ? planOpening(terrain, shouldContinue) : null;
  if (type === 'lake' && !plan) return null;
  const hint = tutorialStep(createState({ seed, terrain }), false, plan);
  if (!shouldContinue() || hint.id !== 'road' || hint.cells.length !== hint.target) return null;
  return { type, seed, terrain, district, plan, road: hint.cells, backup: false };
}

export function buildBackupPreview(type, shouldContinue) {
  const candidate = buildPreview(type, PREVIEW.backupSeeds[type], shouldContinue);
  return candidate && { ...candidate, backup: true };
}
