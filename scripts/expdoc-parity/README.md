# Export documents: browser ⇄ server parity harness

The export-document rules (`src/utils/expDoc*.js`) are being ported to the API
(`erp-purchase`, package `com.avarsh.erp.exportdoc.rules`), and so are
`src/utils/orderSizes.js` and the standard layouts of `src/utils/expDocSystemTemplates.js`
(package `com.avarsh.erp.exportdoc.packinglist`). The port must answer exactly as the
browser does, so the browser is the reference:

1. A `*.dump.js` file here lists calls of one module — `{ id, fn, args }` — and
   `writeFixtures.js` runs them and writes `{ id, fn, args, output }` (or
   `throws`) to `erp-purchase/src/test/resources/expdoc-parity/<module>.json`.
2. The API's `*ParityTest` classes replay every case against the Java port and
   compare the result with `output` (`ParityFixtures` holds the rules).

Regenerate the fixtures (the API repo must be checked out beside this one):

```
npx vitest run --config scripts/expdoc-parity/vitest.config.js
```

The fixtures are committed in the **API** repo, next to the tests that read them.

## Keeping the fixtures current

Nothing reruns the dumps on its own, so a change to a rule would leave the Java
tests passing on fixtures the browser no longer agrees with. **After any change
to `src/utils/expDoc*.js`, `src/utils/orderSizes.js` or to a dump here**, run:

```
npm run parity:check
```

It writes every fixture again into a temporary directory (`PARITY_OUT`) and
compares each with the API repo's copy, ignoring line endings (git on Windows
checks them out with CRLF). It exits 0 when they all match and otherwise lists
each file that differs, that no dump writes any more, or that the API repo lacks,
and exits 1; it also fails, saying so, when the API repo is not beside this one
or a dump fails. A frozen fixture (below) is only required to be in the API repo.
When it differs:

1. regenerate: `npx vitest run --config scripts/expdoc-parity/vitest.config.js`;
2. in `erp-purchase`, re-run the parity tests:
   `./gradlew test --rerun --tests "*ParityTest"`, and fix the port where the
   browser's new answers show it diverges;
3. commit both repos together.

`PARITY_OUT=<dir>` in the environment sends the dumps' files to that directory
instead of the API repo, for any run.

| Dump | Fixture | Java test |
| --- | --- | --- |
| `calc.dump.js` | `expDocCalc.json` + `expDocCalc.retired.json` (**frozen**) | `CartonCalcParityTest` |
| `poKeys.dump.js` | `expDocPoKeys.json` | `PoKeysParityTest` |
| `numbering.dump.js` | `expDocPlNumbering.json` + `expDocPlNumbering.retired.json` (**frozen**) | `PlNumberingParityTest` |
| `planMatch.dump.js` | `expDocPlanMatch.json` + `expDocPlanMatch.retired.json` (**frozen**) | `PlanMatchParityTest` |
| `localeCompare.dump.js` | `jsLocaleCompare.json` | `JsCollationParityTest` |
| `localeCompareNumeric.dump.js` | `jsLocaleCompareNumeric.json` | `JsCollationParityTest` |
| `invoiceTerms.dump.js` | `expDocInvoiceTerms.json` + `expDocInvoiceTerms.retired.json` (**frozen**) | `InvoiceTermsParityTest` |
| `validation.dump.js` | `expDocValidation.json` + `expDocValidation.retired.json` (**frozen**) | `ValidationParityTest` |
| `orderSizes.dump.js` | `orderSizes.json` + `orderSizes.retired.json` (**frozen**) | `OrderSizesParityTest` |
| `systemTemplates.dump.js` | `expDocSystemTemplates.json` | `StandardTemplatesParityTest` |
| — (retired: `plBlocks.dump.js`) | `expDocPlBlocks.json` (**frozen**) | `PlBlocksParityTest` |
| — (retired: `invoiceCalc.dump.js`) | `expDocInvoiceCalc.json` (**frozen**) | `InvoiceCalcParityTest` |
| — (retired: `hashes.dump.js`) | `expDocHashes.json` (**frozen**) | `ContentHashesParityTest` |

### Frozen fixtures

`expDocPlBlocks.json` recorded the browser's packing-list assembly
(`src/services/expdoc/expDocPl{Blocks,Plan,Assemble}.js`), which the server took over in
Export Docs Phase 1: the web app now reads its packing lists from the API
(`/api/v1/export-docs/packing-lists`), and those modules and their dump,
`plBlocks.dump.js`, were deleted. The fixture stays in the API repo exactly as it was
last written, so `PlBlocksParityTest` keeps proving the port against the browser it
replaced. It is never regenerated: `npm run parity:check` lists it as `FROZEN`
(`checkFixtures.mjs`) and only requires it to be there, and fails if a dump writes it
again. A change to the assembly is now the server's alone, tested in Java; a fixture
that must change with it is edited in the API repo, with the reason in its commit.

