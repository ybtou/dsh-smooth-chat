export { install as installModelSeat } from '../../src/features/model-seat/model-seat.ts'
export { readMotion, writeMotion, subscribeMotion } from '../../src/features/model-seat/settings.ts'

// The page renders the entry itself, so it needs the same React the bundle was
// built against. esbuild bundles react into this IIFE for the test only; the
// shipped bundle keeps it external and asks the page for the host's copy.
import * as React from 'react'
import * as ReactDOMClient from 'react-dom/client'

const scope = globalThis as { __React?: unknown, __ReactDOMClient?: unknown }
scope.__React = React
scope.__ReactDOMClient = ReactDOMClient
