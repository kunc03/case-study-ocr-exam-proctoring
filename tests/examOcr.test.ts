import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  getRemainingExamMs,
  pickBestClockAnchor,
} from '../src/serverClockSync.ts'
import {
  isValid16DigitStructure,
  matchBestOcrIdCandidate,
  normalizeOcrDigitToken,
} from '../src/fuzzyIdOcrParser.ts'
import {
  classifyCredentialExpiry,
  recordExamAnswer,
  submitExamAttempt,
} from '../src/examSessionGuard.ts'
import type { ExamAttemptState } from '../src/types.ts'

describe('serverClockSync & examSessionGuard', () => {
  it('picks lowest-RTT sync probe and resists OS wall-clock tampering via monotonic deltas', () => {
    const anchor = pickBestClockAnchor([
      { clientSendMonoMs: 1_000, clientReceiveMonoMs: 1_400, serverNowMs: 1_700_000_000_000 },
      { clientSendMonoMs: 2_000, clientReceiveMonoMs: 2_040, serverNowMs: 1_700_000_001_000 },
    ])

    assert.equal(anchor.roundTripMs, 40)
    assert.equal(anchor.serverTimestampAtAnchorMs, 1_700_000_001_020)

    const examEnds = 1_700_000_061_020 // 60s exam
    const remainingAfter30s = getRemainingExamMs(examEnds, anchor, 32_040)
    assert.equal(remainingAfter30s, 30_000)

    const attempt: ExamAttemptState = {
      attemptId: 'att-1',
      candidateId: 'cand-1',
      examEndsAtServerMs: examEnds,
      gracePeriodMs: 5_000,
      submittedAtServerMs: null,
      answers: {},
    }

    const updated = recordExamAnswer(attempt, 'q1', 'B', anchor, 32_040)
    assert.equal(updated.answers.q1, 'B')

    // Within 5s grace window after end
    const submittedInGrace = submitExamAttempt(updated, anchor, 65_040)
    assert.equal(submittedInGrace.accepted, true)

    // Past grace window
    const late = submitExamAttempt(updated, anchor, 70_000)
    assert.equal(late.accepted, false)
  })

  it('classifies bulk certification credential expiration windows', () => {
    const now = Date.parse('2026-06-01T00:00:00Z')
    assert.equal(
      classifyCredentialExpiry(
        { credentialId: 'c1', holderName: 'Demo User A', expiresAtMs: now - 1 },
        now,
      ),
      'expired',
    )
    assert.equal(
      classifyCredentialExpiry(
        {
          credentialId: 'c2',
          holderName: 'Demo User B',
          expiresAtMs: now + 10 * 24 * 60 * 60 * 1000,
        },
        now,
      ),
      'expiring_soon',
    )
  })
})

describe('fuzzyIdOcrParser (synthetic data)', () => {
  it('repairs OCR glyph misreads and scores fuzzy similarity cleanly', () => {
    assert.equal(normalizeOcrDigitToken('33O1-I25B-9OO1'), '330112589001')
    assert.equal(isValid16DigitStructure('3326011505990001'), true)
    assert.equal(isValid16DigitStructure('0000011505990001'), false)

    const syntheticTarget = '3326011505990001'
    const ocrLines = [
      'PROVINSI JAWA TENGAH',
      'NIK : 3326OI15O599OOOI', // O/I misreads repaired to 0/1 -> exact match!
      'NAMA : CONTOH PESERTA',
    ]

    const match = matchBestOcrIdCandidate(ocrLines, syntheticTarget)
    assert.ok(match)
    assert.equal(match.normalizedDigits, syntheticTarget)
    assert.equal(match.structurallyValid, true)
    assert.equal(match.similarityToExpected, 1)
    assert.equal(match.accepted, true)
  })
})
