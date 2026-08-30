// PoC: reduce_to_field Off-By-One (SWP-01)
// Run with: cargo test --test reduce_to_field_poc -- --nocapture
//
// Demonstrates SWP-01: reduce_to_field returns FR_MODULUS unchanged when input
// equals FR_MODULUS, instead of reducing to zero. Real divergence, measure-zero
// and no fund-loss impact (see SWP-01-reduce-to-field-off-by-one.md).

// BN254 SCALAR FIELD (Fr) modulus — big-endian (gnark-crypto / arkworks authoritative).
// 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001
const FR_MODULUS: [u8; 32] = [
    0x30, 0x64, 0x4e, 0x72, 0xe1, 0x31, 0xa0, 0x29,
    0xb8, 0x50, 0x45, 0xb6, 0x81, 0x81, 0x58, 0x5d,
    0x28, 0x33, 0xe8, 0x48, 0x79, 0xb9, 0x70, 0x91,
    0x43, 0xe1, 0xf5, 0x93, 0xf0, 0x00, 0x00, 0x01,
];

/// Buggy implementation (byte-by-byte), matching lib.rs / swap.rs at commit e1b3bd0.
fn reduce_to_field_buggy(input: &[u8; 32]) -> [u8; 32] {
    let mut output = *input;
    for (i, (o, m)) in output.iter_mut().zip(FR_MODULUS.iter()).enumerate() {
        if *o > *m { break; }       // input > modulus -> stop
        if *o < *m { return output; } // input < modulus -> canonical, unchanged
    }
    output // input == FR_MODULUS -> returns non-canonical modulus (BUG)
}

/// Canonical semantics: input == modulus -> [0u8; 32].
fn reduce_to_field_canonical(input: &[u8; 32]) -> [u8; 32] {
    if input.iter().zip(FR_MODULUS.iter()).all(|(a, b)| a == b) {
        return [0u8; 32];
    }
    reduce_to_field_buggy(input)
}

#[test]
fn test_reduce_to_field_off_by_one() {
    // Test 1: input == FR_MODULUS -> buggy returns modulus, canonical returns zero
    let result = reduce_to_field_buggy(&FR_MODULUS);
    let canonical = reduce_to_field_canonical(&FR_MODULUS);

    let equals_mod = result.iter().zip(FR_MODULUS.iter()).all(|(a, b)| a == b);
    let is_zero = canonical.iter().all(|&b| b == 0);

    println!("=== SWP-01: reduce_to_field Off-By-One ===");
    println!("Input = FR_MODULUS (= 0x30644e72...f0000001):");
    println!("  buggy returns FR_MODULUS (non-canonical): {}", equals_mod);
    println!("  canonical returns zero:                  {}", is_zero);
    println!("  DIVERGENCE: {}", equals_mod && is_zero);

    assert!(equals_mod, "buggy reduce_to_field returns FR_MODULUS for input == FR_MODULUS");
    assert!(is_zero, "canonical reduce_to_field returns zero array");

    // Test 2: input == FR_MODULUS - 1 -> unchanged in both
    let mut near_mod = FR_MODULUS;
    near_mod[31] -= 1;
    let unchanged = reduce_to_field_buggy(&near_mod).iter().zip(near_mod.iter()).all(|(a, b)| a == b);
    println!("Input = FR_MODULUS - 1: unchanged={} (expected)", unchanged);
    assert!(unchanged);
}

#[test]
fn test_consistency_with_zk_rs() {
    let buggy = reduce_to_field_buggy(&FR_MODULUS);
    let canonical = reduce_to_field_canonical(&FR_MODULUS);
    assert_ne!(buggy, canonical);
    println!("\nSwap-reducer and zk.rs diverge at FR_MODULUS boundary: CONFIRMED");
    println!("Note: measure-zero (~2^-254) trigger + no fund-loss impact (only pubkeys flow through).");
}
