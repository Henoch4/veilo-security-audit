// Veilo Bug Bounty - Standalone PoC (corrected)
// No dependencies required - run with: node poc-standalone.js
//
// Demonstrates:
//   SWP-01: reduce_to_field off-by-one at exactly FR_MODULUS (measure-zero, no fund loss)

// ============================================================
// BN254 SCALAR FIELD (Fr) modulus — authoritative value (gnark-crypto / arkworks):
//   q[base16] = 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001
//   q[base10] = 21888242871839275222246405745257275088548364400416034343698204186575808495617
//
// NOTE: earlier PoCs in this repo used two WRONG constants:
//   - [0x01, 0x00, ...]         (not the BN254 Fr modulus at all)
//   - [0x30, 0x6E, 0x4D, 0xDA, ...]  (not the BN254 Fr modulus)
// Both were therefore testing a reduce() against a bogus modulus and prove nothing.
// The correct big-endian 32-byte encoding is below.
// ============================================================
const FR_MODULUS = [
  0x30, 0x64, 0x4E, 0x72, 0xE1, 0x31, 0xA0, 0x29,
  0xB8, 0x50, 0x45, 0xB6, 0x81, 0x81, 0x58, 0x5D,
  0x28, 0x33, 0xE8, 0x48, 0x79, 0xB9, 0x70, 0x91,
  0x43, 0xE1, 0xF5, 0x93, 0xF0, 0x00, 0x00, 0x01
];

// Buggy reduce_to_field (byte-by-byte compare, as in lib.rs / swap.rs).
// When input == FR_MODULUS exactly it returns FR_MODULUS (not 0).
function reduceToField(input) {
  let output = [...input];
  for (let i = 0; i < 32; i++) {
    if (output[i] > FR_MODULUS[i]) break;   // input > modulus -> stop (would reduce, not modeled here)
    if (output[i] < FR_MODULUS[i]) return output; // input < modulus -> canonical, unchanged
  }
  return output; // input == FR_MODULUS (or input whose prefix equals then exceeds) -> returns non-canonical
}

// Canonical semantics (what reduce_to_field_be in zk.rs does): input == modulus -> 0
function reduceToFieldCanonical(input) {
  let allEqual = true;
  for (let i = 0; i < 32; i++) { if (input[i] !== FR_MODULUS[i]) { allEqual = false; break; } }
  if (allEqual) return new Array(32).fill(0);
  return reduceToField(input);
}

console.log("=== SWP-01: reduce_to_field Off-by-One at exactly FR_MODULUS ===");

// Test: input = FR_MODULUS (canonical semantics should yield zero)
const buggy = reduceToField(FR_MODULUS);
const canonical = reduceToFieldCanonical(FR_MODULUS);
const returnsModulus = buggy.every((v, i) => v === FR_MODULUS[i]);
const returnsZero = canonical.every(v => v === 0);
console.log(`Input == FR_MODULUS`);
console.log(`  lib.rs/swap.rs reduce_to_field -> returns FR_MODULUS (non-canonical): ${returnsModulus}`);
console.log(`  zk.rs reduce_to_field_be        -> returns 0 (canonical):            ${returnsZero}`);
console.log(`  DIVERGENCE: ${returnsModulus && returnsZero ? "CONFIRMED" : "none"}`);

// Test: input = FR_MODULUS - 1 (both canonical, unchanged)
const nearMod = [...FR_MODULUS];
nearMod[31]--;
console.log(`\nInput == FR_MODULUS - 1 -> canonical, unchanged (both agree): ${reduceToField(nearMod).every((v, i) => v === nearMod[i])}`);

// Reachability analysis
console.log("\n=== REALITY CHECK ===");
console.log("1. Only pubkeys flow through reduce_to_field (inside ExtData::hash() / SwapParams::hash()).");
console.log("2. A random 32-byte value equals FR_MODULUS with probability ~2^-254 (measure-zero).");
console.log("3. Effect even if triggered: pubkey == modulus -> non-canonical in hash -> own-tx DoS only.");
console.log("4. NOT reachable via public_amount: it is bound with i64_to_field_be (zk.rs), always < FR_MODULUS.");
console.log("   The verifier ALSO hard-rejects >= FR_MODULUS via require_canonical (zk.rs:35-36).");
console.log("\nVERDICT: Real divergence, but measure-zero and no fund-loss impact. Not exploitable.");

// ============================================================
// RETRACTED FINDING — CRIT-003 (fabricated)
// The prior report claimed PhoenixEmberUnwrap had `claimant: UncheckedAccount`
// receiving USDC with no signer. That struct does NOT exist at the reviewed
// commit e1b3bd0. The real struct (lib.rs:2234) has:
//   executor  : PDA (seeds=["phoenix_executor", mint, claimant])  -> signs CPI
//   relayer   : Signer
//   vault_token_account : Vault's USDC ATA -> USDC is transferred INTO the vault
// USDC is never sent to a `claimant` personal account. PoC removed as it
// asserted a non-existent code path.
// ============================================================
console.log("\n(CRIT-003 from the prior submission is RETRACTED - it referenced a non-existent struct.)");
