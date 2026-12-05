/**
 * Every feature this plugin ships, each manifest joined to its installer, in
 * the ascending order the manifests declare. The order is the install order,
 * so a feature listed later sees a settled page.
 *
 * The list is generated from the feature directories (scripts/generate.mjs), so
 * adding a feature adds a directory and nothing else.
 */

export { FEATURES } from './registry.generated'
