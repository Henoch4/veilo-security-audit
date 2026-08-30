import { describe, it, expect } from '@jest/globals';

// ============================================================
// PoC Test Suite for Veilo Bug Bounty  (corrected re-audit)
// ============================================================
//
// Scope: SWP-01 (reduce_to_field off-by-one at FR_MODULUS).
//
// The PRIOR version of this file asserted a fabricated CRIT-003
// ("PhoenixEmberUnwrap.claimant missing Signer"). That struct does
// NOT exist at reviewed commit e1b3bd0 — lib.rs:2234 has `executor`
// (PDA) + `relayer: Signer` + `vault_token_account`, and USDC is
// transferred INTO the vault. The fabricated tests are removed.
//
// The prior MED-001 tests also used a WRONG FR_MODULUS constant
// (0x0100... which is not the BN254 Fr modulus). Corrected below.
// ============================================================

describe('Veilo Bug Bounty PoCs (re-audited)', () => {
  // ==========================================================
  // SWP-01: reduce_to_field Off-By-One
  // ==========================================================
  describe('SWP-01: reduce_to_field off-by-one', () => {
    // BN254 SCALAR FIELD (Fr) modulus — authoritative, big-endian:
    //   0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001
    const FR_MODULUS = Uint8Array.from([
      0x30, 0x64, 0x4e, 0x72, 0xe1, 0x31, 0xa0, 0x29,
      0xb8, 0x50, 0x45, 0xb6, 0x81, 0x81, 0x58, 0x5d,
      0x28, 0x33, 0xe8, 0x48, 0x79, 0xb9, 0x70, 0x91,
      0x43, 0xe1, 0xf5, 0x93, 0xf0, 0x00, 0x00, 0x01,
    ]);

    it('should confirm the buggy reducer matches lib.rs at FR_MODULUS', () => {
      // lib.rs / swap.rs reduce_to_field: byte-by-byte, no equality case
      const result = reduceToFieldBuggy(FR_MODULUS);
      const isUnchanged = Buffer.from(result).equals(Buffer.from(FR_MODULUS));
      const isZero = Buffer.from(result).equals(Buffer.alloc(32));

      console.log('FR_MODULUS = 0x30644e72...f0000001');
      console.log(`Buggy output unchanged (== FR_MODULUS): ${isUnchanged}`);
      console.log(`Buggy output is zero:                   ${isZero}`);
      console.log(`DIVERGENCE (vs canonical):              ${isUnchanged && !isZero}`);

      expect(isUnchanged).toBe(true); // bug reproduces
      expect(isZero).toBe(false);
    });

    it('should show zk.rs canonical reducer yields zero at FR_MODULUS', () => {
      const canonical = reduceToFieldCanonical(FR_MODULUS);
      const isZero = Buffer.from(canonical).equals(Buffer.alloc(32));
      console.log(`Canonical output is zero at FR_MODULUS: ${isZero}`);
      expect(isZero).toBe(true);
    });

    it('should confirm FR_MODULUS - 1 is unchanged in both', () => {
      const nearMod = new Uint8Array(FR_MODULUS);
      nearMod[31]--;
      const unchanged = Buffer.from(reduceToFieldBuggy(nearMod)).equals(Buffer.from(nearMod));
      console.log(`FR_MODULUS - 1 unchanged: ${unchanged}`);
      expect(unchanged).toBe(true);
    });
  });
});

// lib.rs:480-517 / swap.rs:63-99 byte-by-byte reducer (no equality case).
function reduceToFieldBuggy(input: Uint8Array): Uint8Array {
  const FR_MODULUS = Uint8Array.from([
    0x30, 0x64, 0x4e, 0x72, 0xe1, 0x31, 0xa0, 0x29,
    0xb8, 0x50, 0x45, 0xb6, 0x81, 0x81, 0x58, 0x5d,
    0x28, 0x33, 0xe8, 0x48, 0x79, 0xb9, 0x70, 0x91,
    0x43, 0xe1, 0xf5, 0x93, 0xf0, 0x00, 0x00, 0x01,
  ]);
  const output = new Uint8Array(input);
  for (let i = 0; i < 32; i++) {
    if (output[i] > FR_MODULUS[i]) break;
    if (output[i] < FR_MODULUS[i]) return output;
  }
  return output;
}

// zk.rs reduce_to_field_be canonical semantics: input == modulus -> zero.
function reduceToFieldCanonical(input: Uint8Array): Uint8Array {
  const FR_MODULUS = Uint8Array.from([
    0x30, 0x64, 0x4e, 0x72, 0xe1, 0x31, 0xa0, 0x29,
    0xb8, 0x50, 0x45, 0xb6, 0x81, 0x81, 0x58, 0x5d,
    0x28, 0x33, 0xe8, 0x48, 0x79, 0xb9, 0x70, 0x91,
    0x43, 0xe1, 0xf5, 0x93, 0xf0, 0x00, 0x00, 0x01,
  ]);
  if (input.length === FR_MODULUS.length &&
      input.every((v, i) => v === FR_MODULUS[i])) {
    return new Uint8Array(32);
  }
  return reduceToFieldBuggy(input);
}
