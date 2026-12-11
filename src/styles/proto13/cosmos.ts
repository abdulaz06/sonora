/**
 * Cosmos (1.3 prototype): two looks, each its own file.
 *   Nebula   flying into real Webb and Hubble images split into gas, depth and stars (nebula.ts)
 *   Horizon  a black hole, ray traced through curved space, with free cameras (horizon.ts)
 * Both read the music through Drive (drive.ts) and fly on the shared camera director (shared/director.ts).
 */
import { createRng } from '../../engine/math';
import type { VisualStyle, StyleDeps } from '../visual-style';
import { Drive } from './drive';
import { createHorizon, type Horizon } from './horizon';
import { createNebula, type Nebula } from './nebula';

export function createCosmosStyle(deps: StyleDeps): VisualStyle {
  const rng = createRng(deps.seed ^ 0xc05);
  /** Looks: Nebula Web ('nebula', the first, so older saves keep it), Nebula Fog, Horizon. */
  let look: 'nebula' | 'fog' | 'horizon' = 'nebula';
  const drive = new Drive();
  let horizon: Horizon | null = null;
  let nebula: Nebula | null = null;
  let time = 0;
  // Each look starts loading its imagery as soon as it's chosen (offline renders wait for it).
  const options: Record<string, number> = {};
  const hz = (): Horizon => { if (!horizon) { horizon = createHorizon(deps, rng); for (const [k, v] of Object.entries(options)) horizon.setOption(k, v); } return horizon; };
  const nb = (): Nebula => (nebula ??= createNebula(deps, rng));
  const cur = (): Horizon | Nebula => (look === 'horizon' ? hz() : nb());
  return {
    id: 'cosmos',
    update(ctx) { time += ctx.dt; drive.update(ctx); cur().update(ctx, drive, time); },
    render(ctx) { cur().render(ctx, drive, time); },
    setVariant(id) {
      look = id === 'horizon' ? 'horizon' : id === 'fog' ? 'fog' : 'nebula';
      if (look !== 'horizon') nb().setMode(look === 'fog' ? 'fog' : 'web');
      cur();
    },
    getVariant: () => look,
    setQuality(q) { horizon?.setQuality(q); nebula?.setQuality(q); },
    setOption(key, v) { options[key] = v; horizon?.setOption(key, v); },
    scenes: () => cur().scenes,
    dispose() { horizon?.dispose(); nebula?.dispose(); },
  };
}
