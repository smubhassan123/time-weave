export function listObjectKeys(db: unknown, prefix?: string): Promise<string[]>;

export function backupObjects(
  db: unknown,
  io: {
    writeObject: (path: string, content: Uint8Array) => Promise<void> | void;
    log: (message: string) => void;
    warn: (message: string) => void;
  },
): Promise<{ count: number; bytes: number; skipped: string[] }>;

export function restoreObjects(
  db: unknown,
  io: {
    keys: readonly string[];
    readObject: (key: string) => Promise<Uint8Array> | Uint8Array;
    log: (message: string) => void;
  },
): Promise<{ count: number; bytes: number }>;
