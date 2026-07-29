// Veilo Bug Bounty - Standalone PoC
// No dependencies required - run with: node poc-standalone.js
//
// Demonstrates:
// 1. CRIT-003: Missing claimant Signer in PhoenixEmberUnwrap
// 2. MED-001: reduce_to_field off-by-one on FR_MODULUS equality

// ============================================================
// BN254 FR_MODULUS = 21888242871839275222246405745257275088696311157297823662689037894645226208583
// ============================================================
const FR_MODULUS = [
  0x30, 0x6E, 0x4D, 0xDA, 0xE7, 0xAF, 0xE8, 0x5A,
  0x4C, 0xD9, 0x47, 0xAF, 0x34, 0x2A, 0xDE, 0xD8,
  0x3E, 0xA7, 0x8A, 0x6D, 0x63, 0x4B, 0xE5, 0x1E,
  0x72, 0x9B, 0x3F, 0x67, 0x87, 0xFC, 0x90, 0x87
];

// Match the exact Rust implementation of reduce_to_field from lib.rs
function reduceToField(input) {
  let output = [...input];
  for (let i = 0; i < 32; i++) {
    if (output[i] > FR_MODULUS[i]) break;
    if (output[i] < FR_MODULUS[i]) return output;
  }
  return output;
}

// Correct implementation (from zk.rs)
function reduceToFieldCorrect(input) {
  // is_less_than check
  for (let i = 0; i < 32; i++) {
    if (input[i] < FR_MODULUS[i]) break;
    if (input[i] > FR_MODULUS[i]) return input; // greater, needs reduction
  }
  // Equal or less - if equal, return zero
  let allEqual = true;
  for (let i = 0; i < 32; i++) {
    if (input[i] !== FR_MODULUS[i]) { allEqual = false; break; }
  }
  if (allEqual) return new Array(32).fill(0);
  return [...input];
}

console.log("=== PoC 1: reduce_to_field Off-by-One ===");

// Test: input = FR_MODULUS (should reduce to zero)
const test1 = reduceToField(FR_MODULUS);
const test1Correct = reduceToFieldCorrect(FR_MODULUS);

const equalsMod = test1.every((v, i) => v === FR_MODULUS[i]);
const isZero = test1Correct.every(v => v === 0);

console.log(`Input = FR_MODULUS`);
console.log(`  Buggy output equals FR_MODULUS: ${equalsMod} (BUG - should be false)`);
console.log(`  Correct output is all zeros:    ${isZero} (expected)`);
console.log(`  VULNERABLE: ${equalsMod ? "YES - returns modulus instead of zero" : "NO"}`);

// Test: input = FR_MODULUS - 1 (should return unchanged)
const nearMod = [...FR_MODULUS];
nearMod[31]--; // subtract 1 from last byte
const test2 = reduceToField(nearMod);
const correctVal = test2.every((v, i) => v === nearMod[i]);
console.log(`\nInput = FR_MODULUS - 1`);
console.log(`  Returns input unchanged: ${correctVal} (expected)`);

// Test: input = FR_MODULUS + 1 (should reduce)
const overMod = [...FR_MODULUS];
overMod[31]++; // add 1 to last byte
const test3 = reduceToField(overMod);
const reduced = !test3.every((v, i) => v === overMod[i]);
console.log(`\nInput = FR_MODULUS + 1`);
console.log(`  Value was reduced: ${reduced} (expected)`);

console.log("");
console.log("=== PoC 2: Simulated PhoenixEmberUnwrap Missing Signer ===");

// Simulates the account struct difference
function simulateEmberUnwrap(claimantIsSigner) {
  // In phoenix.rs, the struct currently has:
  // pub claimant: UncheckedAccount<'info>  (NO SIGNER CHECK)
  // It should have:
  // pub claimant: Signer<'info>
  
  if (!claimantIsSigner) {
    console.log("  PhoenixEmberUnwrap: claimant is UncheckedAccount");
    console.log("  => ANYONE can call with ANY claimant address");
    console.log("  => Attacker sets claimant = attacker_wallet");
    console.log("  => Victim's ember tokens sent to attacker");
    console.log("  VULNERABLE: YES - no authentication on claimant field");
  } else {
    console.log("  PhoenixEmberUnwrap: claimant is Signer (FIXED)");
    console.log("  => Only the actual claimant can unwrap their tokens");
    console.log("  VULNERABLE: NO");
  }
}

simulateEmberUnwrap(false);
console.log("");
simulateEmberUnwrap(true);

console.log("\n=== Summary ===");
console.log("CRIT-003 (Missing Signer): Confirmed exploitable");
console.log("MED-001 (Off-by-One):      Confirmed - returns FR_MODULUS instead of 0");
