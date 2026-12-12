import type { ClockSyncSample, ServerClockAnchor } from './types.ts'

/**
 * Calibrates a monotonic server-clock anchor using round-trip half-latency compensation.
 * Subsequent time queries rely exclusively on local monotonic deltas so OS wall-clock
 * tampering cannot stretch an active exam timer.
 */
export function calibrateServerAnchor(sample: ClockSyncSample): ServerClockAnchor {
  const rtt = Math.max(0, sample.clientReceiveMonoMs - sample.clientSendMonoMs)
  return {
    serverTimestampAtAnchorMs: sample.serverNowMs + Math.round(rtt / 2),
    localMonotonicAnchorMs: sample.clientReceiveMonoMs,
    roundTripMs: rtt,
  }
}

/**
 * Selects the calibration sample with the lowest RTT from a burst of sync probes
 * to minimize asymmetric network jitter.
 */
export function pickBestClockAnchor(samples: readonly ClockSyncSample[]): ServerClockAnchor {
  if (samples.length === 0) {
    throw new Error('At least one clock sync sample is required')
  }

  let best = calibrateServerAnchor(samples[0]!)
  for (let i = 1; i < samples.length; i += 1) {
    const candidate = calibrateServerAnchor(samples[i]!)
    if (candidate.roundTripMs < best.roundTripMs) {
      best = candidate
    }
  }
  return best
}

export function estimateCurrentServerTimeMs(
  anchor: ServerClockAnchor,
  currentMonotonicMs: number,
): number {
  const elapsedMono = Math.max(0, currentMonotonicMs - anchor.localMonotonicAnchorMs)
  return anchor.serverTimestampAtAnchorMs + elapsedMono
}

export function getRemainingExamMs(
  examEndsAtServerMs: number,
  anchor: ServerClockAnchor,
  currentMonotonicMs: number,
): number {
  const estimatedServerNow = estimateCurrentServerTimeMs(anchor, currentMonotonicMs)
  return Math.max(0, examEndsAtServerMs - estimatedServerNow)
}
