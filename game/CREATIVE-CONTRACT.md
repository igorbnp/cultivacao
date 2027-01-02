# Compositional workshop project (experimental ruleset creative)

**Purpose:** player-authored invention with physical consequences. A name and a goal describe the project; they are not instructions to edit world state. This is one bounded application of free-form tabletop creativity, not a general-purpose magic interpreter.

## Research and original design

- [Blades in the Dark: Crafting](https://bladesinthedark.com/crafting) treats invention, construction and quality as related but distinct problems. Here the component contract is typed, the design is evaluated from real skill and material custody, and execution takes actual days rather than a narration.
- [Blades in the Dark: Progress Clocks](https://bladesinthedark.com/progress-clocks) illustrates progress and approaching complications rather than declaring success from intention. Our clock is the existing simulation's scheduler; it can stop on energy, lease, locality or other obligations.
- [Fate Core: Extras](https://fate-srd.com/fate-core/extras) and [Creating an Extra](https://fate-srd.com/fate-core/creating-extra) distinguish an imagined object from mechanically meaningful permissions and costs. In this implementation the installed tool is an authoritative bounded change to an existing production recipe, not an arbitrary bonus.

The formulae, components, source code, and fiction here are original. These references motivate the separation of narrative intent, design constraints, labor, and mechanical effect.

## Contract

Select `--creative` explicitly at new campaign creation, or in a quiescent save. The underlying integrated engine remains in control. An optional local model may interpret a proposal, but only the typed action + player's confirmation + accepted engine transition can change the world.

    projetar "Compasso das Brumas" na oficina-1 para calibrar cerâmica, com estrutura 2 e guia 1, por 10 dias

Canonical action:

    {"kind":"compose-project","workshop":"workshop-1","name":"Compasso das Brumas","goal":"calibrar cerâmica","components":[{"role":"frame","amount":2},{"role":"guide","amount":1}],"days":10}

- frame 2–12 materials mandatory; guide and balance 1–6 materials each; seal and inscription 1–4 essence each. Distinct roles; at least guide, balance or seal+inscription. More components increase minimum work and difficulty; arbitrary name/goal cannot raise chance or grant a different effect.
- 2–30 scheduled days. Actual own local workshop, age, craft skill, energy, condition, active lease, custody and unoccupied production capacity required. Existing independently scheduled workers cannot be displaced. Optional method must be own craft knowledge with at least 30 practiced days; unknown or foreign methods do not confer skill.
- Preview costs, minimum time, difficulty, skill score, chance and effects; no future roll. Material/essence consumed on first actual workday; every day incurs 2 energy + 1 condition. Failure/interruption records costs and exact elapsed work; no phantom installation or refund. Deterministic outcome excludes descriptive label, goal, component order and request ID from entropy. Success probability bounded 8–92%; this is game design, not real-world engineering.
- Success produces a finite-use named installed tool (1–48 uses), not a new inventory resource or a permanently free bonus. A guide improves pottery output +1 OR reduces tool-workshop raw input by 1 (minimum 1); balance reduces daily wear (minimum 1); seal+inscription reduces energy by 1 (minimum 1). Same workshop stock, output capacity, finite demand, costs and market rules remain. Each actual owner/worker production day consumes one use and records source and recipe; depletion removes installation.
- One active tool. A new design needs explicit `"replace":true` if previous tool still working. Failed replacement does not remove it. No automatic trading, estate transfer, military or cultivation effects. Only the owner sees their own project ledger; remote owner does not receive fresh condition/use information.
- Preview is read-only; repeated request IDs replay original receipt, not extra time or goods. Save validates typed proposal/derived effect, cost, roll, receipt, production use, installation and schema boundary; checks are integrity/consistency, not cryptographic defense against a player rewriting the whole save.

## Versioning and integration

Standalone experiment used exclusive actionSchema **12**; composed implementation reads it unchanged and emits canonical feature envelope **13** with creative:1. Explicit `enterprise.creative.version=1` with adoption day + revision. Legacy save byte/state/journal identity remains until first accepted action; old pending actions must clear before adoption. All actions after adoption preserve the active feature set in canonical map order. Reload auto-detects persisted feature, cannot downgrade it. No earlier action schemas are reinterpreted.

This is an isolated feature candidate based on c73e2df; combined registry must map feature combinations and validate actual immutable actor identities after dynasty succession. In particular, validateCreativeJournal currently uses p/q directly as historic outcome keys; combined implementation must use slot-aware history and preserve predecessor workshop/knowledge ownership. Creative source changes to older UI/store are **adapter examples**, not a recommendation to replace newer master/rival/storage code or undo explicit resume-mode confirmation.

## Scope and evidence

Actual scheduler regression: 8 worlds, 64 polities, 1024 regions, 130 sites, population ~8.496 billion. Explicit synthetic qualified adult fixture funded by transfer from actual local resources, not minted. Fixed seed: frame2+guide1, ten days, materials3 paid, roll69/chance92, 9-use device. Ten later production days output 29 pottery (9 enhanced + 1 ordinary), 10 inputs, depletion observed, resource flow and save identity checked. Renaming/reordering/request IDs preserve roll. Foreign preview and forged arbitrary effect rejected.

Separate historical recovered synthetic campaign revision242/day6903: actual prior player trajectory, then basket, funding rent, renewal, funding materials. Candidate frame3+guide2, eight actual days, paid5 materials, roll91/chance68: failed. No artifact granted; subsequent normal one-day production output2 pottery from input1. This historical branch is evidence of real failure, not a successful invention or a claim of player-approved final product. Raw historic save is not included in the new source patch.

Not measured: actual model understanding, arbitrary free-form effects, all fantasy/metaphysical inventions, long-epoch scaling of creative records, public platform compatibility, full long-run rival/strategic planner interaction. Creatable objects currently restricted to workshop production aids.

## Product composition
Creative is independently opt-in alongside dynasty/livelihood/civic/wide/culture.
Physical consumption uses the same wide ledger helpers. Immutable actor and slot-aware
request, receipt, outcome and project checks supplement shared provenance. Actual
old schema12 prefix/reload and full five/six-feature successful project were tested.
