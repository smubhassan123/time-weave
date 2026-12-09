import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  avatarChoicesOf,
  avatarKindOf,
  honorificKeySchema,
  honorifics,
} from '@/shared/conventions';
import type { AvatarKind } from '@/shared/conventions';
import { entityTypeSchema } from '@/shared/model';
import type { EntityType } from '@/shared/model';

import { LifeGlyph } from './life-glyph';
import styles from './life-glyph.module.css';

const ID = '00000000-0000-4000-8000-000000000001';

const draw = (
  entityType: EntityType,
  honorificKey: string | null,
  id = ID,
  avatarKey: string | null = null,
) =>
  renderToStaticMarkup(
    <LifeGlyph id={id} entityType={entityType} honorificKey={honorificKey} avatarKey={avatarKey} />,
  );

/** The class names on the svg, to tell the plate apart. */
const classesOf = (html: string) => (/^<svg[^>]* class="([^"]*)"/.exec(html)?.[1] ?? '').split(' ');

const TONES = [1, 2, 3, 4, 5, 6, 7].map((n) => styles[`tone${String(n)}`] ?? '?');

/** What marks each kind of avatar: a piece of its geometry from the milestone's table. */
const SIGNATURE: Record<AvatarKind, string> = {
  'the-prophet': 'M15.3935 15.3935 H36.6065 V36.6065 H15.3935 Z',
  prophet: 'M15.3935 15.3935 H36.6065 V36.6065 H15.3935 Z',
  companion: 'M26 11 L30 22 L41 26 L30 30 L26 41 L22 30 L11 26 L22 22 Z',
  'companion-female': 'ellipse',
  person: 'M12 26 H40',
  polity: 'M17 38 V27 C17 20 22 16 26 11 C30 16 35 20 35 27 V38',
  group: 'cx="19.5" cy="30.5" r="7.5"',
};

const KINDS: readonly (readonly [AvatarKind, EntityType, string | null])[] = [
  ['the-prophet', 'person', 'the-prophet'],
  ['prophet', 'person', 'prophet'],
  ['companion', 'person', 'companion'],
  ['companion-female', 'person', 'companion-female'],
  ['person', 'person', null],
  ['polity', 'polity', null],
  ['group', 'group', null],
];

