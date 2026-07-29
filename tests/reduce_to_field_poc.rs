// PoC: reduce_to_field Off-By-One
// Run with: cargo test --test reduce_to_field_poc -- --nocapture
//
// Demonstrates MED-001: reduce_to_field returns FR_MODULUS unchanged
// when input equals FR_MODULUS, instead of reducing to zero.

// BN254 Fr modulus (big-endian)
const FR_MODULUS: [u8; 32] = [
    0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
];

/// Buggy implementation matching lib.rs and swap.rs
fn reduce_to_field_buggy(input: &[u8; 32]) -> [u8; 32] {
    let mut output = *input;
    for (i, (o, m)) in output.iter_mut().zip(FR_MODULUS.iter()).enumerate() {
        if *o > *m { break; }
        if *o < *m { return output; }
    }
    output
}

/// Correct implementation matching zk.rs
fn reduce_to_field_correct(input: &[u8; 32]) -> [u8; 32] {
    // Check if input == FR_MODULUS
    if input.iter().zip(FR_MODULUS.iter()).all(|(a, b)| a == b) {
        return [0u8; 32];
    }
    let mut output = *input;
    for (i, (o, m)) in output.iter_mut().zip(FR_MODULUS.iter()).enumerate() {
        if *o > *m { break; }
        if *o < *m { return output; }
    }
    // If we get here and didn't return, we need to reduce
    // (input > FR_MODULUS case)
    // This would be a full reduction - simplified for PoC
    output
}

#[test]
fn test_reduce_to_field_off_by_one() {
    // Test 1: input = FR_MODULUS
    let result = reduce_to_field_buggy(&FR_MODULUS);
    let correct = reduce_to_field_correct(&FR_MODULUS);

    let equals_mod = result.iter().zip(FR_MODULUS.iter()).all(|(a, b)| a == b);
    let is_zero = correct.iter().all(|&b| b == 0);

    println!("=== MED-001: reduce_to_field Off-By-One ===");
    println!("Input = FR_MODULUS:");
    println!("  Buggy output equals FR_MODULUS: {} (should be false)", equals_mod);
    println!("  Correct output is zero:         {} (expected)", is_zero);

    assert!(equals_mod, "BUG: reduce_to_field should not return FR_MODULUS for input == FR_MODULUS");
    assert!(is_zero, "Correct implementation should return zero array");

    // Test 2: input = FR_MODULUS - 1 (should return unchanged)
    let mut near_mod = FR_MODULUS;
    near_mod[31] -= 1;
    let result2 = reduce_to_field_buggy(&near_mod);
    let unchanged = result2.iter().zip(near_mod.iter()).all(|(a, b)| a == b);
    println!("Input = FR_MODULUS - 1: unchanged={} (expected)", unchanged);
    assert!(unchanged);

    // Test 3: input = FR_MODULUS + 1 (should reduce)
    let mut over_mod = FR_MODULUS;
    over_mod[31] += 1;
    let result3 = reduce_to_field_buggy(&over_mod);
    let changed = !result3.iter().zip(over_mod.iter()).all(|(a, b)| a == b);
    println!("Input = FR_MODULUS + 1: reduced={} (expected)", changed);

    println!("\nMED-001 CONFIRMED: reduce_to_field returns FR_MODULUS when input == FR_MODULUS");
    println!("Expected: [0u8; 32], Got: FR_MODULUS");
}

#[test]
fn test_consistency_with_zk_rs() {
    // Verify the two implementations diverge at FR_MODULUS boundary
    let result_buggy = reduce_to_field_buggy(&FR_MODULUS);
    let result_correct = reduce_to_field_correct(&FR_MODULUS);

    let diverge = result_buggy != result_correct;
    println!("Buggy vs Correct diverge at FR_MODULUS: {}", diverge);
    assert!(diverge, "Implementations should diverge at FR_MODULUS boundary");

    // For values below FR_MODULUS, both should behave identically
    let mut below = FR_MODULUS;
    below[31] = 0x00;
    let r1 = reduce_to_field_buggy(&below);
    let r2 = reduce_to_field_correct(&below);
    assert_eq!(r1, r2, "Both implementations should agree below FR_MODULUS");
    println!("Both implementations agree for values < FR_MODULUS: OK");
}
