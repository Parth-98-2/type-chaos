import type { StyleDef, StyleId } from '../types';
import { brutalist } from './brutalist';
import { glitch } from './glitch';
import { kinetic } from './kinetic';
import { liquid } from './liquid';
import { swiss } from './swiss';

export const STYLES: Record<StyleId, StyleDef> = { swiss, brutalist, kinetic, liquid, glitch };
export const STYLE_LIST: StyleDef[] = [swiss, brutalist, kinetic, liquid, glitch];