describe('LifeGlyph', () => {
  it('draws every kind of avatar with its own shape, and no other kind', () => {
    for (const [kind, type, key] of KINDS) {
      const html = draw(type, key);
      expect(avatarKindOf(type, key)).toBe(kind);
      expect(html, kind).toContain(SIGNATURE[kind]);
      for (const other of KINDS.filter(([otherKind]) => SIGNATURE[otherKind] !== SIGNATURE[kind])) {
        expect(html, `${kind} has the shape of ${other[0]}`).not.toContain(SIGNATURE[other[0]]);
      }
    }
  });

  it('draws the Prophet in gilt and other prophets in silver, each with a dot in the middle', () => {
    const gilt = draw('person', 'the-prophet');
    const silver = draw('person', 'prophet');
    expect(gilt).toContain(`<g class="${String(styles.gilt)}">`);
    expect(silver).toContain(`<g class="${String(styles.silver)}">`);
    for (const html of [gilt, silver]) {
      expect(html).toContain('M26 11 L41 26 L26 41 L11 26 Z');
      expect(html).toContain('<circle cx="26" cy="26" r="3.2"');
    }
  });

  it('draws four petals about the centre for a female companion, with a dot', () => {
    const html = draw('person', 'companion-female');
    expect(
      [...html.matchAll(/<ellipse [^>]*transform="rotate\((\d+) 26 26\)"/g)].map((m) => m[1]),
    ).toEqual(['0', '90', '180', '270']);
    expect(html).toContain('<circle cx="26" cy="26" r="2.6"');
  });

  it('draws the three circles of a group', () => {
    const html = draw('group', null);
    expect(
      [...html.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="7.5"/g)].map((m) => [m[1], m[2]]),
    ).toEqual([
      ['26', '19.5'],
      ['19.5', '30.5'],
      ['32.5', '30.5'],
    ]);
  });

  it('puts every prophet on the night plate whatever its id or type, and nobody else', () => {
    for (const key of honorificKeySchema.options) {
      for (const id of [ID, 'a', 'b', 'c', 'd', 'e', 'f']) {
        const classes = classesOf(draw('polity', key, id));
        const onNight = classes.includes(styles.night ?? '?');
        expect(onNight, `${key} ${id}`).toBe(honorifics[key].isProphet);
        expect(
          classes.some((name) => TONES.includes(name)),
          `${key} ${id}`,
        ).toBe(!onNight);
      }
    }
    for (const type of entityTypeSchema.options) {
      expect(classesOf(draw(type, null)).includes(styles.night ?? '?')).toBe(false);
    }
  });

  it('gives a life the same thread pigment every time, and different ids may differ', () => {
    const tone = (id: string) =>
      classesOf(draw('person', null, id)).filter((n) => TONES.includes(n));
    expect(tone(ID)).toHaveLength(1);
    expect(tone(ID)).toEqual(tone(ID));
    expect(new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => tone(id)[0])).size).toBe(7);
  });

  it('is decoration only: hidden from readers, and with no text of its own', () => {
    for (const [, type, key] of KINDS) {
      const html = draw(type, key);
      expect(html).toMatch(/^<svg [^>]*aria-hidden="true"/);
      expect(html).toContain('viewBox="0 0 52 52"');
      expect(html.replace(/<[^>]*>/g, '')).toBe('');
    }
  });

  it('draws the same with no choice as with the kind’s default, and as a key that does not fit', () => {
    for (const [, type, key] of KINDS) {
      const [defaultKey] = avatarChoicesOf(avatarKindOf(type, key));
      expect(draw(type, key, ID, defaultKey)).toBe(draw(type, key));
      expect(draw(type, key, ID, 'arc-of-nothing')).toBe(draw(type, key));
    }
    expect(draw('person', 'companion', ID, 'rosette-family')).toBe(draw('person', 'companion'));
  });

  it('draws the avatar a life was given, in place of its default', () => {
    expect(draw('person', null, ID, 'point')).toContain('<circle cx="26" cy="26" r="6"');
    expect(draw('person', null, ID, 'point')).not.toContain('M12 26 H40');
    expect(draw('person', null, ID, 'ring')).toContain('<circle cx="26" cy="26" r="9"');
    expect(draw('person', null, ID, 'arc')).toContain('M14 31 C18 19 34 19 38 31');
    expect(draw('person', 'companion-female', ID, 'rosette-family')).toContain('<ellipse');
  });

  it('puts a companion group’s star or rosette on that group’s plate, and keeps the pigment otherwise', () => {
    const plates = {
      'star-caliph': styles.rankCaliph,
      'star-ten': styles.rankTen,
      'star-family': styles.rankFamily,
      'star-badr': styles.rankBadr,
    };
    for (const [key, plate] of Object.entries(plates)) {
      const html = draw('person', 'companion', ID, key);
      expect(classesOf(html), key).toContain(plate);
      expect(
        classesOf(html).some((name) => TONES.includes(name)),
        key,
      ).toBe(false);
      expect(html).toContain('M26 11 L30 22 L41 26 L30 30 L26 41 L22 30 L11 26 L22 22 Z');
    }
    expect(classesOf(draw('person', 'companion-female', ID, 'rosette-family'))).toContain(
      styles.rankFamily,
    );
    expect(classesOf(draw('person', 'companion-female', ID, 'rosette-mothers'))).toContain(
      styles.rankMothers,
    );
    expect(classesOf(draw('person', 'companion', ID, 'star')).some((n) => TONES.includes(n))).toBe(
      true,
    );
  });

  it('never takes a prophet off the night plate, whatever key it holds', () => {
    expect(classesOf(draw('person', 'the-prophet', ID, 'star-caliph'))).toContain(
      styles.night ?? '?',
    );
  });
});
