import { badr } from './badr';
import { hijra } from './hijra';
import { orderFixtures } from './order-fixtures';
import { phases } from './phases';
import { roleFixtures } from './role-fixtures';
import type { Fixture } from './types';
import { uhud } from './uhud';

/** The plan's worked examples (plan 3) and every scenario of the engine-level rows of 14.1. */
export const workedExamples: Fixture[] = [hijra, badr, phases, uhud];

export const fixtures: Fixture[] = [...workedExamples, ...orderFixtures, ...roleFixtures];