`expDocInvoiceCalc.json` recorded the browser's invoice lines and totals
(`src/utils/expDocInvoiceCalc.js`), which the server took over in Export Docs Phase 2
(`/api/v1/export-docs/invoices`). The module and its dump, `invoiceCalc.dump.js`, were
deleted; the fixture is frozen in the same way, for `InvoiceCalcParityTest`.

`expDocHashes.json` recorded the browser's content hashes (`canonical`, `fnv1a`,
`contentHashOfRows` and `cartonHash`, in `expDocCalc.js`). After Export Docs Phase 8 the
server makes every hash and no screen makes one, so the functions and `hashes.dump.js` were
deleted and the fixture is frozen whole, for `ContentHashesParityTest`.

### Retired cases

After Export Docs Phase 8 the browser kept only what its screens still use: Carton
Packing's own check of one entry (V-02, V-06, V-07), the range and quantity helpers,
`rowsByGroup`, the "Pack as plan" helpers, the order reading of `orderSizes.js` and the
invoice's exchange-rate wording. Six dumps (`calc`, `invoiceTerms`, `numbering`,
`planMatch`, `orderSizes`, `validation`) now write only the cases of those functions. The
cases of the functions they lost stay in `<module>.retired.json` beside the live fixture,
exactly as last written, so every `*ParityTest` still replays every case the port was
proven with:

- `ParityFixtures.load` reads `<module>.json`, then `<module>.retired.json` when there is
  one, and fails on a case id recorded twice: a case is live or retired, never both.
- `checkFixtures.mjs` lists the retired files as `FROZEN`, and `writeFixtures` refuses a
  fixture name with a dot, so no dump can write one.
- A retired case keeps the shapes its dump wrote it in (the named adapters below, the
  validation contexts with `matchColour` and `coveredPos`, `options.rules` and the
  `RULES` catalogue), and the Java tests still read them.
- A live case whose answer changes is a change to a rule the browser still runs: regenerate
  and re-run the parity tests as above. It is never a reason to move the case to the
  retired file.

Writing cases:

- `fn` is the imported function itself; pass `{ api, notPorted }` so a new export
  without a case fails the dump. `notPorted` names an export the server does not
  take over, with the reason (`{ invoiceFxStatus: 'screen wording …' }`).
- Args and outputs are JSON. What JSON cannot hold is written as a **sentinel**,
  an object whose only key is `$js`: `{"$js":"undefined"}`, `{"$js":"NaN"}`,
  `{"$js":"Infinity"}`, `{"$js":"-Infinity"}`, wherever the value sits (an
  object's undefined key stays visible). Data with a `$js` key of its own fails
  the dump, so nothing real reads as a sentinel. `-0` is written as `0`
  (`JSON.stringify(-0)` is `"0"`), so the Java test treats `-0` and `0` as equal.
  The browser runs on the args decoded from the very JSON the fixture holds.
- Use `argsJson` (JSON text, written verbatim) when the key order of the input
  matters: the browser re-orders integer-like keys (`"104"`) to the front when it
  parses JSON; the server's Jackson keeps the text's order.
- A case that should throw says `throws: true`; the fixture records the error as
  `"<name>: <message>"`. An error of JavaScript's own types (`TypeError`,
  `RangeError` …) carries the engine's wording, so the Java port only has to
  throw. A rule that rejects input on purpose throws `new Error(text)`, and the
  port must throw with that text as its message, word for word.
- An argument left off is the browser's default parameter, and the Java test calls
  the overload without it; an argument given as `null` stays `null` (a default does
  not apply), so a case can pin what the browser does with a `null`.
- Keep the data fixed (no `dayjs()`, no fiscal-year labels): a fixture must not
  change when nothing in the rules did.

## How the Java side compares

`ParityFixtures` binds each case's arguments to the port's parameter types
**before** it calls the port: a case whose arguments do not bind fails, also when
the browser throws, so only the port can answer a `throws` case. Then:

- Numbers must be the same double — no tolerance. The port performs the
  browser's IEEE 754 operations in the browser's order, so the results are bit
  for bit the browser's; only `-0` and `0` count as equal.
- `NaN`, `Infinity` and `-Infinity` are matched only by that double; JavaScript
  `null` only by Java `null`.
