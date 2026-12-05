import { effortSteps } from './ladder'
import type { EffortStep } from './ladder'
import { MODEL_EFFORT_DEFAULT } from '../../shared/model-labels'

/**
 * What the slider reads: one model's ladder and the rung in force, in the shape
 * upstream's catalogue answers with.
 *
 * The catalog names a level by an id and, when the adapter gives one, a name.
 * ladder.ts works in names, so the id stands in wherever no name came. The rung
 * in force is the selection's own effort when it names one, and the model's
 * default otherwise — the same resolution the host's own control makes.
 */
export interface EffortReading {
  reasoning: { defaultEffort?: string, efforts: { id: string, name: string }[] }
  effective: string | undefined
  /** The word the trigger shows: the rung's name, or the model's default. */
  label: string
}

/** The reasoning block the host's catalog carries for one model. */
export interface EffortLevel {
  id: string
  label?: string
  name?: string
}

/** The model-level view this module reads: its reasoning descriptor. */
export interface EffortModel {
  reasoning?: { defaultEffort?: string, efforts: EffortLevel[] } | null
}

/**
 * Resolve one model's ladder.
 *
 * @param model - the model whose ladder is wanted, or null when the catalog
 *     names none.
 * @param reasoningEffort - the effort the session selected, if it selected one.
 * @returns the reading, or null when the model declares no levels at all.
 */
export function readEffort(model: EffortModel | null, reasoningEffort: string | undefined): EffortReading | null {
  const reasoning = model?.reasoning
  const declared = reasoning?.efforts
  if (reasoning === undefined || reasoning === null || declared === undefined || declared.length === 0) return null
  const efforts = declared.map(level => ({ id: level.id, name: level.label ?? level.name ?? level.id }))
  const effective = reasoningEffort ?? reasoning.defaultEffort
  const named = effective === undefined
    ? undefined
    : efforts.find(level => level.id === effective)?.name
  return {
    reasoning: { defaultEffort: reasoning.defaultEffort, efforts },
    effective,
    label: named ?? (effective ?? MODEL_EFFORT_DEFAULT),
  }
}

/** The ladder a reading resolves to, for anything that needs the ordered steps. */
export function ladderOf(reading: EffortReading | null, defaultName = MODEL_EFFORT_DEFAULT): { steps: EffortStep[], index: number } {
  return reading === null ? { steps: [], index: -1 } : effortSteps(reading, defaultName)
}
