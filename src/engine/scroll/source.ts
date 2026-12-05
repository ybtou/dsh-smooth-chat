
/** Sources that ask for a position to be written, ranked against each other when two meet on one container. */
export type ScrollSource = 'jump' | 'fold' | 'reader' | 'composer' | 'follow' | 'process'

/** Each source's rank; a higher rank's claim stands over a lower one's. */
export const SCROLL_SOURCE_RANK: Record<ScrollSource, number> = {
  process: 1,
  follow: 2,
  composer: 3,
  reader: 4,
  fold: 5,
  jump: 6,
}

/** The sources that only follow the end: the reader holding a container stops them. */
export const FOLLOWING_SOURCES = new Set<ScrollSource>(['composer', 'follow', 'process'])