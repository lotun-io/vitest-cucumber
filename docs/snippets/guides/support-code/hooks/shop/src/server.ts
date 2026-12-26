export interface Server {
  readonly running: boolean;
  close(): Promise<void>;
}

/** The shop's server (a stand-in: it listens to nothing). */
export const startServer = async (): Promise<Server> => {
  let running = true;
  return {
    get running() {
      return running;
    },
    async close() {
      running = false;
    },
  };
};
