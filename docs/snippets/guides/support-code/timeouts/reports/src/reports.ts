/** Makes a report, until `signal` aborts. */
export const makeReport = (
  name: string,
  { signal }: { signal: AbortSignal },
): Promise<string> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      resolve(`${name}: 42 orders`);
    }, 50);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
