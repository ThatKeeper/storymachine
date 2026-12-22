---
tipo: regla
tags: arkenadia
---
in order to keep things fast and avoid spamming the chat, there are some limits on what Rollem will do.

- Rollem will not roll more than 100 dice.
- Rollem will not roll "one-sided" dice.
- Rollem will not roll single numbers.
- Pure math must be prefixed with `&` or `r`.
- Rolls prefixed with `N#` will be rolled `N` times. N > 100 will be ignored.
- Exploding Dice ranges that are too large will be ignored. (99.99% chance of exploding)
# Standard Dice

|Syntax||
|---|---|
|`XdY`|Rolls X dice of Y size. `4d6` rolls 4 six-sided dice.|
|`dY`|Rolls a single die of Y size.|
|`XdYns`|Disable dice sorting.|
# Exploding Dice Notation

Also called "Aces" or "Acing" in some systems.

When the highest value on the die is rolled, the die is rolled again. In some systems, the result is treated as a single die.

|Syntax||
|---|---|
|`dY!` `XdY!`|Rolling Y on a Y-sided die grants an additional die roll.|
|`XdY!ns`|Disable dice sorting.|
|`dY!Z` `XdY!Z`|Exploding dice. Rolling Z or above on a Y-sided die grants an additional die roll.|
|Syntax||
|---|---|
|`X#A`|Evaluates the expression A X times. Use for stat generation: `6#4d6d1`|
|`s#A`|Evaluates the expression A, placing the results in a Discord Spoiler Block.|
|`ore#A`|Groups results of the expression A as by [the One-Roll Engine (ORE)](https://en.wikipedia.org/wiki/One-Roll_Engine), indicating success level `ore#10d10`|
|`fortune#A`|Groups results of the expression A as by the Fortune system, indicating success level `fortune#10d10`|
|`group#A` `groupValue#A` `groupHeight#A`|Groups results of the expression A, ordering the groups by die value `group#10d10`|
|`groupCount#A` `groupSize#A` `groupWidth#A`|Groups results of the expression A, ordering the groups by group size `groupCount#10d10`|
# Dice Math

|Syntax||
|---|---|
|`A+B` `A-B`|Arbitrary chains of addition and subtraction.|
|`A*B` `A/B`|Arbitrary chains of multiplication and division.|
|`A++B` `A--B`|Arbitrary chains of per-die addition and subtraction. Each value modifies each individual die roll. `4d6--2` rolls 4d6 with 2 subtracted from each.|
|`(E)`|Parenthetic expressions|
|`A<<B`|Counts the quantity of values in A that are lower than or equal to the value B. `10d6 << 3` counts the number of dice at 3 or below.|
|`A>>B`|Counts the quantity of values in A that are greater than or equal to the value B. `10d6 >>4` counts the number of dice at 4 or above.|
|`A<B` `A>=B`|Equality comparison on A and B. Must be the last operator (`(1 < 2) * 5` is invalid, `1 < (2 * 5)` is valid). Supported operators: `<` `<=` `>` `>=` `=`|
|`X#A`|Evaluates the expression A X times. Use for stat generation: `6#4d6d1`|

# Keep/Drop dice

Drops the specified number of lowest/highest dice.

|Syntax||
|---|---|
|`dYdZ` `XdYdZ`|Drops the _lowest_ Z dice from the result of `XdY`. Alias for `XdYdlZ`. May be used with `ns` and `!`.|
|`dYdlZ` `XdYdlZ`|Drops the _lowest_ Z dice from the result of `XdY`. May be used with `ns` and `!`.|
|`dYdhZ` `XdYdhZ`|Drops the _highest_ Z dice from the result of `XdY`. May be used with `ns` and `!`.|
|`dYkZ` `XdYkZ`|Keeps the _highest_ Z dice from the result of `XdY`. Alias for `XdYkhZ`. May be used with `ns` and `!`.|
|`dYkZ` `XdYkZ`|Keeps the _highest_ Z dice from the result of `XdY`. May be used with `ns` and `!`.|
|`dYklZ` `XdYklZ`|Keeps the _lowest_ Z dice from the result of `XdY`. May be used with `ns` and `!`.|
||None of these can be used with Critrange notation.|

# Crit-range

|Syntax||
|---|---|
|`dYcZ` `XdYcZ`|Bolds all rolls greater than or equal to Z. Cannot be used with keep or drop notations.|

# Burning Wheel Notation

Notation added to ease rolling for Burning Wheel Campaigns.

Counts the number of dice in a dice pool that are over a certain value.

|Syntax||
|---|---|
|`BX` `GX` `WX`|Standard notation. Aliased to `Xd6 >> Y`|
|`BX!` `GX!` `WX!`|Open roll notation. Explodes. Aliased to `Xd6! >> Y`|

| Letter | Minimum Die Value (inclusive) | | B | 4 | | G | 3 | | W | 2 |

# Fate Dice

Also called Fudge Dice, they have an equal number of pluses, blanks, and minuses.

This syntax can be used with all other syntaxes, where the values are replaced with 1, 0, and -1.

Equivalent to rolling `d3-2`.

|Syntax||
|---|---|
|`dF` `XdF`|Rolls dice with values of -1, 0, 1. Represented by `-`, `0`, and `+`.|

