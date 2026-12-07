// A load can commit only while the session it started in is still current.
export function createSessionLoadScope() {
  let generation = 0;

  return {
    capture() {
      const startedIn = generation;
      return () => startedIn === generation;
    },
    invalidate() {
      generation += 1;
    },
  };
}
