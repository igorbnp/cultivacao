# Feature envelope 13: registry and wide cumulative accounting composition

The historical record order is a wire ABI, not alphabetic sorting. Canonical
feature order is dynasty, livelihood, civic, wideLedger, creative,
culturePractice, regional, npcAmbitions, mystery, clans. Existing schema4–7, 8
(dynasty), 9 (livelihood), 11 (legacy civic) and envelope13 combinations are
unchanged when those rules stay active. Standalone experimental schema10
(wide) remains loadable; new wide records use envelope13. Standalone creative schema12 remains loadable; new creative writes use canonical
envelope13. CulturePractice requires dynasty and livelihood. Its specifically
observed historical candidate map order culturePractice,dynasty,livelihood is
read-only: a prefix may retain it, but after any canonical cultural map the
legacy order is refused. No arbitrary reordered maps are accepted.

Only trusted module descriptors can activate a feature. Each declares version,
marker reader, reserved legacy grammar if applicable and explicit allowed
combinations; dependencies must precede their dependents. No save field or
external model registers a descriptor. Unimplemented reserved marker fields,
unknown/wrong-version/reordered keys and unsupported combinations fail closed.
Feature presence cannot downgrade; a mapped feature cannot revert to a legacy
record. Old maps are not rewritten. The common journal provenance module
checks source request ownership, action, pending/receipt/outcome and slots;
existing dynasty and livelihood domain-specific checks and old civic
authorization semantics remain intact. No generic schema replaces the
mechanical validators.

Wide additions permit wide alone, dynasty+wide, livelihood+wide, civic+wide,
dynasty+livelihood+wide, or dynasty+livelihood+civic+wide. Their order is
canonical. Simultaneous behavioral feature adoption requires both actors
quiescent. Representation-only wide migration may carry a proven pending
legacy request across the boundary (exact original source owner/action,
start/time, duration, receipt and exclusive pending/outcome); no automatic
authorization. Legacy schema11 civic has authorization rules different from
modern civic; wide opt-in alone refuses that unverified combination. Explicit
modern civic adoption may proceed at a quiescent boundary as before.

Base: exact civic-on-PR17 engine SHA
89fbf5380417d7a49a841042a1fc3e3dba054e8665e71bd1858d35f0069ecee7,
base tree 9248808cce7a514237d512e5a165b3f7c448b7ad.
Common provenance module unchanged from its independently tested SHA
47f792bee75e4c68aed36a1e8875f7874be3d65e067cfde53509474a64b0e8c1.

Preliminary evidence: generic map/combination/activation negative controls,
actual old civic11 byte-exact continuation then explicit envelope adoption,
old dynasty+livelihood and composed civic tests, standalone wide10 exact prefix
then envelope13, four-feature physical scheduler near MAX_SAFE with preexisting
pending task, exact rollback/replay/reload, and rejection of simultaneous
quiescence violation. Recovered V6 private fixture is optional and not shipped.
No million-year simulation claim; see WIDE-LEDGER.md. All future features need
their own real integration, mechanical and provenance tests before activation.

Final focal composition: 12/12 zero skips (including recovered V6 and current
SQLite), 36/36 wide writer/domain tests zero skips, actual legacy civic11
compatibility 3/3 plus explicit modern-civic+wide quiescent adoption 1/1,
actual unregistered marker/map rehash negatives 1/1. Standalone wide10
continued into envelope13 exact prefix and reload; actual CLI opt-in genesis
saved the expected marker. Existing old dynasty/livelihood/civic tests 9/9
measured before wide extension; optional historic11 was then rerun with the
original source. The common provenance validator is in the same candidate;
future domain-specific validators must remain independent. Reserved `clans`
also stays disabled until its module and contracts are integrated.

Publication parent requested by root: civic PR18
d11aa84abe6c9e980a71b8a31b49df6cc59ceb05, tree
ab6b7bd309aa539fadee0da1857aac37cf91785f, exact tested civic source.

Creative/culture composition extends only the explicit compatible map combinations;
regional, npcAmbitions, mystery and clans remain disabled until their tested modules
are integrated. Creative and cultural markers are nested and reject a false top-level
reserved marker. See CREATIVE-CONTRACT.md and CULTURAL-PRACTICE.md.
