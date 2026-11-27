import { createWinter } from './winter.js';
import { createSpring } from './spring.js';
import { createSummer } from './summer.js';
import { createAutumn } from './autumn.js';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

export function createSeason(name, renderer) {
  switch (name) {
    case 'spring':
      return createSpring(renderer);
    case 'summer':
      return createSummer(renderer);
    case 'autumn':
      return createAutumn(renderer);
    default:
      return createWinter(renderer);
  }
}
