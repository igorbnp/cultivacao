# Exact cumulative world ledger (experimental, opt-in)

## Decision
A campaign's five physical resources (food, water, coin, materials, essence)
have cumulative created, consumed and lost counters; eight further cumulative
counters track births, deaths, migrations, shipments, deliveries,
migrant arrivals, regional months and shocks. They are not current stock or
local quantities. At the old safe integer limit 2^53−1, the next increments
cannot reliably be represented as JavaScript Numbers. We preserve bounded
safe Number quantities in live balances and individual transfers, but allow
world-wide cumulative values to use exact canonical decimal strings.

This follows the ECMAScript [safe integer definition](https://tc39.es/ecma262/2026/multipage/numbers-and-dates.html),
[BigInt arithmetic](https://tc39.es/ecma262/2026/multipage/ecmascript-data-types-and-values.html),
and [JSON rules](https://tc39.es/ecma262/2026/multipage/structured-data.html):
BigInt itself is not a JSON wire type. Strings must be nonnegative, exactly
0 or ASCII digits with no leading zeros, sign, whitespace, decimal point,
exponent or newline, and at most 128 digits. Individual increments are
nonnegative safe Numbers. BigInt is used transiently for sums and conservation
comparisons; no floating conversion, reset, saturating counter or lost ledger
component is allowed. The explicit finite digit limit fails closed.

## Compatibility, authority and schema
- `createCampaign({wideLedger:true})` opts in on fresh genesis, or on the first
  accepted new request after loading a numeric save. `--wide-ledger` is the CLI
  equivalent. Existing bytes, old records/hashes and previews are unchanged.
- The first wide action converts all 23 world counters on a candidate clone
  before running the same scheduler. The marker is
  `world.wideLedger={version:1,adoptedAt,adoptedRevision}`, with exact keys.
  Unknown metric keys and mixed/invalid representations fail closed.
- Standalone experiment used action schema **10**; the composed product accepts those old records exactly, then uses feature envelope **13** with explicit wideLedger:1; older
  schema 4–7 records remain exactly as recorded, and later accepted records
  require the wide feature marker with anchored adoption boundary. The composed
  registry preserves schema8/9/11 and prior envelope13 historical grammar.
- Existing pending work can survive a representation-only adoption. Otherwise
  a legitimate already-accepted old request could be stranded when its other
  actor triggers the overflowing monthly tick. Combining this with an actual
  ruleset upgrade still obeys the existing quiescence gate.
- Wide saves reopen in wide mode without needing the opt-in again. No downgrade.
  No second authoritative state: SQLite stores the same canonical campaign JSON
  in its existing atomic revision transaction. Legacy overflow rejects the
  transaction, no durable mutation. Raw direct world functions remain mutable;
  this is not a transactional guarantee of every individual module function.

## Writer review
Direct world metric writes from world (monthly, annual, shipments, migration,
shocks), locality (regional/site production), society (labor/subsistence), sect
duties, enterprise, admissions, gathering, genre, logistics, progression,
technique and social continuity now use `addResource`, `canAddResource` or
`addCounter`. Annual report fields preserve encoding, history records are not
rewritten. Horizon diagnostics compute exact deltas rather than subtracting
rounded cumulative Numbers. The narrow direct-access regression guard checks
the examined source pattern; it is not a proof against future aliases or
reflection. Independent review is required before combining features.

## Evidence
Actual scheduler synthetic boundary at day 359 with near-limit counters
and physical migration/transport custody: a numeric commit triggering the
tick refuses and preserves old state; representation-only migration resumes
the queued task, traverses monthly and annual updates to day 389, crosses
MAX_SAFE, conserves all five physical ledgers and population exactly;
reopen/replay and idempotency verified. Synthetic cumulative initialization
models the boundary, not a claimed played 2,400-year timeline. Legacy numeric
replay matches the frozen performance baseline (including optional recovered
V6 rev242 fixture, which is not distributed). Malformed/mixed encoding and
coordinated-rehash marker/schema mutants rejected. SQLite overflow transaction
rollback and migration/reload verified in six focal groups, 6/6 on Node24.
A direct access regression guard also passes.

Actual world generation benchmark (one-year integrated prologue, same seed,
two processes per mode and genre; median, not controlled timing confidence):
all six runs per genre have identical normalized physical world hashes;
candidate legacy raw hashes match the frozen performance source. Wide mode
adds 111 bytes to an approximately 11 MB state. CPU median relative to
candidate legacy: Xianxia 2338.66 vs 2357.29 ms; Xuanhuan 2298.51 vs 2303.59 ms.
Wall/RSS varied across processes. No speed improvement is claimed.

## Limits
Not a million-year simulation claim. Secondary institution/enterprise/etc.
counters, IDs, clock, current global totals, memory growth, events and
algorithmic horizon remain distinct bounded mechanisms requiring independent
analysis. The near-limit test verifies specific physical-ledger overflow
behavior, not universal future mechanic correctness.

### Reproduction
The public fixture-independent tests are runnable with:
```sh
node --test game/engine/integral-wide-ledger.test.mjs
CULTIVACAO_WIDE_LEDGER=1 node --test --test-concurrency=2 game/engine/integral-{admissions,logistics,xianxia-ceremony,xuanhuan-organic}.test.mjs
CULTIVACAO_WIDE_LEDGER=1 node --test --test-concurrency=2 game/engine/integral-{gathering,technique,enterprise,progression}.test.mjs
```
Optional recovered fixture checks require `CULTIVACAO_V6_FIXTURE` pointing at
an authorized original canonical save; they are skipped by default. Keep that
save private. The direct module tests run 27 groups in both ledger
representations; the wide version is not a mock of the writer helpers.

### Final validation evidence (Node 24.24.0)
- Legacy application suite 131/131; RPG suite 107/107, no skips including
  actual optional rev242, original 231-day Xianxia and organic Xuanhuan,
  seven wide focal/guard groups and SQLite process-kill recovery checks.
- Wide direct module fixtures 27/27 (and the same 27/27 legacy): finite
  gathering, paid original technique evidence, enterprise, local death, gate
  and contest accounting.
- Wide admissions 4/4, logistics 5/5 and organic 52-day Xuanhuan 1/1 with
  25 accepted requests; all conserved ledgers and replay/reload exact.
- Wide 231-day Xianxia 1/1 on isolated rerun (170.22s), 11 old +
  76 integrated accepted actions, actual paid lessons and workshop, real
  institutional exam and place, all ledgers and replay/reload exact; final
  save SHA-256 `9ab6b259c4a88bb475ca8a1d073877348d8c42834f9282426f378665404da119`.
  The first concurrent run terminated the Xianxia test worker without an
  assertion stack after 203s; cause not established. Do not hide the failed
  concurrency run or infer a confirmed memory limit.
- CLI fresh explicit opt-in creates revision0 SQLite with exact marker and
  string counters; actual one-year horizon calls in both genres report exact
  population and every resource ledger. No million-year claim.
