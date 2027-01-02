# Era audit — isolated fictional kernel, not the integral RPG

The experiment tests *whether* a calendar with annual anonymous cohort transitions, infrequent localized shocks, and individually retained significant people can be executed at long horizons without dropping state. It does not show that the integral campaign's daily NPC decisions, economy, combat, trade, institutional politics or world-scale demographic model support one million years.

## Algorithm and constraints

- 64 physical site IDs and four fixed site types. Each has anonymous age cohorts, physical food/water/coin stocks, shock duration, explicit production, consumption, deaths and births. 8 institutions have treasury and living named family members in separately counted population; named births and deaths enter the same total ledger. Identity, parent, birth/death dates and succession events remain retained; eligibility is adult age and living membership. Coin moves between site and institution, not minted. Institution relief is only a simple coin transfer, not a full market or proof that it improves wellbeing.
- `micro` is a **reference daily scheduler of the same deliberately annual kernel**, with 64 independent site stocks. No daily economy exists; don't infer equivalence to fine-grained RPG mechanics. `coarse` jumps to annual boundary or next rare event, whichever is earlier, preserving exact ordering and timestamps. Rare droughts have deterministic seed/index schedule; actual loss and local shock persist. Spatial groups share only *identical* anonymous states, per-site quantities multiplied by group cardinality. Before local change, split by ID; merge equal states periodically. Significant persons/institutions pin site individually. No promotion redraw. This is lossless compression of an explicitly chosen kernel, not empirical coarse-graining of complex behavior.
- `validate` checks unique site partition, safe nonnegative stocks, world ledger, rare event schedule/site/order, lineage parent precedes child, alive memberships, no duplicated named active index. History retained in full (memory grows with events); not a durable archival storage implementation. Exact canonical materialization contains every site, every retained person and event, all institutions and ledger.
- Stable boundary order: drought before annual update if same day. Time units are a fictional 360-day year. Input seed nonnegative safe integer; resource arithmetic tested at one million years, no arbitrary unlimited numeric claim.

## Reproduce

Node 24.24.0, stdlib only. `node --test era.test.mjs` (4 groups, incl 10 seed overlaps and 6 negative mutants); `node benchmark.mjs 1000` produces paired detailed JSONL; `node benchmark.mjs 1000000` produces actual one-million-year run. Raw outputs `overlap.jsonl`, `million.jsonl` preserved. Benchmark timing is local measured elapsed, not whole-product latency, and process RSS reported after validation before final digest.

### Overlap: 1000 years, exact expanded SHA for every pair

|Seed|Micro ms|Coarse ms|Micro site updates|Coarse site updates|Clock steps micro/coarse|
|---|---:|---:|---:|---:|---:|
|1|33.63|14.24|64,000|15,684|360,000 / 1,016|
|42|19.02|9.70|64,000|14,103|360,000 / 1,016|
|99|14.79|4.87|64,000|13,361|360,000 / 1,014|

Ten additional seed checks compare expanded canonical SHA incl all people/history and validate stock/pop conservation. Partition mid-interval, JSON save/restore, promotion and local mutation all preserve identity. RED controls reject missing rare event, duplicated site, coin mint, nonexistent parent, duplicate active index and altered rare-event site. Timing pairs short and unrandomized: treat actual operation-count reduction more robustly than wall-time speedup.

### Actual long horizon seed42

1,000,000 years / 360,000,000 days, 3.730 s simulation-only; 303,779,840 bytes process RSS (~290 MiB). 1,016,014 scheduler steps and 17,268,321 group updates, 16 final groups/64 sites; 13,518 promotions and 13,514 merges. 712,215 actual significant event records, 16,051 droughts with correct original site/day; 228,584 individually retained named people including deceased. Population 106,888 -> 189,513, births 2,371,580,291, deaths 2,371,497,666 (exact). All three resource ledgers validate, initial/final coin320,000; food final389,060, water517,060. Full digest `7daf54195956f140ab3c3fb4546c171d768da860a334bb0646ac99fcc8b98e66`. The two separately executed million-year runs had identical digests. **No million-year micro run**, no 8B population/1024-region claim for this proof, no proof of meaningful player interactions after a million years, no statistical calibration; this stable state is a consequence of toy equations, not qualitative validation of real demographics.

## Design references and intended adoption

- SimPy official discrete event scheduling, https://simpy.readthedocs.io/en/stable/api_reference/simpy.core.html and https://simpy.readthedocs.io/en/latest/topical_guides/time_and_scheduling.html : event-to-event time advance, stable explicit event ordering. Our code implements a different minimal scheduler in JS, no dependency.
- Tarn Adams, *Simulation Principles from Dwarf Fortress*, https://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter41_Simulation_Principles_from_Dwarf_Fortress.pdf , and developer Bay12 transcript https://bay12games.com/media/df_talk_21_transcript.html : distinction between aggregate civilization populations and persistent significant historical characters. Do not infer their exact algorithm or borrow proprietary content.
- Veloren source https://docs.veloren.net/src/veloren_world/site/economy/mod.rs.html and RTsim https://docs.veloren.net/veloren_rtsim/index.html : coarse representation and longer-lived world processes. Our identical-state grouping is stricter than ordinary approximation.
- Grimm et al., pattern-oriented modeling https://pubs.usgs.gov/publication/70161783 and ODD update https://pubs.usgs.gov/publication/70209554 : specify what the model does and evaluate multiple observable patterns. For the integral engine, next research gate: identify temporal subsystems safe to jump exactly (known deliveries, scheduled events, homogeneous cohort updates), isolate local focal player/NPC tasks, then test overlap across shock/war/trade/migration/lineage scenarios. Approximate eras require declared error bounds, not just conservation. Preserve full significant event log with durable indexed archive, identity and provenance; benchmark actual engine at 1/10/100 years before claiming longer horizons.

## Independent QA hardening (2027-01-01)

Independent reviewer found RED: negative created and consumed offset, omitted succession, future birth/death, fake named-birth record, duplicate institution ID, invalid mode, aliased canonical snapshots, and seed hashes aliasing above uint32. Original `era.pre-review.mjs` and raw pre-review benchmark copies retained. Hardened source `7e1a8cc82a5fea38d0172c5d03289fa5cedfd306f9c6aef680e0abee1ac2d074`: validates nonnegative safe ledgers, explicit mode and uint32 seed range, exact lineage identity/chronology, complete named-birth/death entries, succession chain and final leader, unique institutions, rare event loss/schedule, and detached canonical snapshot. Two new test groups preserve reviewer counterexamples (6/6 PASS); independent focal re-review requested. This is consistency validation, not tamper-proof cryptographic authentication or exhaustive replay verification of arbitrary forged saves.

Re-measured all three overlap pairs; all original digests identical. New seed1 21.695/10.825ms; seed42 17.819/8.355ms; seed99 11.769/6.299ms (micro/coarse). Actual one-million-year repeat 3.671s, RSS319,893,504 bytes, exact same canonical SHA, 712,215 events/228,584 people/16,051 droughts and all ledger counts. Third run same digest. Current raw outputs replace filenames; original raw outputs separately retained. No change to simulation semantics. Awaiting independent focal acceptance.
