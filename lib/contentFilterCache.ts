import "server-only";

type CacheGeneration<T> = { snapshot?: T; pending?: Promise<T> };

export function createContentFilterCache<T>() {
  let generation: CacheGeneration<T> = {};

  return {
    invalidate() {
      generation = {};
    },
    async get(load: () => Promise<T>): Promise<T> {
      for (;;) {
        const current = generation;
        if (current.snapshot !== undefined) return current.snapshot;

        const pending = current.pending ??= load();
        try {
          const snapshot = await pending;
          // Lượt nạp bắt đầu trước khi CMS ghi xong không được cập nhật thế hệ mới.
          if (current === generation) {
            current.snapshot = snapshot;
            return snapshot;
          }
        } catch (error) {
          if (current === generation) throw error;
        } finally {
          if (current.pending === pending) current.pending = undefined;
        }
      }
    },
  };
}
