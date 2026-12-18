import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  type Filter,
  type FilterValue,
  generativeParameters,
} from 'weaviate-client';
import { StoreService } from '../store/store.service.js';
import type { ChunkProps } from '../weaviate/weaviate.service.js';
import { WeaviateService } from '../weaviate/weaviate.service.js';
import type { AskDto, SearchDto } from './search.dto.js';

export interface Passage {
  id: string;
  documentId: string;
  filename: string;
  title: string;
  page: number;
  chunkIndex: number;
  text: string;
  ocr: boolean;
  /** Hybrid/BM25 score (higher is better) or 1 - cosine distance for semantic. */
  score: number | null;
}

export interface SearchResponse {
  query: string;
  mode: SearchDto['mode'];
  passages: Passage[];
  tookMs: number;
}

export interface AskResponse extends SearchResponse {
  answer: string | null;
}

const RETURN_PROPS: (keyof ChunkProps)[] = [
  'text',
  'documentId',
  'filename',
  'title',
  'page',
  'chunkIndex',
  'ocr',
];

/**
 * The grouped task receives every retrieved passage (text + filename + page)
 * as context. The prompt pins the model to that context so answers stay
 * source-grounded and say so when the documents don't cover the question.
 */
function groundedPrompt(question: string): string {
  return [
    // Kept short and direct: small local models (1-2B) follow this far better
    // than a long rule list, which they tend to over-apply.
    'Answer the question using ONLY the document passages above.',
    'Reply in 1-3 sentences in the language of the question. Quote exact figures, names, designations and section numbers from the passages, then cite the source as (filename, p. N).',
    'Do not use outside knowledge. Only if none of the passages relate to the question, say: "The uploaded documents do not cover this."',
    '',
    `Question: ${question}`,
    'Answer:',
  ].join('\n');
}

/** The document filter for a search, or 'empty' when no document can match. */
export type ScopeFilter = { filters: FilterValue | undefined } | 'empty';

/**
 * Builds the document filter for a search.
 *
 * Archive state lives in SQLite, not on the chunks, so archiving needs no
 * re-indexing: normal search leaves the archived ids out, archive search is
 * limited to them. A `documentId` scope is combined with that, so asking one
 * document still respects the archive switch.
 */
export function scopeFilter(
  filter: Filter<ChunkProps>,
  dto: Pick<SearchDto, 'documentId' | 'archived'>,
  archivedIds: string[],
): ScopeFilter {
  const documentId = filter.byProperty('documentId');
  const isArchived = dto.documentId
    ? archivedIds.includes(dto.documentId)
    : false;

  if (dto.documentId) {
    return isArchived === Boolean(dto.archived)
      ? { filters: documentId.equal(dto.documentId) }
      : 'empty';
  }
  if (dto.archived) {
    return archivedIds.length
      ? { filters: documentId.containsAny(archivedIds) }
      : 'empty';
  }
  return {
    filters: archivedIds.length
      ? documentId.containsNone(archivedIds)
      : undefined,
  };
}

@Injectable()
export class RetrievalService {
  private readonly logger = new Logger(RetrievalService.name);

  constructor(
    private readonly weaviate: WeaviateService,
    private readonly store: StoreService,
  ) {}

  private scope(dto: SearchDto): ScopeFilter {
    return scopeFilter(
      this.weaviate.chunks().filter,
      dto,
      this.store.archivedIds(),
    );
  }

  async search(dto: SearchDto): Promise<SearchResponse> {
    const started = Date.now();
    const scope = this.scope(dto);
    if (scope === 'empty') {
      return { query: dto.query, mode: dto.mode, passages: [], tookMs: 0 };
    }
    const chunks = this.weaviate.chunks();
    const common = {
      limit: dto.limit,
      returnProperties: RETURN_PROPS,
      returnMetadata: ['score', 'distance'] as ('score' | 'distance')[],
      filters: scope.filters,
    };

    const res =
      dto.mode === 'keyword'
        ? await chunks.query.bm25(dto.query, common)
        : dto.mode === 'semantic'
          ? await chunks.query.nearText(dto.query, common)
          : await chunks.query.hybrid(dto.query, {
              ...common,
              alpha: dto.alpha,
              fusionType: 'RelativeScore',
            });

    return {
      query: dto.query,
      mode: dto.mode,
      passages: res.objects.map((o) => toPassage(o, dto.mode)),
      tookMs: Date.now() - started,
    };
  }

  /**
   * RAG: one Weaviate call does retrieval (hybrid/semantic/keyword) and hands
   * the passages to the generative-ollama module for a grounded answer.
   */
  async ask(dto: AskDto): Promise<AskResponse> {
    if (!dto.generate) {
      return { ...(await this.search(dto)), answer: null };
    }

    const started = Date.now();
    const scope = this.scope(dto);
    if (scope === 'empty') {
      return {
        query: dto.query,
        mode: dto.mode,
        passages: [],
        answer: 'No relevant passages were found in the uploaded documents.',
        tookMs: Date.now() - started,
      };
    }
    const chunks = this.weaviate.chunks();
    const generate = {
      groupedTask: groundedPrompt(dto.query),
      groupedProperties: ['text', 'filename', 'page'] as (keyof ChunkProps)[],
      // Deterministic output: same question + same passages -> same answer.
      // Also reduces small-model drift away from the source text.
      config: generativeParameters.ollama({ temperature: 0 }),
    };
    const common = {
      limit: dto.limit,
      returnProperties: RETURN_PROPS,
      returnMetadata: ['score', 'distance'] as ('score' | 'distance')[],
      filters: scope.filters,
    };

    try {
      const res =
        dto.mode === 'keyword'
          ? await chunks.generate.bm25(dto.query, generate, common)
          : dto.mode === 'semantic'
            ? await chunks.generate.nearText(dto.query, generate, common)
            : await chunks.generate.hybrid(dto.query, generate, {
                ...common,
                alpha: dto.alpha,
                fusionType: 'RelativeScore',
              });

      const passages = res.objects.map((o) => toPassage(o, dto.mode));
      return {
        query: dto.query,
        mode: dto.mode,
        passages,
        answer:
          passages.length === 0
            ? 'No relevant passages were found in the uploaded documents.'
            : (res.generative?.text ?? res.generated ?? null),
        tookMs: Date.now() - started,
      };
    } catch (err) {
      const message = (err as Error).message;
      this.logger.error(`Generation failed: ${message}`);
      throw new ServiceUnavailableException(
        `Answer generation failed (is Ollama running and the model pulled?). ${message}`,
      );
    }
  }
}

function toPassage(
  o: {
    uuid: string;
    properties: Partial<ChunkProps>;
    metadata?: { score?: number; distance?: number };
  },
  mode: SearchDto['mode'],
): Passage {
  const { score, distance } = o.metadata ?? {};
  return {
    id: o.uuid,
    documentId: o.properties.documentId ?? '',
    filename: o.properties.filename ?? '',
    title: o.properties.title ?? '',
    page: o.properties.page ?? 1,
    chunkIndex: o.properties.chunkIndex ?? 0,
    text: o.properties.text ?? '',
    ocr: o.properties.ocr ?? false,
    // Vector-only queries report score=0 and carry relevance in `distance`
    // (cosine distance), so convert that to a similarity instead.
    score:
      mode === 'semantic'
        ? distance !== undefined
          ? 1 - distance
          : null
        : (score ?? null),
  };
}
