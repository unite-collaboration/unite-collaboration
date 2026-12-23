/**
 * Keeps the last answer for as long as what it was made from is the same. For what every row of a list asks
 * for, and what is worked out for all of them at once.
 */
export function rememberLast<Given extends readonly unknown[], Answer>(
  work: (...given: Given) => Answer,
): (...given: Given) => Answer {
  let last: { given: Given; answer: Answer } | undefined;
  return (...given) => {
    if (!last || given.some((each, index) => each !== last?.given[index])) {
      last = { given, answer: work(...given) };
    }
    return last.answer;
  };
}
