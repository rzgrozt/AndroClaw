export const brands: Record<
  string,
  { name: string; symbol: string; description: string }
> = {
  openai: {
    name: 'OpenAI',
    symbol: 'O',
    description: 'ChatGPT sign-in or API key',
  },
  anthropic: {
    name: 'Anthropic',
    symbol: 'A',
    description: 'Claude with an API key',
  },
  google: {
    name: 'Google Gemini',
    symbol: 'G',
    description: 'Google AI Studio API key',
  },
  openrouter: {
    name: 'OpenRouter',
    symbol: '↗',
    description: 'Many models, one connection',
  },
  ollama: {
    name: 'Ollama',
    symbol: '◌',
    description: 'Your own local model server',
  },
  custom: {
    name: 'Custom server',
    symbol: '⌘',
    description: 'OpenAI-compatible endpoint',
  },
}
