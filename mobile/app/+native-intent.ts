export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  if (/^(?:content|file):\/\//i.test(path)) {
    // Let _layout.tsx handle external file URIs without Expo Router routing to +not-found.
    return initial ? '/' : null;
  }
  return path;
}
