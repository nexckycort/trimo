# Zustand against an own store, 30 December 2026

The mobile app keeps its shared state in Zustand 5.1.0. This compares it with a store written for the test, `apps/mobile/bench/store/mini-store.ts`, to decide whether replacing the dependency would pay. Production code does not import the own store.

**Result: keep Zustand.** The own store behaves the same and costs the same. It would save about 100 bytes of minified code and add a store to maintain.

## Parity

`mini-store.test.ts` runs the same scenarios on both stores and compares what they return: merging, replacing, updaters, skipped updates, listener arguments and order, subscribing and updating during a notification, the hook's attached methods, and 20 seeded random sequences of 200 operations. Every benchmark load must also compute the same result on both. The own store is typed with Zustand's `StoreApi` and `StateCreator`, so the compiler checks that it is a drop-in.

## Speed

```sh
cd apps/mobile
bun bench/store/run.ts
node --experimental-strip-types bench/store/run.ts
STORE_BENCH_CONTROL=1 bun bench/store/run.ts   # both columns run Zustand: the noise
```

Each load is modelled on a store in the app and sized from it: 92 `useEditor` call sites, 14 `useToolStore` call sites, 36 stores. A selector is mounted the way `useSyncExternalStore` drives it: on every notification it runs and re-renders only if its result changed. Values are the median of 120 samples of 10 runs, in µs per run, on an Intel Core Ultra 7 255U. The two stores alternate within each sample.

| Load | What one run does | Bun 1.5.0, Zustand | Bun, own | Own / Zustand | Node 26.13.1, Zustand | Node, own | Own / Zustand |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| editor edits | 92 selectors on a 60-clip project, 200 edits and selections | 611.8 | 602.0 | 0.98 | 557.8 | 614.6 | 1.10 |
| tool panels | 14 selectors and the session listener, 1,000 actions | 369.3 | 360.3 | 0.98 | 320.3 | 313.7 | 0.98 |
| unchanged updates | 92 selectors, 1,000 updates that return the same state | 7.7 | 7.9 | 1.02 | 9.7 | 11.7 | 1.20 |
| cover cache | 24 cards scrolling through 300 covers, one mount and unmount per cover | 1675.2 | 1697.7 | 1.01 | 7879.6 | 3299.2 | 0.42 |
| preview sync | 1,000 timeline revisions, each with a waiter that unsubscribes itself | 231.6 | 208.1 | 0.90 | 155.6 | 186.6 | 1.20 |
| startup | create 36 stores with actions and read each once | 9.2 | 8.7 | 0.94 | 6.6 | 6.7 | 1.01 |

- With both columns running Zustand, the ratio stays between 0.99 and 1.02 on both runtimes, with single loads reaching 0.92 and 1.15 in some runs. Differences under about 10% are noise.
- On JavaScriptCore nothing leaves that band. On V8 the own store is 10 to 20% slower on three loads and 2.4 times faster on the cover cache, because V8 merges a 300-key record faster with spread than with `Object.assign`. Neither runtime shows a consistent winner.
- The largest absolute cost is 3 µs per edit with 92 selectors mounted, against a 16.7 ms frame. Selector work dominates it and is the same for both stores.
- Minified without React, `create` from Zustand is 624 bytes (399 gzipped) and the own `createMini` is 525 (332).

## Limits

- The app runs on Hermes. Neither JavaScriptCore nor V8 predicts its numbers, and the V8 cover-cache gap shows how engine-specific they are. No Hermes binary was available on the host, and nothing was measured on a phone.
- React is not in the loop. Both stores bind through `useSyncExternalStore`, so the render cost is the same; the hook itself is only checked for its attached methods, since the mobile project has no React renderer for tests.
- The loads are models. Real selectors and project sizes differ, and the performance budgets in [`docs/performance.md`](../performance.md) are only judged on a release build on a low-end phone.
- The own store covers `create` and `createStore`. The app also imports `useShallow` (6 files) and `useStore` (1); dropping the dependency would mean writing those too, which eats into the 100 bytes. It uses no middleware.
