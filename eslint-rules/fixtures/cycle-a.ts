import { fromB } from './cycle-b';

export const fromA = (): string => fromB();
