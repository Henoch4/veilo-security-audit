# Verification Notes — Cryptographic Root & Clean Paths (commit `e1b3bd0`)

This is the supporting evidence for why there is **no unconditional critical** in this re-audit. It documents, with source references, what was verified sound so the submission's scope and honesty are explicit.

## 1. Groth16 verifier — sound (no bypass, no stub)

- `groth16.rs` `verify()` (156-205): real `alt_bn128_pairing` check; `Ok(true)` reached only after `prepare_inputs()` and a pairing product == 1. Not a stub/skip.
- Invoked as `verifier.verify()?` + `require!(ok)` at `zk.rs:227-229` (transaction) and `zk.rs:325-327` (swap). No caller bypasses it.
- VKs (`vk_constants.rs`): each of alpha / IC[0..8] / beta / gamma / delta verified **on-curve, in r-subgroup, canonical, non-trivial**, with correct public-input counts (TX=8, SWAP=10). TX/SWAP share alpha/beta/gamma (universal-setup artifact) but have distinct delta + IC → no cross-circuit proof substitution.
- Input binding (`zk.rs:183-200`, `273-298`): the same `i64`/`u64` value feeds both the proof (via `i64_to_field_be`/`u64_to_field_be`) and the vault transfer (`user pub amount`). Negative ⇒ `Fr − |value|` mirrored by `unsigned_abs()`. No sign/decode split.
- Canonical encoding: root, both nullifiers, both commitments `require_canonical` (`zk.rs:173-177`, `263-267`). `proof_a` deserialized with `Validate::Yes`.

**Result: no way to mint notes or withdraw unbacked funds through the verifier or VK.**

## 2. Value conservation in the core (`lib.rs`)

- `handle_public_amount` (4935-5097): deposit requires `fee == refund == 0` (4966); withdrawal computes `fee_plus_refund = fee + refund` (5018), `to_recipient = withdrawal − fee − refund` (5023-5024); relayer gets only `fee + refund` (5097).
- Double-spend blocked: nullifiers are `init` PDAs; reuse fails at account resolution; must be non-zero, distinct, unspent.
- Merkle freshness bounded: `is_known_root` ≤ 256-deep history.
- Every append is collateralized: deposit pays; swap requires `vault_amount >= dest_amount` (swap.rs:868); merge requires exact balance sum (positions.rs:2302-2305).

## 3. Ephemeral / prediction paths — verified CLEAN (no issue found)

Deep-audited at the reviewer's request (the newest code):

- **`prediction_reissue`** (ephemeral_deposit, predictions.rs:317-558): requires whitelisted relayer + relayer-identity match (351-352), valid Groth16 deposit proof (392), the **claimant (ephemeral key) co-signs** as ATA authority (433, 490), burns two non-zero input nullifiers (400-421), and only mints notes after verifying `ephemeral_ata.amount >= reissue_amount + fee` (458-461) then transferring the **real USDC** into the vault (484-494). **Notes minted = real USDC returned. No inflation.**
- **`prediction_open`** (ephemeral_withdraw, 62-309): spends two real nullifiers, `public_amount = −(deposit_amount+fee)` (158); circuit enforces `sumOuts = sumIns − deposit_amount − fee`, so the vault never pays out more than the notes' value (no cross-user vault drain). Vault balance checked (136-139).
- `slot.reissued` has no profit cap (426, 437-439) — but each reissue requires real USDC to flow from the ephemeral ATA, so there is no free mint.

## 4. Unprivileged surface is nearly empty by design

Every value-moving instruction except `deposit` requires `cfg.is_relayer(&relayer)` **and** `relayer == ext_data.relayer` (e.g. prediction_open predictions.rs:98-99, prediction_reissue 351-352, phoenix_queue_withdraw phoenix.rs:1108, swap, perps, positions). Deposits only add value.

## Conclusion

There is **no unconditional, unprivileged critical (fund-loss / double-mint / note-inflation)** at `e1b3bd0`. The genuine residual findings (POS-01, PHX-01) sit on the **relayer-trust boundary** and are contingent on a malicious/buggy whitelisted relayer.
