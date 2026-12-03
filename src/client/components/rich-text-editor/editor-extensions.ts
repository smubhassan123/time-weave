import { Node } from '@tiptap/core';
import type { AnyExtension } from '@tiptap/core';
import { UndoRedo } from '@tiptap/extensions';

import { honorificForms } from '@/shared/conventions';
import { behaviorsFor, extensionsFor } from '@/shared/editor';
import type { MentionIndex, RichTextField } from '@/shared/editor';

import { NODE_VIEWS } from './node-views';
import type { PersonTarget } from './people';
import type { PickerStore } from './picker-store';
import { pickerTriggers } from './suggestions';
import type { PickerSources } from './suggestions';

export interface EditorWiring {
  readonly people: () => MentionIndex<PersonTarget>;
  /** The honorific key of an entity, for typing an honorific after its mention. */
  readonly honorificOf: (entityId: string) => string | null;
  readonly sources: PickerSources;
  readonly store: PickerStore;
}

/** The schema's nodes, each with the view that shows it inside the editor. */
function withNodeViews(extensions: AnyExtension[]): AnyExtension[] {
  return extensions.map((extension) =>
    extension instanceof Node && Object.hasOwn(NODE_VIEWS, extension.name)
      ? extension.extend({
          addNodeView: () => NODE_VIEWS[extension.name as keyof typeof NODE_VIEWS],
        })
      : extension,
  );
}

/**
 * Everything the editor of one field is made of: the field's schema (`extensionsFor`, defined
 * once), how its nodes look, the shortcuts and honorific typing, the pickers, and undo and redo.
 */
export function editorExtensions(field: RichTextField, wiring: EditorWiring): AnyExtension[] {
  return [
    ...withNodeViews(extensionsFor(field)),
    ...behaviorsFor(field, {
      honorifics: honorificForms,
      honorificOf: wiring.honorificOf,
      mentionIndex: wiring.people,
    }),
    ...pickerTriggers(wiring.sources, wiring.store),
    UndoRedo,
  ];
}
