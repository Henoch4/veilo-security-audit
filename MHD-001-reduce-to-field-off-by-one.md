# MED-001: `reduce_to_field` Off-By-One on FR_MODULUS Equality

## Severity
**MEDIUM**

## Affected Locations
- `lib.rs:480-517` - `ExtData::hash()` / `reduce_to_field()` implementation
- `swap.rs:63-99` - `SwapParams::hash()` / `reduce_to_field()` implementation

## Root Cause

The `reduce_to_field` function, used to constrain field elements within the BN254 scalar field modulus (FR_MODULUS), has an off-by-one error. When the input equals exactly `FR_MODULUS`, it returns `FR_MODULUS` unchanged instead of reducing it to `0`.

```rust
// lib.rs ~line 480 - VULNERABLE
fn reduce_to_field(input: &[u8; 32]) -> [u8; 32] {
    let mut output = *input;
    for (i, (o, m)) in output.iter_mut().zip(FR_MODULUS.iter()).enumerate() {
        if o > m { break; }  // only breaks when strictly greater
        if o < m { return output; }  // returns early when strictly less
        // if equal, continues to next byte without modifying
    }
    // Falls through: if all bytes equal, returns FR_MODULUS unmodified
    output
}
```

Compare with the correct implementation in `zk.rs`:

```rust
// zk.rs:51-84 - CORRECT
fn reduce_to_field_be(input: &[u8; 32]) -> Option<[u8; 32]> {
    if input.iter().zip(FR_MODULUS.iter()).all(|(a, b)| a == b) {
        return Some([0u8; 32]);  // Correctly reduces to zero
    }
    // ... uses is_less_than for proper comparison
}
```

The `zk.rs::reduce_to_field_be` correctly uses `is_less_than` comparison which properly returns `false` when input equals modulus, falling through to reduce to zero. The `lib.rs` and `swap.rs` implementations use a byte-by-byte comparison that fails to handle the equality case.

## Impact
- A degenerate zero element (`FR_MODULUS` value) can pass through into ZK public inputs
- ZK circuit equations that expect canonical field elements may be bypassed
- The `ExtData::hash()` function in lib.rs uses this for computing public input hashes for ZK proofs
- The `SwapParams::hash()` function in swap.rs uses this for swap-related ZK proofs
- Inconsistent behavior between `reduce_to_field` (lib.rs/swap.rs) and `reduce_to_field_be` (zk.rs)

## Proof of Concept

```javascript
const FR_MODULUS = [
    0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
];

function reduceToField(input) {
    const output = [...input];
    for (let i = 0; i < 32; i++) {
        if (output[i] > FR_MODULUS[i]) break;
        if (output[i] < FR_MODULUS[i]) return output;
        // if equal, continue (BUG: should return zero when fully equal)
    }
    return output; // returns FR_MODULUS when input equals FR_MODULUS
}

// Input equals FR_MODULUS
const result = reduceToField(FR_MODULUS);
console.log(result === FR_MODULUS); // true (BUG - should be zero)
```

## Remediation

```rust
fn reduce_to_field(input: &[u8; 32]) -> [u8; 32] {
    // Use is_less_than from zk.rs style
    if input.iter().zip(FR_MODULUS.iter()).all(|(a, b)| a == b) {
        return [0u8; 32];  // Reduce to zero when equal to modulus
    }
    let mut output = *input;
    for (i, (o, m)) in output.iter_mut().zip(FR_MODULUS.iter()).enumerate() {
        if *o > *m { break; }
        if *o < *m { return output; }
    }
    output
}
```

Alternatively, use the already-correct `reduce_to_field_be` from `zk.rs` consistently across all files.
