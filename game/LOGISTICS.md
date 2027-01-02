# Integrated logistics — architecture and proof

The prior experimental PR9 custody model is **not** a second world. This
implementation uses the existing V6 campaign authority: `world.day`, real
site inventories, actual actors and old progression permits. New actions are
accepted only in the integrated ruleset; a held shipment is a single disjoint
custody account included once in `localityTotals`. Historical V6 saves are not
rewritten when opened or previewed. On the first committed integrated
action, previously open gates are adopted as legacy factual openings (no
fabricated old fees), and the future seasonal calendar applies.

## Passage

* A gate remains dormant until survey, actual competent governor's permit,
  qualified rank 3, 60-day awakening and original material/essence/coin cost.
  Reopening by merely clicking an option is not available. Once awakened,
  gates have deterministic independent windows. Xianxia has multi-year
  spiritual cycles; Xuanhuan has shorter material/astral cycles and requires
  locally measured mineral resonance plus craft qualification for entry.
* Passage consumes carried daily food/water under the existing actor
  metabolism. Coin toll is transferred to the actual local site account;
  essence and Xuanhuan materials are consumed through canonical metrics.
  Departure is authorized at the local endpoint. Two directional named
  traveller/courier slots coexist. An already-entered passage completes
  physically even if its window closes before arrival. Destination locality
  is materialized by existing population/resource allocation on arrival, with
  no new residents or goods conjured. There is no instant remote travel.
* Gate state and timetable are locally visible at hub only. The player model
  does not see current remote settlement materialization, or live former-site
  events/census while in transit. Existing V6 local geographic routes,
  progression and economy are retained.

## Correspondence and consignments

* `dispatch-courier {kind,target,text,cargo?,deadlineDays}` requires a prior
  observed recipient address, actual local office payment, physical goods and
  carried gate fuel. Preview returns **nominal itinerary**, not live remote
  closure, queue, recipient whereabouts or stock. Fees are paid to the local
  site and fuel/goods move into disjoint custody at dispatch. Each departure
  checks the actual route; gate fuel is consumed on entry. A closed gate or
  full local slot delays departure. An entered edge reaches its destination
  physically; if the deadline is exceeded en route, goods are held at that
  actual location, not refunded remotely.
* Receipt requires recipient actually present at known address. No fallback
  omniscient search. Absent recipient: sealed goods become held custody there.
  Only sender physically at that depot can `collect-courier {kind,job}`
  (undelivered goods and unused fuel); the local posting fee is not retroactively
  refunded. Receipt includes original cargo and observed sender address
  stamped at dispatch, not the sender's current hidden location. Ordinary
  sender projection is deliberately "dispatched" regardless of remote outcome.
* `acknowledge-courier {kind,job,deadlineDays}` is available only to the
  original recipient of a real delivered consignment; the linked acknowledgment
  returns via its own paid physical route to the original sender address.
  No duplicate acknowledgments unless previous acknowledgement was physically
  collected undelivered. A plain prose message is not a verified acknowledgment.
* Legacy `send` is unavailable for new integrated actions: use physical
  `dispatch-courier` instead, without a parallel cheaper crossworld service.
  Old V6 behavior applies to unconverted saves. Local automatic cargo cannot
  bypass gate costs/permission.
* Carriers are abstract custody/service records, not simulated named NPC
  couriers. Service coin is paid to the actual office; individual courier
  fatigue, death, theft, diplomatic permission and shipping insurance are
  not simulated. Intermediate closed gates may hold consignments and do not
  disclose their exact hidden depot until the sender is personally present.

## Testing boundaries

`node --test integral-logistics.test.mjs` uses a real campaign scheduler
from a constructed near-gate career boundary (actors have rank 3, supplies,
and local governor authority relationship). This is **not** a claimed
naturally played childhood-to-immortal campaign. The actual actions after
that boundary encompass governor permit, awakening, local contact, paid
travel, waiting, crossing after closing, paid cargo arrival, return ACK
and custody retrieval. See test assertions and repository PR for measured
results. Historical migration proof is opt-in:
`CULTIVACAO_V6_FIXTURE=/authorized/synthetic/rev242.json node --test integral-logistics.test.mjs`.
That fixture is not necessary to run the fresh tests and is not part of
public product distribution. No fabricated hash or coverage claims.

No new runtime dependency, clock, spendable inventory replica, external
model, credentials or network access. Dynamics beyond this fixed eight-
world authored route topology, millions-year integration throughput and
player subjective quality remain unmeasured.