- JavaScript `undefined` (the sentinel, or a key the browser's object lacks) is
  matched by Java `null` or by no value at all (an absent key, a missing JSON
  node): a typed record holds `null` for both, and the JSON-tree ports read
  undefined as a missing node. In the arguments, an undefined key is left out of
  its object, an undefined list element is `null` and an undefined argument is a
  missing node.
- A value the port gives differently **on purpose** is pinned in its Java test as
  a `KnownDivergence`: the case, the places in the output, the browser's value,
  the port's, and why. Nothing else is excused, and a pin either side stops
  matching fails. There is one: against a buyer plan with no usable range the
  browser numbers the cartons from `-Infinity`; the port leaves them without a
  number (`null`), as a carton number is an integer there and the browser's own
  save writes `null` (`PlNumberingParityTest`).

## Functions, Maps and constants: named adapters

A fixture is JSON, so it cannot hold a function or a Map, and a constant is not a
call. The dump declares a **named adapter** instead: a function with the export's
own name that takes plain data, builds the real argument, and calls the real
export. It is swapped into the `api` object the dump passes to `writeFixtures`
(`const API = { ...planMatch, rowsToPack }`), so the fixture records the export's
name, the coverage check still sees every export, and `api[name] === fn` holds.
The Java test builds the same argument from the same data before calling the port.
Say in the dump's header, and in the Java test's Javadoc, what each name means.

- **A Map argument** is written as an object and made a Map again. In the retired
  cases, `numbering.dump.js` turned `plans` back into `new Map(Object.entries(plans))`,
  and `invoiceTerms.dump.js` passed the order terms to `hsCodeOfOrder` and made its
  Map with the real `termsByOrder`, because the Map's keys are numbers.
- **A function argument** is named, and the adapter builds it: `planMatch.dump.js`
  passes an id prefix and builds the counter; the retired `invoiceCalc.dump.js` named colour
  matchers (`'default'`, `'colourKey'`) and the line callbacks
  (`rateFor: { breakdown, options }`, `hsCodeFor: { orderTerms }`,
  `garmentNameFor: 'row'`, …). An option left out stays out, so the browser's
  default applies.
- **A function result** is called in the adapter: `makeRateResolver` returns a
  resolver, so its adapter (in the retired `invoiceCalc.dump.js`) took the groups to
  resolve as one more argument and recorded what the resolver and its `rateOnly`
  answer for each.
- **A constant** (`CUSTOMS_RATE_STALE_DAYS`; `DEFAULT_GROUP_BY` and `GROUPABLE_KEYS` in
  the retired invoice dump) is recorded by an adapter of its name that returns it (a
  Set as an array).
- **A browser built-in** the rules lean on gets an adapter of its own and a fixture
  without `api`: `localeCompareRows` and `localeCompareNumericRows` compare every
  string of a family with every other.
The retired `plBlocks.dump.js` used the next four; its frozen fixture keeps their
shapes, which `PlBlocksParityTest` still reads.

- **A Symbol** is written as a marker no real value can be: `plBlocks.dump.js`
  wrote `ELSEWHERE` (a range's PO is not on this shipment) as `{"elsewhere": true}`
  where a function returns it or takes it, because a PO key is text or null.
- **A Map whose keys may be null, or whose order counts,** is written as its
  entries in order (`unitsOfEntry` gave `[{ key, groups }]`): an object would make
  a null key the text `"null"`, and the Java side compares objects in any key order.
  A Map keyed by text alone is written as an object (`takenBy`, `planRangesOf`).
- **A function that writes onto its argument** and returns it records what it
  writes: the `assemble` adapter returned the list's `blockOrder`, `sections`,
  `orderNos` and `sizes`. Where the argument holds nothing else, the export is
  called as it is (`applyPlan` was given a list of `plans` only).
- **A dependency no recorded function calls** may be stubbed to keep a slow import
  chain out of the run, saying so in the dump: `plBlocks.dump.js` stubbed the packing
  mirror (`vi.mock`), whose axios and antd imports take some 25 s; `blocksOf`, the
  one export that read it, was `notPorted`.

## What JSON cannot carry to the server

The server reads request JSON with Jackson into typed records, which cannot tell
some things apart that JavaScript can. Leave such inputs out of the cases, and say
so where it matters:

- `undefined` and `null`: a key left out and a key set to `null` both bind to
  `null` in a typed record (`Number(undefined)` is `NaN` but `Number(null)` is
  `0`). Only a part the server keeps as JSON (a template, a namespace) sees the
  difference, as a missing key.
- A number typed as text: Jackson reads `"1042"` as `1042`, so the arithmetic and
  the keying agree, but where the browser **echoes** the value it gives back
  `"1042"` and the server `1042` (an invoice atom's carton numbers, a terms row).
- The empty string read as a number: Jackson gives `null`, the browser `Number('')`,
  which is `0`.
