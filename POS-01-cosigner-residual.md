# POS-01: Cosigner source-ATA residual — DEX input never reconciled to the pool

## Severity
**MEDIUM** (contingent on a malicious or buggy whitelisted relayer). Not exploitable by an unprivileged user.

## Affected Instruction / Location
- `positions.rs` `open_position` staged-legs (cosigner) path: `fund_cosigner` 701-756 → route 759-827 → `sweep_cosigner_lamports` 822-826 → leftover check 980-982.
- `close_cosigner_ata_if_empty` called **only for the dest ATA** (line 814), never the source ATA.

## Root Cause

On Jupiter "staged/cosigner" routes (JUP_LEGS_BUFFER_SENTINEL at swap_data[0..8], line 692), the swap input is moved out of the pool-backed `executor_source_token` into the relayer-supplied ephemeral **cosigner**:

- SPL source (lines 734-745): `token::transfer` moves `swap_amount` from `executor_source_token` → `cosigner_src_ata`.
- Native source (lines 701-707): `fund_cosigner` moves `swap_amount` executor → cosigner.

The cosigner then runs the Jupiter route, which sells `amount_in` of the input. If `amount_in < swap_amount` (the relayer controls the legs blob byte layout that encodes `amount_in`), the residual `δ = swap_amount − amount_in` remains on the **cosigner's source ATA**.

Downstream, the code only:
- closes the **cosigner's DEST ATA** (`close_cosigner_ata_if_empty`, line 814), and
- sweeps the cosigner's **native lamports** (`sweep_cosigner_lamports`, 822-826).

It **never** returns the residual `δ` of the source token to the pool. The `SwapLeftoverTokens` guard at 980-982 reads `ctx.accounts.executor_source_token.amount`, but that account was fully drained into the cosigner at 734-745 — so it reads **0 and passes regardless of δ**. The guard is dead on this path.

## Impact

The pool releases `swap_amount` of input value but only `swap_amount − δ` is actually swapped; the residual `δ` is stranded/diverted onto the relayer-controlled cosigner source ATA. Repeated over sufficient trades, this drains a fraction of pool value per (malicious-relayer) staged open.

Because the relayer controls both the legs blob (`amount_in`) and the cosigner private key, a whitelisted-but-malicious relayer can skim δ from every staged open.

## Reachability

Requires a **whitelisted relayer** to (a) supply a staged route whose `amount_in < swap_amount`, and (b) control the cosigner key holding the residual. Veilo controls the whitelist; an **unprivileged attacker cannot** become a relayer or co-sign the cosigner transaction. Hence this is **contingent**, not unconditional.

## Fix

After the staged-legs completion, reconcile the **cosigner source ATA** back to the executor/pool — either transfer the residual input token into the executor source ATA (then let the existing `SwapLeftoverTokens` check at 980-982 enforce a full spend), or explicitly assert the post-swap source balance equals the expected depleted value and return it to the vault.

## References
- `positions.rs:692` (buffer sentinel), `positions.rs:701-756` (fund_cosigner), `positions.rs:759-827` (route + close-dest-only + lamport sweep), `positions.rs:980-982` (dead `SwapLeftoverTokens` guard), `positions.rs:814` (`close_cosigner_ata_if_empty` — dest only).
