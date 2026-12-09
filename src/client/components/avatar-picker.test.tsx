// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { avatarChoicesOf, avatarKindOf } from '@/shared/conventions';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AvatarPicker } from './avatar-picker';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.entity.editor.avatar;
const ID = '00000000-0000-4000-8000-000000000001';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

interface Props {
  readonly entityType?: EntityType;
  readonly honorificKey?: string | null;
  readonly value?: string;
  readonly dropped?: string | null;
  readonly onChange?: (key: string) => void;
}

const show = ({
  entityType = 'person',
  honorificKey = null,
  value = '',
  dropped = null,
  onChange = () => undefined,
}: Props = {}) => {
  act(() => {
    root.render(
      <AvatarPicker
        id={ID}
        entityType={entityType}
        honorificKey={honorificKey}
        value={value}
        dropped={dropped}
        onChange={onChange}
      />,
    );
  });
};

const radios = () => [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
const labels = () => radios().map((radio) => radio.closest('label')?.textContent);
const checked = () => radios().flatMap((radio) => (radio.checked ? [radio.value] : []));

describe('AvatarPicker', () => {
  it('shows only the avatars of the life’s kind, each a radio button named for its avatar', () => {
    show({ honorificKey: 'companion' });
    expect(radios().map((radio) => radio.value)).toEqual(
      avatarChoicesOf(avatarKindOf('person', 'companion')),
    );
    expect(labels()).toEqual([
      text.names.star,
      text.names['star-caliph'],
      text.names['star-ten'],
      text.names['star-family'],
      text.names['star-badr'],
    ]);
    expect(new Set(radios().map((radio) => radio.name)).size).toBe(1);
    expect(radios().every((radio) => !radio.disabled)).toBe(true);
  });

  it('draws every avatar with LifeGlyph at 36px, hidden from readers of the page', () => {
    show({ entityType: 'group', honorificKey: 'companion-female' });
    const drawn = [...container.querySelectorAll('svg')];
    expect(drawn).toHaveLength(3);
    expect(drawn.every((svg) => svg.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(container.querySelector('label span')?.className).toMatch(/glyph/);
  });

  it('marks the default when nothing is chosen, and the chosen one otherwise', () => {
    show({ honorificKey: 'companion' });
    expect(checked()).toEqual(['star']);
    show({ honorificKey: 'companion', value: 'star-badr' });
    expect(checked()).toEqual(['star-badr']);
  });

  it('follows a change of honorific or type, offering the new kind’s choices', () => {
    show({ honorificKey: 'companion' });
    expect(radios()).toHaveLength(5);
    show({ honorificKey: 'companion-female' });
    expect(radios().map((radio) => radio.value)).toEqual([
      'rosette',
      'rosette-family',
      'rosette-mothers',
    ]);
    show({ honorificKey: null });
    expect(radios().map((radio) => radio.value)).toEqual(['line', 'point', 'ring', 'arc']);
    show({ entityType: 'polity', honorificKey: null });
    expect(radios().map((radio) => radio.value)).toEqual(['arch']);
  });

  it('reports a choice, and reports the kind’s default as no choice', () => {
    const onChange = vi.fn();
    show({ honorificKey: 'companion', value: 'star-badr', onChange });
    act(() => {
      radios()[2]?.click();
    });
    expect(onChange).toHaveBeenLastCalledWith('star-ten');
    act(() => {
      radios()[0]?.click();
    });
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('shows a choice that no longer fits as the default, and says it was dropped', () => {
    show({ honorificKey: null, value: 'star-caliph', dropped: 'star-caliph' });
    expect(checked()).toEqual(['line']);
    expect(container.textContent).toContain(
      text.dropped.replace('{avatar}', text.names['star-caliph']),
    );
    show({ honorificKey: null });
    expect(container.textContent).not.toContain(
      text.dropped.replace('{avatar}', text.names['star-caliph']),
    );
  });

  it('shows the one avatar of a prophet, polity or group disabled, “Set by its kind”', () => {
    for (const [entityType, honorificKey, only] of [
      ['person', 'the-prophet', 'khatam-gilt'],
      ['person', 'prophet', 'khatam-silver'],
      ['polity', null, 'arch'],
      ['group', null, 'circles'],
    ] as const) {
      show({ entityType, honorificKey });
      expect(radios().map((radio) => [radio.value, radio.checked, radio.disabled])).toEqual([
        [only, true, true],
      ]);
      expect(container.textContent).toContain(text.setByKind);
    }
  });
});
