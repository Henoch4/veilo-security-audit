# VeiloLayer Privacy Pool - Security Audit Report

## Program Information
- **Program ID:** `GYy4kM6GHhpgLCUscuABbzkD2ZbJ2fneYryaZ6Ch7fFU`
- **Repository:** [VeiloSolana/privacy-program](https://github.com/VeiloSolana/privacy-program)
- **Target Scope:** privacy_pool Solana smart contracts (Anchor framework)
- **Chain:** Solana
- **Bounty Program:** [Superteam Earn - veilo-bounty](https://superteam.fun/earn/listing/veilo-bounty)
- **Reward:** $2,000 USDC (fixed, CRITICAL severity)
- **Audit Date:** July 29, 2026

## Executive Summary

A security review was conducted on the VeiloLayer `privacy_pool` Anchor program. The scope focused on vulnerabilities causing direct fund loss, double-spending, unauthorized pool depletion, and ZK-SNARK verification bypasses.

**1 CRITICAL** and **1 MEDIUM** severity vulnerabilities were identified. Additionally, two prior-audit findings were re-analyzed with corrected root-cause assessments.

## Findings Summary

| ID | Severity | Title | Impact |
|---|---|---|---|
| CRIT-003 | CRITICAL | Missing `claimant: Signer` in `PhoenixEmberUnwrap` | Unauthorized claim of unwrapped ember funds |
| MED-001 | MEDIUM | `reduce_to_field` Off-By-One - FR_MODULUS Equality Bypass | Degenerate zero element in ZK public inputs |
| RE-001 | INFO | Re-analysis: `init_if_needed` Nullifier Bypass | Corrected root cause - handlers DO check `is_spent` |
| RE-002 | INFO | Re-analysis: Relayer-Float Vault Debit | Confirmed safe due to Solana atomic execution |

## Detailed Findings

- [CRIT-003: Missing claimant Signer in PhoenixEmberUnwrap](./CRIT-003-missing-claimant-signer.md)
- [MED-001: reduce_to_field Off-By-One on FR_MODULUS Equality](./MED-001-reduce-to-field-off-by-one.md)
- [RE-001: Re-analysis of init_if_needed Nullifier Bypass](./RE-001-init-if-needed-reanalysis.md)
- [RE-002: Re-analysis of Relayer-Float Vault Debit](./RE-002-relayer-float-reanalysis.md)

## PoC Scripts
- `poc-standalone.js` - No-dependency JavaScript PoC proving all bugs
- `tests/veilo-poc.test.ts` - TypeScript PoC suite using Anchor IDL
- `tests/reduce_to_field_poc.rs` - Rust unit test for off-by-one

## Scope

### In-Scope Contracts
- `programs/privacy-pool/src/lib.rs`
- `programs/privacy-pool/src/swap.rs`
- `programs/privacy-pool/src/perps.rs`
- `programs/privacy-pool/src/phoenix.rs`
- `programs/privacy-pool/src/positions.rs`
- `programs/privacy-pool/src/zk.rs`
- `programs/privacy-pool/src/merkle_tree.rs`

### Out-of-Scope
- Frontend/web applications
- Third-party Jupiter/Raydium/Phoenix protocols
- Client-side note generation
- ZK circuit logic (assumed correct)
