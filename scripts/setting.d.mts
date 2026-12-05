export const ENV_FILES: readonly string[];

export function setting(
  name: string,
  options?: {
    env?: Record<string, string | undefined>;
    files?: readonly string[];
    read?: (file: string) => string | undefined;
  },
): string | undefined;
