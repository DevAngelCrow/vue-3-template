export type DebouncedFunction<TArgs extends unknown[]> = (
  ..._args: TArgs
) => void;

export const debounce = <TArgs extends unknown[], TReturn = void>(
  fn: (..._args: TArgs) => TReturn,
  delay: number = 700,
): DebouncedFunction<TArgs> => {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return (...args: TArgs): void => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }

    timeoutId = setTimeout(() => {
      fn(...args);
    }, delay);
  };
};
