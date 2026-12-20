/**
 * Lirune Reader Mobile — Shared Page Navigation Command Bus
 *
 * Allows hardware volume keys and reader overlays to request next/previous page turns
 * across paged and scrolled reader engines without duplicating event wiring per format.
 */

export type PageNavigationDirection = 'next' | 'prev';

export interface PageNavigationCommand {
  bookId: string;
  direction: PageNavigationDirection;
  source: 'volume' | 'tap';
}

type Listener = (command: PageNavigationCommand) => void;
const listeners = new Set<Listener>();

export function mapVolumeKeyToDirection(
  key: 'up' | 'down',
  reverse: boolean
): PageNavigationDirection {
  if (reverse) {
    return key === 'up' ? 'next' : 'prev';
  }
  return key === 'down' ? 'next' : 'prev';
}

export function subscribePageNavigation(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitPageNavigation(command: PageNavigationCommand): void {
  for (const listener of [...listeners]) {
    listener(command);
  }
}
