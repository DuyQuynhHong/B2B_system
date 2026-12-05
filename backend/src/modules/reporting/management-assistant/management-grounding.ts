/** Only pass approved aggregate facts here. Keep records, names, IDs and chat text out of the prompt. */
export interface ManagementGrounding {
  topic: string;
  facts: readonly string[];
}

export function grounded(topic: string, ...facts: (string | undefined)[]): ManagementGrounding {
  return { topic, facts: facts.filter((fact): fact is string => Boolean(fact)) };
}
