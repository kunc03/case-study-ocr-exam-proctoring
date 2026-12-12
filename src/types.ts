export interface ClockSyncSample {
  clientSendMonoMs: number
  clientReceiveMonoMs: number
  serverNowMs: number
}

export interface ServerClockAnchor {
  serverTimestampAtAnchorMs: number
  localMonotonicAnchorMs: number
  roundTripMs: number
}

export interface OcrCandidateMatch {
  rawLine: string
  normalizedDigits: string
  structurallyValid: boolean
  similarityToExpected: number
  accepted: boolean
}

export interface ExamAttemptState {
  attemptId: string
  candidateId: string
  examEndsAtServerMs: number
  gracePeriodMs: number
  submittedAtServerMs: number | null
  answers: Record<string, string>
}

export type CredentialStatus = 'active' | 'expiring_soon' | 'expired'

export interface CredentialRecord {
  credentialId: string
  holderName: string
  expiresAtMs: number
}
