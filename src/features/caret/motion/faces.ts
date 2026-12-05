/**
 * Which faces the measured surfaces are drawn in, and when a remembered reading
 * has to be dropped.
 *
 * A face arriving re-wraps text without touching any style or word, so a probe
 * reading taken before it is wrong afterwards. Only a face a measured surface
 * really names counts: the transcript's code and formula faces load one by one
 * as a long session mounts, and each would otherwise drop every reading and
 * measure the caret again in a frame already paying for the mount.
 */

/**
 * How many times the loaded faces have changed. Part of a plain reading's key,
 * so the reading is taken again once a face lands.
 */
let faceGeneration = 0

/** The `font-family` lists of every surface measured so far. */
const measuredFamilies = new Set<string>()

/** The generation a probe reading is taken under. */
export function caretFaceGeneration() {
  return faceGeneration
}

/** One `font-family` list's names, unquoted and lower-cased, as a face's `family` is compared to them. */
function familyNames(list: string) {
  return list.split(',').map(name => name.trim().replace(/^["']|["']$/g, '').toLowerCase())
}

/** Remember the family list a surface is drawn in; read in a frame's read phase. */
export function noteMeasuredFamily(surface: Element) {
  measuredFamilies.add(getComputedStyle(surface).fontFamily)
}

/**
 * Faces finished loading.
 *
 * @returns whether a measured surface is drawn in one of them, so the caret
 *     has to be measured again.
 */
export function noteFacesLoaded(faces: Iterable<FontFace>) {
  const loaded = new Set<string>()
  for (const face of faces) loaded.add(familyNames(face.family)[0])
  for (const list of measuredFamilies) {
    if (!familyNames(list).some(name => loaded.has(name))) continue
    faceGeneration += 1
    return true
  }
  return false
}
