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

## Access progression from prepared powerful leaders (supplementary proof)

A preexisting rank-3 character does not inherently possess a route, permit,
or governor relationship. The additional test starts them at the actual
capital endpoint (governor remains at his original site), explicitly funds
physical expedition supplies by transfer from local stocks, and leaves all
relationships/knowledge/permits absent. The existing engine already supports
a non-arbitrary path to permission. Actual survey (3 days), conversation
(1 day), two witnessed negotiation demonstrations (14 + 7 days) produce
directed trust 22 from zero. Permit is obtained at day39; activation needs
60 days and real materials/fuel. Both genre tests cross 120 actual days,
arrive at day357, verify resource and population conservation, and reload
byte-exactly. Xuanhuan requires additional measured resonance knowledge
specific to the departure hub and pays materials + different fuel/toll.
It cannot reuse old-world knowledge at the destination.

This is a **prepared powerful-career fixture**, not a natural origin-to-
immortal claim. Ordinary-origin earning/practice and every multiworld
geopolitical campaign remain distinct tests. No changes to mechanics or
journal versions are needed for this prepared gate access.

Offline phrases now resolve only a locally visible gate or a personally
surveyed gate for a permit, e.g. `mapear portal gate-0-1`, `solicitar licença
para portal gate-0-1`, `despertar portal gate-0-1`, `ver licenças de passagem`.
The same tabletop player's confirmation preview discloses the complete
physical gate fee and nominal arrival date separately from carried food
and water; it does not treat awakening as immediate opening or arrival.

Na porta sobre o registro PR19, o mesmo percurso de ambos os gêneros foi exercitado tanto com contadores ordinários quanto ledger largo; nenhuma mecânica ou gramática histórica de portal mudou. A prévia mostra taxas da passagem e não anuncia sucesso antes da chegada.
