const BASE = process.env.GEMINI_API_BASE ?? "https://generativelanguage.googleapis.com/v1beta";

export const isAiConfigured = (): boolean => Boolean(process.env.GEMINI_API_KEY);

export class AiError extends Error {}

type Part = { text?: string; functionCall?: { name: string; args?: Record<string, unknown> }; functionResponse?: { name: string; response: unknown } };
type Content = { role: "user" | "model"; parts: Part[] };

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters?: { type: "OBJECT"; properties: Record<string, { type: "STRING" | "INTEGER"; description: string }> };
}

async function generate(body: Record<string, unknown>): Promise<Content> {
  const model = process.env.GEMINI_MODEL ?? "gemini-3.1-flash-lite";
  let res: Response;
  try {
    res = await fetch(`${BASE}/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new AiError("The AI service could not be reached.");
  }
  if (!res.ok) throw new AiError(`The AI service returned ${res.status}.`);
  const data = (await res.json().catch(() => null)) as { candidates?: { content?: Content }[] } | null;
  const content = data?.candidates?.[0]?.content;
  if (!content) throw new AiError("The AI service returned no answer.");
  return content;
}

const textOf = (c: Content) => c.parts.map((p) => p.text ?? "").join("").trim();

/** One question, answered by letting the model call a fixed set of read-only functions. */
export async function askWithTools(opts: {
  system: string;
  message: string;
  tools: ToolDeclaration[];
  run: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  onCall?: (name: string, result: unknown) => void;
}): Promise<string> {
  const contents: Content[] = [{ role: "user", parts: [{ text: opts.message }] }];
  for (let round = 0; round < 5; round++) {
    const reply = await generate({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents,
      tools: [{ functionDeclarations: opts.tools }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 700 },
    });
    const calls = reply.parts.filter((p) => p.functionCall);
    if (calls.length === 0) {
      const answer = textOf(reply);
      if (!answer) throw new AiError("The AI service returned an empty answer.");
      return answer;
    }
    contents.push({ role: "model", parts: reply.parts });
    const responses: Part[] = [];
    for (const { functionCall } of calls) {
      const name = functionCall!.name;
      let result: unknown;
      try {
        result = await opts.run(name, functionCall!.args ?? {});
        opts.onCall?.(name, result);
      } catch (e) {
        result = { error: e instanceof Error ? e.message : "tool failed" };
      }
      responses.push({ functionResponse: { name, response: { result } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  throw new AiError("The assistant needed too many steps to answer.");
}

export async function writeText(system: string, prompt: string): Promise<string> {
  const reply = await generate({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 500 },
  });
  const text = textOf(reply);
  if (!text) throw new AiError("The AI service returned an empty answer.");
  return text;
}
