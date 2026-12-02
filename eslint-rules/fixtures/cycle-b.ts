import { fromA } from './cycle-a';

export const fromB = (): string => fromA();
