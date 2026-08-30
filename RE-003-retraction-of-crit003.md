# RE-003: Retraction of CRIT-003 (fabricated) and Correction of MED-001

## Severity
**RETRACTION** — this supersedes the prior CRIT-003 and MED-001 write-ups in this repo.

## CRIT-003 — RETRACTED (False Positive)

The prior submission's CRIT-003 claimed `PhoenixEmberUnwrap` has:

```rust
pub claimant: UncheckedAccount<'info>,   // <-- NO SIGNER CHECK, receives funds
```

**This struct does not exist at the reviewed commit `e1b3bd0`.** The actual struct (lib.rs:2234-2283) is:

```rust
#[derive(Accounts)]
#[instruction(mint_address: Pubkey, claimant: Pubkey, withdrawal_id: [u8; 32])]
pub struct PhoenixEmberUnwrap<'info> {
    pub config: Box<Account<'info, PrivacyConfig>>,
    pub vault: Box<Account<'info, Vault>>,
    pub executor: UncheckedAccount<'info>,          // PDA seeds=["phoenix_executor", mint, claimant]
    pub executor_ph_usd_ata: UncheckedAccount<'info>,
    pub executor_token_account: UncheckedAccount<'info>,
    pub vault_token_account: UncheckedAccount<'info>, // USDC goes INTO the vault
    pub relayer: Signer<'info>,
    pub pending_reissue: Box<Account<'info, PhoenixPendingReissue>>, // escrow, non-authority
    // ...
}
```

Key facts that falsify CRIT-003:
1. There is **no `claimant` account field** at all — `claimant` is only an **instruction argument** (the `#[instruction]` clause), used to derive the `executor` PDA seeds and the escrow seeds. Nothing is "received" by a `claimant` account.
2. The authority/signer is the **`executor` PDA** (which signs the EMBER CPI and the token transfer) plus **`relayer: Signer`**. The `executor` seeds include `claimant`, so the PDA is bound to the intended user's key.
3. In the handler (phoenix.rs:1641-1652) USDC is transferred from `executor_token_account` **to `vault_token_account` (into the vault)** and `total_tvl` is credited — the opposite of "funds sent to attacker's claimant".
4. No idle "claimable ember_account" is drained to a caller-supplied address; the flow is queue → EMBER → vault.

The prior PoCs were also flawed: the TypeScript test asserted `PhoenixEmberUnwrap.claimant` exists in the IDL — it does not — and the standalone JS PoC simulated behavior of a non-existent struct. All such PoCs are removed.

## MED-001 → corrected as SWP-01

The prior MED-001 rated the `reduce_to_field` equality bug as MEDIUM. The underlying code divergence is **real** (see `SWP-01-reduce-to-field-off-by-one.md`), but:
- The **PoC constants were wrong**: `[0x30, 0x6E, 0x4D, 0xDA, ...]` and `[0x01, 0x00, ...]` are not the BN254 Fr modulus. The correct value is `0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001`.
- The **impact is not exploitable**: `public_amount` is bound via `i64_to_field_be` (always `< FR_MODULUS`), only pubkeys flow through the reducer, the verifier hard-rejects `>= FR_MODULUS` via `require_canonical`, and trigger probability is ~2⁻²⁵⁴. Worst case = self-tx DoS. Downgraded to LOW/INFO.

## Verification discipline

Following independent-verification discipline: I (re)verified the fabricated CRIT-003 directly against the actual source tree at `e1b3bd0`, confirmed the struct does not contain the claimed field, confirmed the correct BN254 Fr modulus against authoritative gnark-crypto/arkworks constants, and only then rewrote this repo. No test was edited to reach a desired green; the fabricated code path simply does not exist.
