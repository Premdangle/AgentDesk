/**
 * Structured output support for different AI providers.
 * Wraps provider-specific mechanisms for getting JSON-formatted responses.
 */

import type { ProviderId } from '../types/provider'

export interface JsonSchema {
  type: 'object'
  properties: Record<string, { type: string; description?: string; enum?: string[] }>
  required?: string[]
}

/**
 * Build provider-specific params for structured JSON output.
 * Returns extra parameters to merge into the API request.
 */
export function buildStructuredOutputParams(
  providerId: ProviderId,
  schema: JsonSchema
): Record<string, unknown> {
  switch (providerId) {
    case 'openai':
    case 'groq':
      // OpenAI JSON mode with schema
      return {
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'structured_output',
            strict: true,
            schema,
          },
        },
      }

    case 'gemini':
      // Gemini supports response schema
      return {
        generation_config: {
          response_mime_type: 'application/json',
          response_schema: schema,
        },
      }

    case 'anthropic':
      // Anthropic uses tool_use as structured output:
      // Define a single tool matching the desired schema, force its use
      return {
        tools: [{
          name: 'structured_output',
          description: 'Output your response in the requested structured format',
          input_schema: schema,
        }],
        tool_choice: { type: 'tool', name: 'structured_output' },
      }

    case 'mistral':
      // Mistral supports JSON mode
      return {
        response_format: { type: 'json_object' },
      }

    default:
      return {}
  }
}

/**
 * Extract structured JSON from a provider response.
 * Handles different response formats (text, tool_use, etc.)
 */
export function extractStructuredJson(
  providerId: ProviderId,
  responseContent: unknown
): Record<string, unknown> | null {
  try {
    if (typeof responseContent === 'string') {
      // Try parsing the text as JSON (OpenAI, Gemini, Mistral JSON mode)
      return JSON.parse(responseContent) as Record<string, unknown>
    }

    // Anthropic tool_use: content is an array of blocks
    if (Array.isArray(responseContent)) {
      const toolBlock = (responseContent as Array<Record<string, unknown>>)
        .find((b) => b.type === 'tool_use')
      if (toolBlock?.input && typeof toolBlock.input === 'object') {
        return toolBlock.input as Record<string, unknown>
      }
    }

    return null
  } catch {
    return null
  }
}
