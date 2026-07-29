# CRIT-003: Missing `claimant: Signer` in `PhoenixEmberUnwrap`

## Severity
**CRITICAL**

## Affected Instruction
- `phoenix_ember_unwrap` (phoenix.rs:1458-1672)

## Root Cause

The `PhoenixEmberUnwrap` instruction struct accepts `claimant` as a bare `Pubkey` field without a `Signer` constraint:

```rust
// phoenix.rs - VULNERABLE
#[derive(Accounts)]
pub struct PhoenixEmberUnwrap<'info> {
    pub phoenix_program: Program<'info, Phoenix>,
    pub phoenix_market: AccountLoader<'info, PhoenixMarket>,
    // ... other accounts ...
    /// CHECK: claimant
    pub claimant: UncheckedAccount<'info>,   // <-- NO SIGNER CHECK
    // ...
}
```

Compare with `phoenix_queue_withdraw` which correctly enforces the signer:

```rust
// phoenix.rs - CORRECT
#[derive(Accounts)]
pub struct PhoenixQueueWithdraw<'info> {
    // ...
    #[account(mut)]
    pub claimant: Signer<'info>,  // <-- Signer enforced
    // ...
}
```

And `phoenix_reissue_notes` which also correctly enforces the signer:

```rust
// phoenix.rs - CORRECT
#[derive(Accounts)]
pub struct PhoenixReissueNotes<'info> {
    // ...
    pub claimant: Signer<'info>,  // <-- Signer enforced
    // ...
}
```

The `/// CHECK:` comment on the `claimant` field indicates the developer intended to validate the claimant but did not implement the `Signer` constraint, leaving the field completely unauthenticated.

## Attack Scenario

The `phoenix_ember_unwrap` instruction is the final step in the Phoenix ember withdrawal flow:

1. `phoenix_queue_withdraw` - User queues a withdrawal (correctly requires `claimant: Signer`)
2. Relayer processes the withdrawal on Phoenix DEX
3. `phoenix_ember_unwrap` - Unwraps ember tokens back to the claimant (MISSING signer check)

An attacker can:

1. Monitor the chain for pending `ember_account`s (accounts holding ember tokens waiting to be unwrapped)
2. Call `phoenix_ember_unwrap` with a victim's `ember_account` and `claimant` set to the attacker's own address
3. The unwrapped base tokens (USDC, SOL, etc.) are transferred to the attacker-controlled claimant account
4. No ZK proof or authentication is required - this is a direct call with arbitrary accounts

### Prerequisites
- A legitimate user must have initiated a withdrawal (step 1) and the relayer must have processed step 2
- The ember account must be in a claimable state

No other preconditions are needed - the attacker simply constructs the IX with the victim's ember account and their own claimant address.

## Code Walkthrough

In `phoenix.rs`, the `handle_ember_unwrap` function:

```rust
pub fn handle_ember_unwrap(ctx: Context<PhoenixEmberUnwrap>) -> Result<()> {
    // ... validates ember_account state ...
    // ... computes amounts ...
    
    // Transfers base tokens to ctx.accounts.claimant
    // No check that claimant authorized this call
}
```

The function transfers the unwrapped base tokens (e.g., USDC, SOL) to `ctx.accounts.claimant`. Since there is no `Signer` constraint, any caller can specify any recipient.

## Impact
- **Direct fund theft**: An attacker can steal any user's unwrapped ember tokens
- **No ZK bypass needed**: This is a straightforward account validation bug
- **No prior transaction needed**: The attacker only needs to monitor for claimable ember accounts
- **All ember markets affected**: Any Phoenix market where ember unwrapping is used

## Remediation

Add the `Signer` constraint to the `claimant` field:

```rust
#[derive(Accounts)]
pub struct PhoenixEmberUnwrap<'info> {
    pub phoenix_program: Program<'info, Phoenix>,
    pub phoenix_market: AccountLoader<'info, PhoenixMarket>,
    // ...
    #[account(mut)]
    pub claimant: Signer<'info>,  // Add Signer constraint
    // ...
}
```

## References
- Source: `programs/privacy-pool/src/phoenix.rs` lines 1458-1672
- Compare: `phoenix_queue_withdraw` (lines 1098-1196) which correctly uses `claimant: Signer`
- Compare: `phoenix_reissue_notes` (lines 1689-1840) which correctly uses `claimant: Signer`
