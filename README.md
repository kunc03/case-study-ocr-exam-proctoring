# Enterprise Certification, Online Exam & Fuzzy ID-OCR Portal

> **Architecture Case Study & Clean-Room Reference Implementation**  
> **NDA Notice:** This repository contains a clean-room reference implementation and architectural documentation written from scratch to demonstrate monotonic server-time exam synchronization, dual-engine fuzzy OCR post-processing, and certification credential lifecycle checks. No proprietary client code, real PII/identity records, or production assets are included. All test strings are purely synthetic.

---

## Context & Engineering Problem

High-stakes national certification portals face three recurring technical challenges:
1. **Exam timer tampering & drift:** Relying on browser `Date.now()` allows candidates (or unsynchronized OS clocks) to stretch exam timers. Timers must anchor to **server time** and advance via **monotonic uptime deltas** (`performance.now()`), paired with WebSocket room state synchronization.
2. **Noisy client-side ID OCR:** Browser OCR engines (PaddleJS OCR / Tesseract.js) frequently confuse visually similar glyphs (`O` vs `0`, `I/l` vs `1`, `B` vs `8`, `S` vs `5`) on 16-digit national IDs under uneven lighting. Post-processing and fuzzy Levenshtein scoring markedly reduce false rejections.
3. **Bulk credential tracking:** Operations teams issue thousands of certification cards and track upcoming expirations and multi-tab Excel/PDF report exports.

---

## Reference System Architecture

```mermaid
flowchart LR
  subgraph Client["Exam & Verification Client (React + Redux + MUI)"]
    OCR["Client OCR Workers (Paddle / Tesseract)"]
    FUZZY["Fuzzy Digit Normalizer & Structural Check"]
    TIMER["Monotonic Server-Clock Synchronizer"]
    PROCTOR["Live Room WebSocket & Video Hooks"]
  end

  subgraph Server["Certification Backend"]
    TIME["Authoritative Server Clock & Deadline Guard"]
    EXAM["Exam Answer & Submission Store"]
    CERT["Bulk Credential & Report Pipeline"]
  end

  OCR --> FUZZY
  FUZZY -->|"Synthetic/Masked Score"| EXAM
  TIMER <-->|"RTT-Compensated Anchor"| TIME
  PROCTOR <--> TIME
  EXAM --> CERT
```

---

## Anti-Drift Exam Clock Calibration Sequence

```mermaid
sequenceDiagram
  participant Client as Exam Browser (monotonic clock)
  participant Server as Authoritative Exam Server

  Client->>Server: GET /exam/sync (t0 = perfNow)
  Server-->>Client: { serverNowMs, examEndsAtServerMs } (t1 = perfNow)
  Note over Client: rtt = t1 - t0<br/>estimatedServerAtT1 = serverNowMs + rtt / 2
  loop Every Timer Tick
    Client->>Client: currentServerMs = estimatedServerAtT1 + (perfNow - t1)
    Note over Client: Immune to OS wall-clock tampering
  end
```

---

## Repository Structure

```text
├── README.md
├── package.json
├── tsconfig.json
└── src/
    ├── types.ts               # Sync anchors, OCR candidate matches, exam & credential models
    ├── serverClockSync.ts     # RTT-compensated monotonic server-time exam clock
    ├── fuzzyIdOcrParser.ts    # OCR glyph normalization, structural check & Levenshtein matching
    └── examSessionGuard.ts    # Submission deadline enforcement & credential expiry classifier
└── tests/
    └── examOcr.test.ts        # Unit tests using synthetic fixtures and Node test runner
```

---

## Running Verification Locally

Requires **Node.js >= 22.6**:

```bash
npm test
npm run typecheck
```
