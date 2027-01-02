# Passive world horizon checkpoint experiment (v1)

This runs the real integrated daily background prologue, not the player
scheduler. It creates a new seeded world with a wide cumulative ledger.
No player orders, active protagonist progression, autonomous campaign
choices, rank or political credit is invented. It cannot import or update
a campaign save, and its output is experimental world evidence only.

Requires POSIX Node24 with built-in SQLite, as with the current campaign
store. Example (use your own private parent outside Git):

```sh
mkdir -m 700 ~/cultivacao-horizon
node game/horizon-cli.mjs new ~/cultivacao-horizon/run-a 20270111 xianxia 3650 365 3
node game/horizon-cli.mjs resume ~/cultivacao-horizon/run-a 365
```

Arguments are absolute directory, seed, genre, target *days*, optional
checkpoint interval in days and optional maximum chunks. Zero maximum
chunks reads/creates without advancing. A completed run returns the same
committed state; target/seed/genre cannot be changed on resume. New runs
require an exclusive new owner-only directory. Existing paths are refused
rather than reset. Keep checkpoints outside Git and do not share them.

## Authority and integrity

The new runner's SQLite app ID and schema are different from the campaign
file. The actual existing integrated genesis callback is extracted as
`advanceAutonomousPrologue`; both callers use the same daily transitions.
The checkpoint stores the complete world (all actors, custody, RNG,
institutions, events/archive counters, wide metrics), not a summary. Save
format and source fingerprint pin the exact engine/runner files; changes
require preserving the original interpreter or an explicit future converter.
Source fingerprint intentionally refuses even compatible changes until proven.
No credentials, API models or private player saves are needed.

Initial creation: new private directory, temporary private SQLite file,
commit, close, file fsync, atomic rename into reserved directory, directory
fsync. Interrupted creation before rename leaves only the temporary artifact;
resume fails closed and users must preserve it or choose a new run directory.
After publication the initial day0 is recoverable. Each subsequent batch runs
the actual daily loop (no jumps), validates the full world, exact population
and all five resource ledgers, then UPDATEs generation/digest/state in a single
`BEGIN IMMEDIATE` transaction with rollback journal, synchronous=EXTRA and
compare-and-swap against previous generation/digest. Concurrent writer is
refused; no stale update. No in-world event or extra RNG consumption from
checkpointing. Cold load validates exact schema, canonical JSON/digest,
engine/version/model, structural state and deterministic genesis baseline.
One latest checkpoint is retained; previous digest is a link, not a retained
full historical chain. Digests detect accidental damage and specified
structural mutants, not authentication against a user who can rewrite all
valid state and recompute hashes. Directory/file owner permissions, path
identity, single link and unsupported WAL are checked; trusted same-user
local process only. Physical power-loss/disk failure is not measured.

## Measured acceptance

Node24.24 cloud, concurrent workloads; these are not hardware SLOs.
- One year both genres, seeds 20270103 and 20270107: uneven cold checkpoint
  boundaries 7/38/138/238/338/365, complete canonical world byte-by-byte
  identical to uninterrupted actual integrated genesis.
  Xianxia world SHA `f04cb5921b08dbcbaa16b7f47ff19de01dd3c6c82c1935953bd73a4b2291bf91`,
  11,052,771-byte checkpoint body; Xuanhuan SHA
  `5c097e7667c1e2578afbcc916c2d755c8ad7ca34cdd5bf70eaae643af4eba4a3`,
  11,060,444 bytes.
- Ten years Xianxia seed 20270111, yearly checkpoints with cold resumes after
  generations 3 and 6, full 3650-day state identical to uninterrupted
  reference. World SHA `26bf5f405c1c9423388a253a3ff56f7ef6a310a93bc2a76941e26ade6dd13cb9`,
  13,128,046 bytes. All physical/population ledgers exact.
- Five actual process SIGKILL boundaries: before and after initial publication,
  before update, after update before commit, after commit before ACK.
  Resume returns exactly old committed or new committed checkpoint; completed
  run matches independent monolithic 31-day state. Interrupted unpublished
  creation remains intact and does not silently become a new run.
- Independent concurrent writer test: second process denied while first
  holds UPDATE; killing that child leaves day0, normal resume then reaches
  day15. Wrong engine/model, malformed wide metric, altered genesis hashes/
  totals, wrong path/permissions/link and duplicate creation rejected.
- Extraction independently compared to frozen wide engine one-year canonical
  campaign saves: both genres exact bytes and hashes unchanged.

Reproduce: `node --test --test-concurrency=1 game/horizon.test.mjs`. Public
tests need no existing player save. Tests skip on unsupported Windows/Node<24.

## Nonclaims

This does not prove a real played campaign can span ten years or a million
years. It models passive world time with the existing rules; original mortal
protagonists can die. It never substitutes fake player decisions. 100y and
larger checkpoint benchmarks, exact long campaign command staging, true
succession play, archives, secondary counters, runtime and disk scaling
remain separate tasks. A practical multiscale ruleset would need an explicit
model version and differential evidence; do not call it exact daily simulation
unless proved. The current 100y world runtime implies a naive 1M years on the
order of weeks, not seconds.
