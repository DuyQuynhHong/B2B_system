import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ManagementGrounding } from './management-grounding.js';

const markers = ['Theo dữ liệu', 'Điểm cần chú ý', 'Cụ thể', 'Ngoài ra', 'Đồng thời', 'Tóm lại'];
const separators = new Set(markers.map((marker) => marker.toLowerCase()));
const reference = /\[\[(F[1-6])\]\]/g;
const requestTimeoutMs = 5500;
const maxAttempts = 2;

type ExplanationAttempt = { text: string } | { reason: string; retry: boolean };

function render(template: string, facts: Map<string, string>) {
  const chunks = template.trim().split(reference);
  const used = new Set<string>();

  for (let index = 0; index < chunks.length; index++) {
    const chunk = chunks[index]!;

    if (index % 2 === 0) {
      const words = chunk
        .replace(/[\s.,:;!?–—-]+/g, ' ')
        .trim()
        .toLowerCase();

      if (words && !separators.has(words)) {
        return undefined;
      }
    } else {
      const fact = facts.get(chunk);

      if (!fact || used.has(chunk)) {
        return undefined;
      }

      used.add(chunk);
      chunks[index] = ` ${fact} `;
    }
  }

  if (!used.size || used.size > 3) {
    return undefined;
  }

  return chunks
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,:;!?])/g, '$1')
    .replace(/\.[.,]/g, '.')
    .trim();
}

@Injectable()
export class ManagementExplanation {
  private readonly logger = new Logger(ManagementExplanation.name);

  constructor(private readonly config: ConfigService) {}

  async explain(grounding?: ManagementGrounding) {
    const key = this.config.get<string>('OPENAI_API_KEY')?.trim();
    const model = this.config.get<string>('MANAGEMENT_ASSISTANT_MODEL')?.trim();

    if (!key || !model || !grounding?.facts.length) {
      return undefined;
    }

    const facts = new Map(
      grounding.facts.slice(0, 6).map((text, index) => [`F${index + 1}`, text]),
    );

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const result = await this.request(key, model, grounding.topic, facts);

      if ('text' in result) {
        return result.text;
      }

      this.logger.debug(
        `Attempt ${attempt}/${maxAttempts} did not produce an explanation: ${result.reason}`,
      );

      if (!result.retry) {
        break;
      }
    }

    return undefined;
  }

  private async request(
    key: string,
    model: string,
    topic: string,
    facts: Map<string, string>,
  ): Promise<ExplanationAttempt> {
    const signal = AbortSignal.timeout(requestTimeoutMs);

    try {
      const response = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          store: false,
          max_output_tokens: 400,
          instructions: [
            'Create a concise Vietnamese management explanation using only the supplied evidence.',
            'Choose one to three evidence references, ordering the most actionable fact first.',
            'Use the placeholders [[F1]], [[F2]] and so on. Each expands to a complete Vietnamese sentence. Separate tokens with spaces.',
            `The only allowed words outside placeholders are these optional connectors: ${markers.join(', ')}. Add a colon after a connector if useful.`,
            'Example template: Điểm cần chú ý: [[F2]] Ngoài ra: [[F1]]',
            'Do not copy evidence or add new wording, facts, calculations, people, actions, business advice, or links.',
          ].join(' '),
          input: JSON.stringify({ topic, evidence: Object.fromEntries(facts) }),
          text: {
            format: {
              type: 'json_schema',
              name: 'management_grounded_explanation',
              strict: true,
              schema: {
                type: 'object',
                additionalProperties: false,
                required: ['template'],
                properties: { template: { type: 'string' } },
              },
            },
          },
        }),
        signal,
      });

      if (!response.ok) {
        return {
          reason: `HTTP ${response.status}`,
          retry: response.status === 408 || response.status >= 500,
        };
      }

      const result = (await response.json()) as {
        status?: string;
        output?: { content?: { type?: string; text?: string }[] }[];
      };
      const text = result.output
        ?.flatMap((item) => item.content ?? [])
        .find((item) => item.type === 'output_text')?.text;

      if (result.status !== 'completed' || !text) {
        return { reason: 'no completed text', retry: false };
      }

      const { template } = JSON.parse(text) as { template: unknown };

      const explanation =
        typeof template === 'string' && template.length <= 250
          ? render(template, facts)
          : undefined;

      return explanation
        ? { text: explanation }
        : { reason: 'invalid evidence template', retry: true };
    } catch (error) {
      if (signal.aborted || (error instanceof Error && error.name === 'TimeoutError')) {
        return { reason: 'request timeout', retry: true };
      }

      if (error instanceof TypeError) {
        return { reason: 'request or response transport failure', retry: true };
      }

      return { reason: 'invalid response payload', retry: error instanceof SyntaxError };
    }
  }
}
