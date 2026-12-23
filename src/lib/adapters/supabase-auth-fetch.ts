/*
 * auth-js tries a refresh again for about 25 seconds when Supabase answers 5xx or not at
 * all, and a visitor would wait that long. This fetch gives every such case one status
 * that auth-js does not retry.
 */

const TIMEOUT_MS = 4000;
const NO_ANSWER_STATUS = 599;

const noAnswer = (): Response =>
  Response.json({ msg: "Supabase did not answer." }, { status: NO_ANSWER_STATUS });

export function answerOnce(base: typeof globalThis.fetch): typeof globalThis.fetch {
  return async (input, init) => {
    try {
      const response = await base(input, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return response.status >= 500 ? noAnswer() : response;
    } catch (error) {
      console.error("Supabase Auth did not answer:", error);
      return noAnswer();
    }
  };
}
