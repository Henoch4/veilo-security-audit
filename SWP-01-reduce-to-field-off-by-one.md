# SWP-01: `reduce_to_field` Off-By-One at exactly `FR_MODULUS`

## Severity
**LOW / INFO** — real divergence, but measure-zero and **no fund-loss impact**. (The prior submission rated this MEDIUM; see retraction note.)

## Affected Locations
- `lib.rs` ~480-517 — `ExtData::hash()` / `reduce_to_field()`
- `swap.rs` 63-99 — `SwapParams::hash()` / `reduce_to_field()`

## Root Cause

`reduce_to_field` reduces a 32-byte value into the BN254 scalar field via byte-by-byte comparison. When the input **equals `FR_MODULUS` exactly**, the loop continues past the last byte without setting `needs_reduction`, so it returns the raw, non-canonical `FR_MODULUS` instead of `0`. `zk.rs::reduce_to_field_be` handles this case correctly (reduces equality to zero / rejects with `require_canonical`).

The **correct** BN254 Fr modulus (authoritative, gnark-crypto `ecc/bn254/fr`, arkworks `ark_bn254::Fr`):
```
FR_MODULUS = 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001
           = 21888242871839275222246405745257275088548364400416034343698204186575808495617
```

## Corrected Impact (vs. the prior MED-001)

The prior write-up overstated this as a MEDIUM with the implication it could inject a degenerate zero element into ZK public inputs. That is **not reachable**:

1. **Only public keys** flow through `reduce_to_field`/`reduce_to_field_be` — used inside `ExtData::hash()` and `SwapParams::hash()`, not the `public_amount`/`swap_amount` value fields.
2. **`public_amount` is bound via `i64_to_field_be`** (zk.rs:186), which always produces a canonical value `< FR_MODULUS`. No amount ever passes through the buggy reducer.
3. **The verifier hard-rejects `>= FR_MODULUS`** via `require_canonical` / `is_less_than` (zk.rs:35-36, 173-177, 263-267), so even a non-canonical value in the hash cannot reach the circuit as a field element.
4. **Probability = measure-zero.** A random 32-byte value equals `FR_MODULUS` with probability ≈ 2⁻²⁵⁴. `ExtData::hash()` output is a hash, so hitting it exactly is cryptographically infeasible.
5. **Worst-case effect** if it ever triggered: the on-chain computed `ext_data_hash` diverges → the instruction fails its own equality check → **self-tx DoS only, never pool loss.**

## Addendum: prior PoCs used the WRONG constants

The original `poc-standalone.js` used `[0x30, 0x6E, 0x4D, 0xDA, ...]` and `tests/reduce_to_field_poc.rs` / `veilo-poc.test.ts` used `[0x01, 0x00, ...]`. **Neither is the BN254 Fr modulus**, so those PoCs were reducing against a bogus constant and proved nothing. All PoCs in this repo now use the correct `0x30644e72…0001`.

## Proof of Concept

See `poc-standalone.js` (no dependencies):
```
Input == FR_MODULUS
  lib.rs/swap.rs reduce_to_field -> returns FR_MODULUS (non-canonical): true
  zk.rs reduce_to_field_be        -> returns 0 (canonical):            true
  DIVERGENCE: CONFIRMED
VERDICT: Real divergence, but measure-zero and no fund-loss impact. Not exploitable.
```

## Remediation
Use `reduce_to_field_be` (zk.rs) consistently across `lib.rs`/`swap.rs`, or add an explicit `input == FR_MODULUS → return 0` case, and add `require_canonical` on all six public inputs for uniformity.

## References
- `zk.rs:28-31` (`FR_MODULUS_BE`), `zk.rs:35-38` (`require_canonical`), `zk.rs:51-84` (`reduce_to_field_be`)
- `zk.rs:186` (`i64_to_field_be` for public_amount)
- Authoritative modulus: [`consensys/gnark-crypto` `ecc/bn254/fr`](https://pkg.go.dev/github.com/consensys/gnark-crypto/ecc/bn254/fr) — `q[base16] = 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001`
