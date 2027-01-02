# Causal audit — portable experiment, not Cultivação product certification

**Scope:** fictitious two-location NPC subsistence benchmark, discrete days, no outside systems and no dependency except Node stdlib. The fixture is deliberately small so the oracle can enumerate the causal contract. It does not model an entire society or demonstrate that a human-like RPG master exists. Run:

```sh
node --test audit.test.mjs
node matrix.mjs
```

Node tested: v24.24.0. A test's pass means its invariant held in this fixture. A negative-control pass means at least one invariant rejected the faulty variant, not that the faulty variant behaves correctly.

## ODD+D: model and decision assumptions

- **Overview:** agent n1, sites A/B, food/coin inventories, health, local quoted price and pending movement; calendar is integer days; initial food 2 in A and 200 in B, 4 coins held by agent and 30 by sites. No production/death/price dynamics; consumption is the only food sink. Goal: feed and reach places when food acquisition is unavailable.
- **Process and scheduling:** pre-action observation -> candidate eligibility -> scores and deterministic tie breaking -> physically bounded effect -> health and clock -> receipt. Movement takes three calendar days and cannot complete on closed route. Knowledge of a local price is acquired by inquiry; remote food is not projected. Buying with knowledge but depleted stock fails honestly, without transfer. Stable random channel is recorded as a sample only; it does not actually influence this model's policy.
- **Design concepts:** decisions depend upon subjective known facts, not omniscient state; uncertainty about stale stock is handled by refused transaction. No emergent higher social structures, no extrapolation to historical behaviour.
- **Decision detail:** policy version, projected observation, candidate ID/eligibility/reason/score, chosen ID, keyed deterministic draw, and resulting physical operation. Receipt evaluated against independently expected stock/time/knowledge change. This deliberately exposes alternatives, not merely post-hoc explanation.
- **Initialization/input/submodels:** see genesis/observe/choose/step in fixture.mjs. All input values synthetic; no external dataset. Assumptions are explicit and testable, not empirical estimates.

## TRACE-style evidence register

| Gate | Probe | Rejection criterion |
|---|---|---|
| Traceable policy | Hungry vs fed, otherwise same state | Choice does not change as specified |
| Epistemic isolation | Unseen B food 200→0, same seed, time and known facts | View or decision changes |
| Irrelevant field | Rename NPC without changing identity/known facts | Decision changes |
| Provenance | Unquoted price→ask + resulting knowledge | Knowledge appears without inquiry or not learned on inquiry |
| Conservation | 12 real days, both locations + individual + consumption | Non-integer/negative stock, creation/loss of food/coins |
| Physical causation | Three-day travel, closure across arrival, reopen | Arrival before deadline or through closed route |
| Semantic fidelity | Buy receipt against before/after, known-price failure | Narrative conflicts with physical change |
| Replay/clock | Continuous vs 5-day save JSON roundtrip then 7 more | Any state/history mismatch |
| Policy receipt | Each pre-state projected, score winner and keyed draw checked | Retconned chosen action, wrong view or draw |
| Pure forecast | Preview of choice | State mutates |

**Independent negative controls:** deterministic script ignores candidates; decision based on remote secret; instant travel; phantom stock duplication; receipt lies that purchase was consumption; post-hoc altered chosen action; mutable preview alias sharing the pending journey object. All seven deliberately introduced errors are rejected. Determinism and save/reload alone reject none of these seven, illustrating why green replay tests do not demonstrate meaningful NPC decisions.

## Adopting in actual Cultivação

1. Freeze commit/hash, scenario seeds, ontology version, exact time scheduler and engine versions. Use read-only copy of real save; never reuse live campaign. Export state, actor-local observation and authenticated receipt (not only prose). Keep audit access to privileged state distinct from player view.
2. Implement adapter per **domain-specific scenario**; replace fixture constructors with legal real game actions or explicitly marked isolated fixtures. Do not weaken expected outcome to fit the implementation. A legal trajectory and a synthetic fault injection are distinct evidence classes.
3. Test pairs with identical actor-local knowledge/opportunities and common exogenous random streams. Use one cause variation at a time. Do not wrongly require identical outcomes when changing a physically relevant unknown: hidden stock must not change earlier *choice* while later transaction rejection can legitimately differ.
4. Extend to every actual domain: individual/local site/regional balance incl. in-transit custody; interruptible schedules; school admission legitimacy and absence of blanket cadence; appointment slots and teacher autonomy; paid work and actual output; population birth/death/entry/exit; private fact provenance and delayed transmission; rank advancement prerequisites and alternative lawful routes; death/absent founder and persistent institution. Record policy version and observed constraints on each decision. Sample multiple paths, seeds, horizons, actor types and intervention pairs.
5. Preregister at least 1 positive and 1 fault injection per invariant, plus blind actions. Report PASS/FAIL/NOT MEASURED, exact hash, raw reproducible outputs, thresholds and unexpected outcomes. A candidate passing these tests here is not validated against broader gameplay. Independent review should supply its own tests and compare the actual receipt against both canonical state and expected semantics.
6. For stochastic systems, use independent streams keyed by world/actor/event/time and report sensitivity over a preregistered seed set. Choose thresholds for distributions only after domain justification; this fixture's deterministic replay and causal counterfactuals are not statistical evidence.

## Research foundation

- Grimm et al. (2020), ODD protocol update, [original journal](https://doi.org/10.18564/jasss.4259): complete, explicit model description, not a goodness certificate.
- Müller et al. (2013), ODD+D decision model description, [original paper](https://doi.org/10.1016/j.envsoft.2013.06.003): explicitly document actor decision processes and information.
- Grimm et al. (2014), TRACE, [original paper](https://doi.org/10.1016/j.ecolmodel.2014.01.018): transparent records across model development/testing/analysis; this small register is an adaptation rather than full TRACE compliance.
- Grimm et al. (2005), pattern-oriented modeling, [original paper](https://doi.org/10.1126/science.1116681): constrain models using multiple relevant observed patterns rather than one output.
- Vandin et al. (2022), statistical analysis of Agent-Based Models, [original paper](https://doi.org/10.1016/j.jedc.2022.104458): distributional output evidence matters and calls for explicit experimentation.
- [NetLogo BehaviorSpace official manual](https://ccl.northwestern.edu/netlogo/docs/behaviorspace.html): parameter sweeps, experiment repetition, reporter outputs, reproducible setup. Node is used here solely for integration portability.

**Limitations:** Not a general causal discovery method; lacks empirical calibration, adaptive learning, competing agents, long horizons, real university/sect lore, and authenticated persistence. State fabricated to match a consistent trace can evade purely black-box checks; trustworthy runtime authority, replay from immutable starting state and independent tests are complementary. This harness is specifically coupled to this fixture, not a drop-in general-purpose auditor; a target engine needs its own adapter and independently registered scenarios. No death transition or real physical disk durability has been validated. Passing the supplied controls is a lower bound, not absence of unknown defects. This fixture is intentionally not the production engine.
