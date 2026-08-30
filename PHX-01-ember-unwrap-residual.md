# PHX-01: ember_unwrap doesn't verify EMBER actually delivered USDC

## Severity
**MEDIUM** (contingent on a malicious/buggy whitelisted relayer). Not exploitable by an unprivileged user.

## Affected Instruction / Location
- `phoenix.rs` `handle_ember_unwrap`, lines 1520-1671.
- EMBER withdraw CPI at 1638; USDC transfer to vault at 1641-1652; escrow credit at 1660-1669.

## Root Cause

The `ember_unwrap` flow burns PhUSD via the EMBER CPI (which sends USDC to the executor's USDC ATA) and then credits the pool. The handler:

1. Requests `amount` from EMBER (line 1607, 1638): `Some(amount)` → EMBER burns PhUSD and delivers USDC to `executor_token_account`.
2. Transfers exactly `amount` USDC to the vault (1641-1652).
3. Credits `pending_reissue.amount += amount` (1667-1669), which is what `phoenix_reissue_notes` may later mint as notes.

**The handler never asserts that the executor's USDC ATA is fully drained.** Because `token::transfer(amount)` requires `executor_token_account.amount >= amount`, the pool cannot be *over*-credited (good). But nothing requires that EMBER delivered no more than `amount`. If EMBER delivers **more** than the requested `amount` (or the relayer requests a smaller `amount` than the queue holds), the excess stays on the relayer-controlled executor USDC ATA and is **never** credited to `pending_reissue` → it never returns to the pool as notes or TVL.

## Mitigations present in code (why it's not worse)

- `new_pending <= slot.withdrawn` (line 1531) and `slot.withdrawn <= slot.amount` bound the total reissuable/mintable amount to what was actually queued for withdrawal. Aggregate-balanced.
- The transfer at 1641-1652 cannot pull more than the account holds, so no over-credit.

So the residual is bounded to `amount_in_queue − amount` stranded on the executor ATA, reachable only by a relayer that elects to under-request.

## Impact

A whitelisted relayer can strand a bounded residual of pool USDC on its own executor ATA (relayer-controlled), never reconciled back to the vault/TVL. Per-exit, bounded by the slot cap; not a full-pool drain.

## Reachability

Requires a **whitelisted relayer** to run `ember_unwrap` with `amount` below the actually-delivered balance. An **unprivileged user cannot** call this (relayer-gated, relayer identity bound). Contingent, not unconditional.

## Fix

After the EMBER withdraw CPI, assert the executor USDC ATA is **fully drained** to the vault (transfer the entire `executor_token_account.amount`, not a fixed `amount`), and credit `pending_reissue` by exactly the observed USDC received. This removes the stranded-residual window entirely.

## References
- `phoenix.rs:1528-1531` (slot cap `new_pending <= slot.withdrawn`)
- `phoenix.rs:1605-1607, 1620-1638` (EMBER withdraw request/CPI)
- `phoenix.rs:1641-1652` (fixed `amount` transfer to vault)
- `phoenix.rs:1654-1669` (`total_tvl += amount`, `pending_reissue.amount += amount`)
