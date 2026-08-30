# VeiloLayer Privacy Pool - Security Audit Report (Re-audited & Corrected)

## Program Information
- **Program ID:** `GYy4kM6GHhpgLCUscuABbzkD2ZbJ2fneYryaZ6Ch7fFU`
- **Repository:** [VeiloSolana/privacy-program](https://github.com/VeiloSolana/privacy-program)
- **Reviewed commit:** `e1b3bd0` ("Add audit context and clarify security comments") — the deployed mainnet source
- **Chain:** Solana (Anchor)
- **Re-audit date:** 2026-08-30

## Important - Read This First

This repo was **re-audited and corrected** after the initial submission. Two findings were found to be **false or overstated** and have been retracted/corrected:

- **RE-003** documents the **retraction of the fabricated CRIT-003** (the `PhoenixEmberUnwrap.claimant` structure it described does not exist at `e1b3bd0`) and the **correction of MED-001 → SWP-01** (real divergence, but measure-zero and no fund-loss impact; original PoCs used a wrong `FR_MODULUS`).
- See [RE-003-retraction-of-crit003.md](./RE-003-retraction-of-crit003.md).

## Executive Summary

An independent re-audit of the VeiloLayer `privacy_pool` at the deployed commit `e1b3bd0` was performed. The cryptographic root (Groth16 verifier + verifying keys) and the core value-conservation logic were verified sound. **No unconditional, unprivileged critical (fund-loss / double-mint / note-inflation) vulnerability was found.**

The genuine residual findings all sit on the **relayer-trust boundary** (contingent on a malicious or buggy whitelisted relayer) and are ranked accordingly.

## Findings Summary

| ID | Severity | Title | Status |
|---|---|---|---|
| POS-01 | MEDIUM | Cosigner source-ATA residual: DEX input never reconciled to pool | Genuine (relayer-contingent) |
| PHX-01 | MEDIUM | ember_unwrap doesn't verify EMBER delivered exactly `amount` USDC | Genuine (relayer-contingent) |
| SWP-01 | LOW/INFO | `reduce_to_field` off-by-one at exactly `FR_MODULUS` | Real divergence, measure-zero, no fund loss |
| RE-001 | INFO | Re-analysis: `init_if_needed` nullifier bypass | Validated |
| RE-002 | INFO | Re-analysis: relayer-float vault debit | Validated (safe, atomic) |
| RE-003 | RETRACT | Retraction of fabricated CRIT-003 + correction of MED-001 | Supersedes prior submission |

## Detailed Findings

- [POS-01: Cosigner source-ATA residual](./POS-01-cosigner-residual.md)
- [PHX-01: ember_unwrap residual](./PHX-01-ember-unwrap-residual.md)
- [SWP-01: reduce_to_field off-by-one](./SWP-01-reduce-to-field-off-by-one.md)
- [RE-001: Re-analysis of init_if_needed nullifier bypass](./RE-001-init-if-needed-reanalysis.md)
- [RE-002: Re-analysis of relayer-float vault debit](./RE-002-relayer-float-reanalysis.md)
- [RE-003: Retraction & corrections](./RE-003-retraction-of-crit003.md)

## Verification Evidence

- [verification-notes.md](./verification-notes.md) — Groth16 verifier/VK soundness, value conservation, clean ephemeral/prediction paths, and empty unprivileged surface.

## PoC Scripts
- `poc-standalone.js` — No-dependency JavaScript PoC for SWP-01 (corrected modulus)
- `tests/veilo-poc.test.ts` — TypeScript PoC suite (corrected; fabricated CRIT-003 removed)
- `tests/reduce_to_field_poc.rs` — Rust unit test for the off-by-one (corrected modulus)

## Scope

### In-Scope Contracts
- `programs/privacy-pool/src/lib.rs`
- `programs/privacy-pool/src/swap.rs`
- `programs/privacy-pool/src/perps.rs`
- `programs/privacy-pool/src/phoenix.rs`
- `programs/privacy-pool/src/positions.rs`
- `programs/privacy-pool/src/predictions.rs`
- `programs/privacy-pool/src/zk.rs`
- `programs/privacy-pool/src/merkle_tree.rs`
- `programs/privacy-pool/src/groth16.rs`
- `programs/privacy-pool/src/vk_constants.rs`

### Out-of-Scope
- Frontend/web applications
- Third-party Jupiter/Raydium/Phoenix/EMBER protocols
- Client-side note generation
- ZK circuit logic (assumed correct; circuit sources are not in the repo — see verification-notes.md)

## Trust Boundary Note

The protocol gates every value-moving instruction (except `deposit`) behind a **whitelisted relayer** (`cfg.is_relayer`) plus identity binding (`relayer == ext_data.relayer`). The genuine residual findings (POS-01, PHX-01) therefore require a **malicious or buggy whitelisted relayer**; an unprivileged attacker cannot trigger them. Upstream `main` already carries post-`e1b3bd0` hardening (claimant co-sign `cb1022d`, swap bounds `8decb20`), so findings are framed strictly against the deployed commit.
