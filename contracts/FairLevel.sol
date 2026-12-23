// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint32} from "@fhevm/solidity/lib/FHE.sol";

/// @title Fair level over encrypted maximums
/// @notice Finds the lowest level L at which sum(min(max_i, L)) reaches the target: those below L give
/// their maximum, the rest give L.
///
/// For amounts sorted ascending a_1..a_n and their prefix sums P_k, the level equals
///     L = max over k = 0..n-1 of ceil((target - P_k) / (n - k)).
/// Every operation runs for every participant whatever the values are, so neither the control flow nor
/// the cost says anything about who gave less.
///
/// Requires every amount <= target and n * target < 2^32.
library FairLevel {
    /// @return enough whether the amounts reach the target
    /// @return charges what each participant gives, in the order of `amounts`; all zero when not enough
    function split(
        euint32[] memory amounts,
        uint32 target
    ) internal returns (ebool enough, euint32[] memory charges) {
        uint256 n = amounts.length;
        enough = FHE.ge(FHE.sum(amounts), target);
        euint32 level = _level(_sorted(amounts), target);
        charges = new euint32[](n);
        for (uint256 i = 0; i < n; ++i) {
            charges[i] = FHE.select(enough, FHE.min(amounts[i], level), FHE.asEuint32(0));
        }
    }

    /// @dev Batcher's merge exchange: a fixed list of compare-and-swap steps that depends only on the
    /// group size, never on the amounts.
    function _sorted(euint32[] memory source) private returns (euint32[] memory a) {
        uint256 n = source.length;
        a = new euint32[](n);
        for (uint256 i = 0; i < n; ++i) a[i] = source[i];

        uint256 top = 1;
        while (top * 2 < n) top *= 2;
        for (uint256 p = top; p > 0; p /= 2) {
            uint256 q = top;
            uint256 r = 0;
            uint256 d = p;
            while (true) {
                for (uint256 i = 0; i + d < n; ++i) {
                    if (i & p == r) _swapIfGreater(a, i, i + d);
                }
                if (q == p) break;
                d = q - p;
                q /= 2;
                r = p;
            }
        }
    }

    /// @dev One comparison and two selects cost less than a separate min and max.
    function _swapIfGreater(euint32[] memory a, uint256 i, uint256 j) private {
        (euint32 x, euint32 y) = (a[i], a[j]);
        ebool ordered = FHE.lt(x, y);
        a[i] = FHE.select(ordered, x, y);
        a[j] = FHE.select(ordered, y, x);
    }

    function _level(euint32[] memory a, uint32 target) private returns (euint32 level) {
        uint256 n = a.length;
        // k = 0: nobody is short, everyone gives the equal share.
        level = FHE.asEuint32(uint32((uint256(target) + n - 1) / n));
        for (uint256 k = 1; k < n; ++k) {
            euint32[] memory prefix = new euint32[](k);
            for (uint256 i = 0; i < k; ++i) prefix[i] = a[i];
            euint32 paid = k == 1 ? prefix[0] : FHE.sum(prefix);
            uint32 rest = uint32(n - k);
            // ceil((target - paid) / rest), with target - paid floored at zero.
            uint32 rounded = target + rest - 1;
            euint32 candidate = FHE.sub(rounded, FHE.min(paid, target));
            if (rest > 1) candidate = FHE.div(candidate, rest);
            level = FHE.max(level, candidate);
        }
    }
}
