// Builds the Express app. Dependencies (provider, logger, knowledge) are
// passed in, so tests can use a mocked model without any network access.

import express from 'express';
import helmet from 'helmet';
import { createCors } from './config/cors.js';
import { createErrorHandler, notFound } from './middleware/errorHandler.js';
import { createRequestContext } from './middleware/requestContext.js';
import { buildSystemPrompt, createCanary } from './prompts/systemPrompt.js';
import { createChatRoutes } from './routes/chatRoutes.js';
import { createHealthRoutes } from './routes/healthRoutes.js';
import { createTranscribeRoutes } from './routes/transcribeRoutes.js';
import { createReadFileRoutes } from './routes/readFileRoutes.js';
import { createLeakChecker } from './security/outputSecurity.js';
import { createChatService } from './services/chatService.js';
import { createClassificationService } from './services/classificationService.js';
import { createGroqProvider } from './services/groqService.js';
import { createKnowledgeService } from './services/knowledgeService.js';
import { createResponseValidationService } from './services/responseValidationService.js';
import { createGroqTranscriber } from './services/transcriptionService.js';
import { createFileReader } from './services/fileReaderService.js';
import { createTranslator, TRANSLATE_IN_SYSTEM_PROMPT, translateOutSystemPrompt } from './services/languageService.js';
import { createLogger } from './utils/logger.js';
import { IN_SCOPE_TOPICS } from './prompts/topics.js';

/**
 * @param {object} options
 * @param {object} options.config   from readConfig()
 * @param {object} [options.provider] answer model provider; defaults to Groq from config
 * @param {object} [options.guardProvider] classifier and reviewer provider; defaults to provider
 * @param {object} [options.translateProvider] Hindi and Gujarati translations; defaults to guardProvider
 * @param {object} [options.transcriber] speech to text; defaults to Groq Whisper from config
 * @param {object} [options.visionProvider] reads photos (POST /api/read-file); defaults to Groq from config
 * @param {object} [options.logger]
 * @param {object} [options.knowledge]
 * @param {number} [options.deadlineMs]
 */
export function createApp({ config, provider, guardProvider, translateProvider, transcriber, visionProvider, logger, knowledge, deadlineMs } = {}) {
  const log = logger ?? createLogger({ level: config.logLevel, secrets: [config.groq.apiKey] });
  // Answer model (GROQ_MODEL) and guard model for classification and review
  // (GROQ_GUARD_MODEL, defaulting to GROQ_MODEL). Clients can choose neither.
  const llm = provider ?? createGroqProvider(config.groq);
  const guard = guardProvider ?? provider ?? createGroqProvider({ ...config.groq, model: config.groq.guardModel });
  // Hindi and Gujarati in and out (GROQ_TRANSLATE_MODEL, defaulting to the guard model).
  const translateLlm = translateProvider ?? guardProvider ?? provider ?? createGroqProvider({ ...config.groq, model: config.groq.translateModel });
  const kb = knowledge ?? createKnowledgeService();

  const canary = createCanary();
  const systemPrompt = buildSystemPrompt(canary);
  const topicText = IN_SCOPE_TOPICS.map((t) => `- ${t}`).join('\n');
  const checkLeaks = createLeakChecker({
    canary,
    prompts: [systemPrompt.replace(topicText, ''), TRANSLATE_IN_SYSTEM_PROMPT, translateOutSystemPrompt('gu'), translateOutSystemPrompt('hi')],
    knowledgeText: kb.chunks.map((c) => c.text).join('\n'),
  });

  const chatService = createChatService({
    provider: llm,
    classifier: createClassificationService({ provider: guard }),
    knowledge: kb,
    validator: createResponseValidationService({ provider: guard, checkLeaks }),
    systemPrompt,
    translator: createTranslator({ provider: translateLlm }),
    checkLeaks,
    deadlineMs,
  });
  const isConfigured = () => provider !== undefined || Boolean(config.groq.apiKey && config.groq.model);
  // Speech to text (the app's microphone button) needs only the key: its model has a default.
  const speech = transcriber ?? createGroqTranscriber({ ...config.groq, model: config.groq.transcribeModel, hiGuModel: config.groq.transcribeHiGuModel });
  const isSpeechConfigured = () => transcriber !== undefined || Boolean(config.groq.apiKey && config.groq.transcribeModel);
  // Reading photos of bills and Carbon Chain results: a vision model, also with a default.
  const reader = createFileReader({ provider: visionProvider ?? createGroqProvider({ ...config.groq, model: config.groq.visionModel }) });
  const isReaderConfigured = () => visionProvider !== undefined || Boolean(config.groq.apiKey && config.groq.visionModel);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.set('query parser', 'simple');

  app.use(createRequestContext(log));
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(createCors(config.allowedOrigins));

  app.use('/health', createHealthRoutes());
  app.use('/api/chat', createChatRoutes({ rateLimit: config.rateLimit, chatService, isConfigured }));
  app.use('/api/transcribe', createTranscribeRoutes({ rateLimit: config.rateLimit, transcriber: speech, isConfigured: isSpeechConfigured }));
  app.use('/api/read-file', createReadFileRoutes({ rateLimit: config.rateLimit, reader, isConfigured: isReaderConfigured }));

  app.use(notFound);
  app.use(createErrorHandler(log));
  return app;
}
