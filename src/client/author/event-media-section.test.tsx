// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AssetSummary, EventAsset } from '@/shared/model';

import { EventMediaSection } from './event-media-section';

vi.mock('@/client/api/author-api', () => ({
  authorApi: { readDrawing: vi.fn(), saveDrawing: vi.fn() },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const [MAP, SKETCH, PDF] = [1, 2, 3].map(
  (n) => `00000000-0000-4000-8000-00000000000${String(n)}`,
) as [string, string, string];

const file = (id: string, mediaType: string, filename: string): AssetSummary => ({
  id,
  mediaType,
  byteSize: 1,
  filename,
  status: 'verified',
});
const files = new Map([
  [MAP, file(MAP, 'image/jpeg', 'sal-hill.jpg')],
  [SKETCH, file(SKETCH, 'image/svg+xml', 'drawing.svg')],
  [PDF, file(PDF, 'application/pdf', 'report.pdf')],
]);
const row = (assetId: string, patch: Partial<EventAsset> = {}): EventAsset => ({
  assetId,
  caption: null,
  classification: null,
  ordering: 0,
  ...patch,
});

let container: HTMLElement;
let root: Root;

async function mount(patch: Partial<Parameters<typeof EventMediaSection>[0]> = {}) {
  const props = {
    assets: [row(MAP, { caption: 'Sal hill', classification: 'place' }), row(SKETCH), row(PDF)],
    files,
    inStory: new Set([SKETCH]),
    involved: [],
    insert: () => null,
    onAssetsChange: vi.fn(),
    onFile: vi.fn(),
    ...patch,
  };
  await act(async () => {
    root.render(<EventMediaSection {...props} />);
    await Promise.resolve();
  });
  return props;
}

const button = (name: string) =>
  [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === name);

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

describe('Media and drawings', () => {
  it('lists each file with where it appears and what it still needs', async () => {
    await mount();
    const rows = [...container.querySelectorAll('li')].map((item) => item.textContent);
    expect(rows[0]).toContain('sal-hill.jpg');
    expect(rows[0]).toContain('not in the story yet');
    expect(rows[1]).toContain('Drawn here · in the story · caption needed · say what it shows');
    // A PDF is attached and openable, never embedded: no picture tools for it.
    expect(rows[2]).toContain('PDF document');
    expect(rows[2]).toContain('not shown inside the story');
    expect(rows[2]).not.toContain('Insert at cursor');
  });

  it('inserts an image at the cursor with its caption and classification', async () => {
    const image = vi.fn();
    await mount({ insert: () => ({ image, video: vi.fn() }) });
    await act(async () => {
      button('Insert at cursor')?.click();
      await Promise.resolve();
    });
    expect(image).toHaveBeenCalledWith({
      assetId: MAP,
      caption: 'Sal hill',
      classification: 'place',
    });
  });

  it('offers Edit drawing only for a drawing made here', async () => {
    await mount();
    expect(
      [...container.querySelectorAll('button')].filter((b) => b.textContent === 'Edit drawing'),
    ).toHaveLength(1);
  });

  it('removes a file from the event’s list and says the file itself is kept', async () => {
    const { onAssetsChange } = await mount();
    const remove = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Remove from the event: sal-hill.jpg"]',
    );
    expect(remove?.title).toContain('The file is kept');
    await act(async () => {
      remove?.click();
      await Promise.resolve();
    });
    expect(onAssetsChange).toHaveBeenCalledWith([
      expect.objectContaining({ assetId: SKETCH, ordering: 0 }),
      expect.objectContaining({ assetId: PDF, ordering: 1 }),
    ]);
  });

  it('warns that an image of a person the policy does not allow will block publishing', async () => {
    await mount({
      assets: [row(MAP, { caption: 'Portrait', classification: 'photograph_of_person' })],
      involved: [{ displayName: 'Muhammad', honorificKey: 'prophet', imageryPolicy: 'default' }],
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Muhammad');
  });

  it('adds a YouTube link to the story at the cursor, and refuses any other link', async () => {
    const video = vi.fn();
    await mount({ insert: () => ({ image: vi.fn(), video }) });
    const input = container.querySelector<HTMLInputElement>('input[type="url"]');
    const type = async (value: string) => {
      await act(async () => {
        // React tracks the value itself: set it as the platform does, then tell React.
        const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        descriptor?.set?.call(input, value);
        input?.dispatchEvent(new Event('input', { bubbles: true }));
        await Promise.resolve();
      });
    };
    await type('https://example.com/video');
    await act(async () => {
      button('Add to the story')?.click();
      await Promise.resolve();
    });
    expect(container.textContent).toContain('Only YouTube videos can be added.');
    expect(video).not.toHaveBeenCalled();
    await type('https://youtu.be/abcdefghijk?t=95');
    await act(async () => {
      button('Add to the story')?.click();
      await Promise.resolve();
    });
    expect(video).toHaveBeenCalledWith({
      provider: 'youtube',
      videoId: 'abcdefghijk',
      start: 95,
      end: null,
    });
  });
});
