import { estimateCurrentServerTimeMs } from './serverClockSync.ts'
import type {
  CredentialRecord,
  CredentialStatus,
  ExamAttemptState,
  ServerClockAnchor,
} from './types.ts'

export function recordExamAnswer(
  attempt: ExamAttemptState,
  questionId: string,
  choiceId: string,
  anchor: ServerClockAnchor,
  currentMonotonicMs: number,
): ExamAttemptState {
  if (attempt.submittedAtServerMs !== null) {
    throw new Error('Exam attempt has already been submitted')
  }

  const serverNow = estimateCurrentServerTimeMs(anchor, currentMonotonicMs)
  if (serverNow > attempt.examEndsAtServerMs) {
    throw new Error('Cannot modify answers after exam end time')
  }

  return {
    ...attempt,
    answers: {
      ...attempt.answers,
      [questionId]: choiceId,
    },
  }
}

export function submitExamAttempt(
  attempt: ExamAttemptState,
  anchor: ServerClockAnchor,
  currentMonotonicMs: number,
): { attempt: ExamAttemptState; accepted: boolean; reason?: string } {
  if (attempt.submittedAtServerMs !== null) {
    return { attempt, accepted: true, reason: 'Already submitted (idempotent)' }
  }

  const serverNow = estimateCurrentServerTimeMs(anchor, currentMonotonicMs)
  const hardDeadline = attempt.examEndsAtServerMs + attempt.gracePeriodMs
  if (serverNow > hardDeadline) {
    return {
      attempt,
      accepted: false,
      reason: 'Submission exceeded server grace window',
    }
  }

  return {
    accepted: true,
    attempt: {
      ...attempt,
      submittedAtServerMs: serverNow,
    },
  }
}

export function classifyCredentialExpiry(
  record: CredentialRecord,
  nowMs: number,
  warningWindowMs = 30 * 24 * 60 * 60 * 1000,
): CredentialStatus {
  if (nowMs >= record.expiresAtMs) {
    return 'expired'
  }
  if (record.expiresAtMs - nowMs <= warningWindowMs) {
    return 'expiring_soon'
  }
  return 'active'
}
