/**
 * Host half of dsh-smooth-chat. Every behaviour this package carries lives in
 * the browser half; the host registers no route, holds no settings and keeps
 * no state, so activation is a no-op that exists only because the roster entry
 * in cordis.patch.yml names a package the host loader then imports.
 */
import { PACKAGE_NAME } from '../contracts/package'

/** The service name the host loader files this plugin under. */
export const name = PACKAGE_NAME

/**
 * Activate the host half.
 * @param _ctx - host plugin context; unused, kept for the loader's call shape.
 */
export function apply(_ctx: unknown): void {}
