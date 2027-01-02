import type {
  CurriculumRevision,
  CurriculumStudyDay,
  CurriculumLearningUnit,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import type { SessionSearchFocus } from "@baymax/contracts/knowledge-opportunities/session-research";

type RouteKind =
  "foundations" | "documentation" | "repository" | "x-discussion";
type SearchRoute = {
  question: string;
  publicQuery?: string;
  searchFocus?: SessionSearchFocus;
};
type RouteSpec = {
  question: string;
  query: string;
  intent: readonly string[];
  preferredSources?: readonly string[];
  avoidLeads?: readonly string[];
};
type Family = {
  signals: readonly RegExp[];
  subjects: readonly string[];
  routes: Record<Exclude<RouteKind, "x-discussion">, RouteSpec>;
};

// These are search vocabulary, not teaching assertions. They help queries call
// the mechanisms and observables by their public technical names rather than
// asking a search engine to interpret private curriculum milestone labels.
const families: readonly Family[] = [
  {
    signals: [
      /\b(?:install|set up|setup|configure) (?:a |the |local |lightweight )?(?:runtime|Ollama|transformers)\b/i,
      /\bload (?:a |the |small |trained |pretrained )*(?:model|checkpoint)\b/i,
      /\b(?:runtime imports|installation blocker|trained checkpoint loading)\b/i,
    ],
    subjects: [
      "Ollama",
      "transformers",
      "Hugging Face",
      "llama.cpp",
      "local model",
      "trained checkpoint",
      "model loading",
      "runtime",
    ],
    routes: {
      foundations: {
        question:
          "What is needed to install a laptop-friendly local inference runtime and load a real pretrained language model, rather than initialize random weights?",
        query: "Ollama local model installation quickstart",
        intent: [
          "install",
          "download",
          "get started",
          "local model",
          "load",
          "pretrained",
          "checkpoint",
          "ollama run",
          "from_pretrained",
        ],
        preferredSources: [
          "Ollama official quickstart",
          "quickstart.mdx",
          "Ollama quickstart",
          "Transformers text generation",
          "llm_tutorial.md",
        ],
        avoidLeads: [
          "tokenizer pipeline",
          "tokenization algorithm",
          "KV cache",
          "quantization benchmark",
          "cloud models",
        ],
      },
      documentation: {
        question:
          "Which runtime installation and model loading steps can a learner follow locally, including selecting a small trained checkpoint and diagnosing an access blocker?",
        query:
          "Hugging Face transformers installation AutoModelForCausalLM from_pretrained quickstart",
        intent: [
          "install",
          "download",
          "get started",
          "from_pretrained",
          "AutoModelForCausalLM",
          "AutoTokenizer",
          "load",
          "local model",
          "checkpoint",
        ],
        preferredSources: [
          "Transformers text generation",
          "llm_tutorial.md",
          "Ollama official quickstart",
          "quickstart.mdx",
          "installation",
        ],
        avoidLeads: [
          "tokenizer pipeline",
          "tokenization algorithm",
          "KV cache",
          "quantization benchmark",
          "cloud models",
        ],
      },
      repository: {
        question:
          "Which public local model runtime or example shows an actual installation and pretrained model loading workflow?",
        query: "Ollama local model runtime install",
        intent: [
          "quickstart",
          "install",
          "download",
          "local model",
          "ollama run",
          "from_pretrained",
          "get started",
          "load",
        ],
        preferredSources: [
          "Ollama official quickstart",
          "quickstart.mdx",
          "Ollama quickstart",
          "Transformers text generation",
          "llm_tutorial.md",
        ],
        avoidLeads: [
          "tokenizer pipeline",
          "tokenization algorithm",
          "KV cache",
          "quantization benchmark",
          "cloud models",
        ],
      },
    },
  },
  {
    signals: [
      /\breal.model\b/i,
      /\b(?:baseline|wall.clock|benchmark|throughput|latency)\b/i,
      /\b(?:environment and measurement|generated token count)\b/i,
    ],
    subjects: [
      "LLM",
      "language model",
      "inference",
      "autoregressive",
      "Ollama",
      "llama.cpp",
      "vLLM",
      "Hugging Face",
      "transformers",
    ],
    routes: {
      foundations: {
        question:
          "How does autoregressive language model inference generate one token at a time, and what does a measured real-model baseline establish?",
        query: "LLM inference latency throughput benchmark",
        preferredSources: [
          "glossary",
          "autoregressive",
          "language modeling",
          "cache explanation",
          "text generation",
          "benchmark",
        ],
        avoidLeads: [
          "speculative decoding",
          "block diffusion",
          "quantization",
          "continuous batching",
        ],
        intent: [
          "autoregressive",
          "one token at a time",
          "next token",
          "trained model",
          "token generation",
          "inference latency",
          "throughput",
          "benchmark",
          "latency",
          "tokens per second",
        ],
      },
      documentation: {
        question:
          "Which local language-model runtime fields report prompt and generated token counts, evaluation durations, latency and tokens per second?",
        query: "Ollama API generate documentation",
        preferredSources: [
          "Ollama API",
          "api.md",
          "benchmark CLI",
          "benchmarking",
          "metrics",
          "Ollama quickstart",
        ],
        avoidLeads: ["API cost", "marketing", "brand affinity"],
        intent: [
          "eval_count",
          "eval_duration",
          "prompt_eval_count",
          "prompt_eval_duration",
          "token count",
          "tokens per second",
          "generation duration",
          "generate",
          "wall-clock",
          "latency",
          "benchmark",
        ],
      },
      repository: {
        question:
          "Which public runnable implementation measures output tokens and wall-clock time for a real local language model inference run?",
        query: "llm inference benchmark",
        preferredSources: [
          "llama.cpp",
          "llama-bench",
          "Ollama",
          "vLLM",
          "benchmark",
        ],
        avoidLeads: ["speculative decoding", "block diffusion"],
        intent: [
          "benchmark",
          "throughput",
          "tokens per second",
          "latency",
          "measurement",
          "llama-bench",
          "generation",
          "local inference",
        ],
      },
    },
  },
  {
    signals: [
      /\btokeniz\w*/i,
      /\btoken ids?\b/i,
      /\b(?:token boundaries|sequence length|encode and decode)\b/i,
    ],
    subjects: [
      "tokenizer",
      "tokenizers",
      "tokenization",
      "tokenisation",
      "token IDs",
      "token id",
      "encoding",
      "decoding",
    ],
    routes: {
      foundations: {
        question:
          "How do tokenizers map text into token IDs and sequence lengths, and how can token boundaries differ from characters or words?",
        query:
          "language model tokenizer token IDs encode decode subword sequence length",
        preferredSources: [
          "tokenizer",
          "tokenizers",
          "fast_tokenizers",
          "tokenizers pipeline",
          "normalizers",
          "tokenization",
          "pretokenization",
        ],
        avoidLeads: [
          "KV cache",
          "attention mask",
          "model configuration",
          "inference optimization",
        ],
        intent: [
          "token IDs",
          "token id",
          "token boundaries",
          "subword",
          "sequence length",
          "encode",
          "decode",
          "pre-tokenization",
        ],
      },
      documentation: {
        question:
          "Which tokenizer encode/decode APIs return token IDs and token boundaries for a concrete string without assuming normalization?",
        query:
          "Hugging Face tokenizers encode decode input_ids tokens offsets documentation",
        preferredSources: [
          "tokenizer",
          "tokenizers",
          "fast_tokenizers",
          "tokenizers pipeline",
          "normalizers",
          "tokenization",
          "pretokenization",
        ],
        avoidLeads: [
          "KV cache",
          "attention mask",
          "model configuration",
          "inference optimization",
        ],
        intent: [
          "encode",
          "decode",
          "input_ids",
          "token IDs",
          "offsets",
          "token boundaries",
          "normalization",
          "sequence length",
        ],
      },
      repository: {
        question:
          "Which public tokenizer implementation lets a learner inspect actual encode/decode results and token IDs?",
        query: "tokenizer encode decode tokens",
        preferredSources: [
          "tokenizer",
          "tokenizers",
          "fast_tokenizers",
          "tokenizers pipeline",
          "normalizers",
          "tokenization",
          "pretokenization",
        ],
        avoidLeads: [
          "KV cache",
          "attention mask",
          "model configuration",
          "inference optimization",
        ],
        intent: [
          "encode",
          "decode",
          "tokenizer",
          "tokenizers",
          "token IDs",
          "tokenization",
          "offsets",
        ],
      },
    },
  },
  {
    signals: [
      /\btensor shapes?\b/i,
      /\bmatrix.vector|matrix.matrix\b/i,
      /\b(?:datatype|dtype|dimensions|tensor device)\b/i,
    ],
    subjects: [
      "tensor",
      "tensors",
      "matrix",
      "matrices",
      "PyTorch",
      "NumPy",
      "vector",
      "linear algebra",
    ],
    routes: {
      foundations: {
        question:
          "How do tensor dimensions, data types and matrix multiplication determine input and output shapes?",
        query:
          "tensor shape dtype matrix vector multiplication input output dimensions explained",
        intent: [
          "shape",
          "dimensions",
          "dtype",
          "datatype",
          "matrix vector",
          "matrix multiplication",
          "dot product",
          "output shape",
        ],
      },
      documentation: {
        question:
          "How do PyTorch tensor shape dtype device attributes and small matrix multiplication APIs expose real dimensions and values?",
        query:
          "PyTorch tensor tutorial shape dtype device matmul matrix vector dimensions",
        intent: [
          "tensor.shape",
          "tensor.dtype",
          "tensor.device",
          "shape",
          "datatype",
          "dtype",
          "matmul",
          "matrix multiplication",
          "dimensions",
        ],
      },
      repository: {
        question:
          "Which small reference implementation demonstrates and checks matrix/vector operations with fixed tensor dimensions?",
        query: "pytorch tensor matrix multiplication tutorial",
        intent: [
          "tensor",
          "matrix multiplication",
          "matmul",
          "linear algebra",
          "tutorial",
          "shape",
        ],
      },
    },
  },
  {
    signals: [
      /\bembedding lookup\b/i,
      /\b(?:hidden.to.logit|hidden vectors?|hidden states?)\b/i,
      /\bembedding\w*\b/i,
    ],
    subjects: [
      "embedding",
      "embeddings",
      "logits",
      "language model",
      "transformer",
      "token IDs",
      "embedding lookup",
      "PyTorch",
      "Hugging Face",
    ],
    routes: {
      foundations: {
        question:
          "How do token IDs select embedding vectors, and how does a hidden-state projection produce next-token logits?",
        query:
          "transformer token embedding lookup hidden states vocabulary logits output projection",
        intent: [
          "embedding lookup",
          "embedding vector",
          "token ID",
          "hidden state",
          "hidden states",
          "logits",
          "output projection",
          "vocabulary",
        ],
      },
      documentation: {
        question:
          "Which embedding and linear projection APIs show exact token-index inputs, vector dimensions and logits output?",
        query:
          "PyTorch nn.Embedding token IDs nn.Linear vocabulary logits tensor shapes",
        intent: [
          "embedding",
          "embedding lookup",
          "nn.Embedding",
          "nn.Linear",
          "linear projection",
          "logits",
          "vocabulary",
          "shape",
        ],
      },
      repository: {
        question:
          "Which minimal language model implementation shows embedding lookup and a vocabulary logits projection?",
        query: "minimal transformer embedding logits",
        intent: [
          "embedding",
          "logits",
          "projection",
          "transformer",
          "language model",
          "decoder",
        ],
      },
    },
  },
  {
    signals: [
      /\bsoftmax\b/i,
      /\bnext.token selection\b/i,
      /\b(?:raw logits|probabilities|sampling rule)\b/i,
    ],
    subjects: [
      "softmax",
      "logits",
      "logit",
      "language model",
      "next-token",
      "token selection",
      "sampling",
      "transformers",
      "PyTorch",
    ],
    routes: {
      foundations: {
        question:
          "How does softmax transform raw logits into probabilities, and why do greedy selection and sampling differ?",
        query:
          "language model logits softmax probabilities greedy decoding sampling next token",
        intent: [
          "softmax",
          "probability",
          "probabilities",
          "raw logits",
          "greedy",
          "sampling",
          "argmax",
          "next token",
        ],
      },
      documentation: {
        question:
          "Which API or model documentation distinguishes raw logits, softmax probabilities and generation sampling rules?",
        query:
          "Hugging Face transformers generation logits softmax greedy sampling documentation",
        intent: [
          "logits",
          "softmax",
          "greedy",
          "sampling",
          "argmax",
          "probabilities",
          "generation strategies",
        ],
      },
      repository: {
        question:
          "Which small reproducible example computes softmax and selects the next token from a fixed logit vector?",
        query: "softmax logits sampling next token example",
        intent: [
          "softmax",
          "logits",
          "greedy",
          "sampling",
          "argmax",
          "next token",
        ],
      },
    },
  },
  {
    signals: [
      /\battention mechanism\b/i,
      /\b(?:query key value|QKV|scaled dot.product|attention weights)\b/i,
      /\battention\b/i,
    ],
    subjects: [
      "attention",
      "transformer",
      "query key value",
      "QKV",
      "scaled dot product",
      "PyTorch",
      "Hugging Face",
    ],
    routes: {
      foundations: {
        question:
          "How do query, key and value matrices and their shapes produce an attention weighted combination in a small numerical example?",
        query:
          "scaled dot product attention Q K V softmax numerical example tensor shapes",
        intent: [
          "query",
          "key",
          "value",
          "QKV",
          "dot product",
          "attention weights",
          "softmax",
          "weighted sum",
          "shapes",
        ],
      },
      documentation: {
        question:
          "Which attention reference exposes query/key/value inputs, mask semantics, scaling, and output shape?",
        query:
          "PyTorch scaled_dot_product_attention query key value mask output shape documentation",
        intent: [
          "scaled_dot_product_attention",
          "query",
          "key",
          "value",
          "mask",
          "output shape",
          "softmax",
          "scale",
        ],
      },
      repository: {
        question:
          "Which minimal attention implementation illustrates numerical shape and correctness checks on explicit Q/K/V tensors?",
        query: "minimal scaled dot product attention implementation",
        intent: [
          "attention",
          "scaled dot product",
          "query",
          "key",
          "value",
          "QKV",
          "tensor",
          "softmax",
        ],
      },
    },
  },
  {
    signals: [
      /\b(?:decoder block|transformer block|residual|layer norm|feed.forward)\b/i,
      /\bdecoder\b/i,
    ],
    subjects: [
      "transformer",
      "decoder",
      "attention",
      "feed forward",
      "residual",
      "layer norm",
      "language model",
    ],
    routes: {
      foundations: {
        question:
          "How do attention, residual connections, normalization and the feed-forward network fit together in a decoder block?",
        query:
          "transformer decoder block attention residual normalization feed forward architecture",
        intent: [
          "decoder block",
          "residual",
          "layer norm",
          "normalization",
          "feed forward",
          "attention",
          "MLP",
        ],
      },
      documentation: {
        question:
          "Which small decoder-model reference shows the exact order of attention, residuals, normalization and feed-forward operations?",
        query:
          "transformer decoder layer implementation attention residual layernorm MLP documentation",
        intent: [
          "decoder layer",
          "residual",
          "layernorm",
          "layer norm",
          "attention",
          "feed forward",
          "MLP",
        ],
      },
      repository: {
        question:
          "Which minimal decoder block implementation is useful for tracing fixed inputs through the component operations?",
        query: "minimal transformer decoder block",
        intent: [
          "decoder",
          "transformer",
          "attention",
          "residual",
          "layer norm",
          "MLP",
        ],
      },
    },
  },
  {
    signals: [
      /\b(?:KV cache|key.value cache|continuous batching|speculative decoding|quantization|roofline|prefill)\b/i,
    ],
    subjects: [
      "LLM",
      "inference",
      "serving",
      "vLLM",
      "transformers",
      "KV cache",
      "llama.cpp",
      "GPU",
    ],
    routes: {
      foundations: {
        question:
          "What inference-serving bottleneck does the selected cache, scheduling or precision technique address, and what conditions matter?",
        query:
          "LLM inference serving prefill decode KV cache batching memory bandwidth throughput",
        intent: [
          "prefill",
          "decode",
          "KV cache",
          "batching",
          "quantization",
          "memory bandwidth",
          "throughput",
          "latency",
        ],
      },
      documentation: {
        question:
          "Which serving-engine documentation exposes the actual cache, scheduling, precision and metric behavior?",
        query:
          "vLLM inference serving KV cache scheduler prefill decode benchmark documentation",
        intent: [
          "KV cache",
          "scheduler",
          "prefill",
          "decode",
          "benchmark",
          "throughput",
          "batch",
          "quantization",
        ],
      },
      repository: {
        question:
          "Which public serving-engine implementation can help inspect and measure the selected optimization?",
        query: "llm inference serving vllm",
        intent: [
          "inference",
          "serving",
          "vLLM",
          "cache",
          "scheduler",
          "benchmark",
          "batching",
        ],
      },
    },
  },
  {
    signals: [
      /\b(?:numerical path integration|observed run versus deterministic|trace connecting)\b/i,
      /\bintegration\b/i,
    ],
    subjects: [
      "language model",
      "LLM",
      "transformer",
      "token IDs",
      "embedding",
      "logits",
      "autoregressive",
    ],
    routes: {
      foundations: {
        question:
          "How do token IDs, embeddings, hidden representations and logits connect to autoregressive next-token generation?",
        query:
          "transformer inference token IDs embeddings hidden states logits autoregressive generation",
        intent: [
          "token IDs",
          "embedding",
          "hidden state",
          "logits",
          "next token",
          "autoregressive",
          "generation",
        ],
      },
      documentation: {
        question:
          "Which language-model reference exposes input IDs, hidden states and output logits so the actual computation can be traced?",
        query:
          "Hugging Face transformers input_ids hidden_states logits model outputs generate",
        intent: [
          "input_ids",
          "hidden_states",
          "logits",
          "model output",
          "generate",
          "embedding",
        ],
      },
      repository: {
        question:
          "Which minimal language-model implementation lets a learner trace a fixed token input from embedding to logits?",
        query: "minimal language model token embedding logits",
        intent: [
          "token",
          "embedding",
          "logits",
          "transformer",
          "language model",
        ],
      },
    },
  },
];

const generic = new Set([
  "a",
  "an",
  "and",
  "or",
  "the",
  "of",
  "in",
  "to",
  "for",
  "with",
  "from",
  "on",
  "how",
  "what",
  "why",
  "when",
  "does",
  "can",
  "could",
  "should",
  "learn",
  "understand",
  "explain",
  "example",
  "examples",
  "guide",
  "technical",
  "official",
  "documentation",
  "tutorial",
  "implementation",
  "real",
  "baseline",
  "environment",
  "measurement",
  "record",
  "run",
  "day",
  "using",
  "use",
  "practice",
  "check",
  "observe",
  "observed",
  "small",
  "new",
  "result",
  "results",
  "actual",
  "clearly",
  "concept",
  "concepts",
  "mechanism",
  "mechanisms",
  "model",
  "models",
  "system",
  "systems",
  "data",
]);
function terms(text: string) {
  return [
    ...new Set(
      text
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}._+-]{2,}/gu) ?? [],
    ),
  ].filter((t) => !generic.has(t));
}
function exactPhrase(text: string, phrase: string) {
  const clean = (v: string) =>
    " " +
    v
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim() +
    " ";
  return clean(text).includes(clean(phrase));
}
function publicWords(text: string) {
  // Do not put raw addresses, source paths, passwords or private URLs into
  // automatically proposed queries; the owner still approves the exact phrase.
  if (
    /(?:https?:\/\/|[\w.-]+@[\w.-]+|(?:password|api[_ -]?key|secret|credential|bearer)\s*[=:]|(?:[A-Za-z]:)?[\\/](?:home|users|tmp|private)[\\/])/i.test(
      text,
    )
  )
    return undefined;
  const compact = text.replace(/[\r\n\t]+/g, " ").trim();
  return compact.length > 0 && compact.length <= 250 ? compact : undefined;
}
const fitKind: Record<RouteKind, readonly string[]> = {
  foundations: ["official-docs", "course", "engineering-blog"],
  documentation: ["official-docs", "course"],
  repository: ["repository", "official-docs"],
  "x-discussion": ["practitioner-discussion", "engineering-blog"],
};
function relevantExpertQuery(
  revision: CurriculumRevision,
  localText: string,
  kind: RouteKind,
) {
  const current = new Set(terms(localText));
  const ranked = (revision.draft.subjectExpert?.researchLeads ?? [])
    .filter((l) => fitKind[kind].includes(l.sourceKind))
    .map((lead, index) => {
      const queryOverlap = terms(lead.query).filter((t) =>
        current.has(t),
      ).length;
      const rationaleOverlap = terms(lead.rationale).filter((t) =>
        current.has(t),
      ).length;
      return {
        lead,
        index,
        score: queryOverlap * 3 + rationaleOverlap,
        queryOverlap,
      };
    })
    .filter((x) => x.queryOverlap > 0 && x.score >= 4)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return ranked[0] ? publicWords(ranked[0].lead.query) : undefined;
}
function selectedFamily(
  revision: CurriculumRevision,
  day: CurriculumStudyDay,
  objective: ObjectivePlan,
  unit?: CurriculumLearningUnit,
) {
  if (
    !/\b(?:inference engineering|LLM inference|language model|transformer|model execution)\b/i.test(
      revision.draft.request.goal +
        " " +
        day.promise +
        " " +
        day.concepts.join(" "),
    )
  )
    return undefined;
  const title = unit?.title ?? day.concepts.join(" ");
  const context = unit
    ? [
        unit.title,
        unit.purpose,
        unit.criterion.description,
        unit.successCondition,
      ].join(" ")
    : day.promise +
      " " +
      day.completionCriterion +
      " " +
      objective.facets
        .filter((f) => objective.sessionFacetIds.includes(f.id))
        .flatMap((f) =>
          f.criteria.map((c) =>
            [c.subject, c.object ?? "", c.requirement, ...c.conditions].join(
              " ",
            ),
          ),
        )
        .join(" ");
  return families
    .map((family, index) => ({
      family,
      index,
      // A practice unit can mention supporting concepts (e.g. tokenizer
      // access during setup). Its explicit title identifies the primary need;
      // supporting criteria only resolve ties, not replace it.
      titleMatches: family.signals.filter((p) => p.test(title)).length,
      score: family.signals.reduce(
        (n, p) => n + (p.test(title) ? 6 : 0) + (p.test(context) ? 2 : 0),
        0,
      ),
    }))
    .filter((x) => x.score > 0)
    .sort(
      (a, b) =>
        (unit ? Number(b.titleMatches > 0) - Number(a.titleMatches > 0) : 0) ||
        b.score - a.score ||
        a.index - b.index,
    )[0]?.family;
}
function focus(
  subject: readonly string[],
  intent: readonly string[],
  preferred?: readonly string[],
  avoid?: readonly string[],
): SessionSearchFocus {
  return {
    subjectTerms: [...new Set(subject)].slice(0, 16),
    intentTerms: [...new Set(intent)].slice(0, 16),
    ...(preferred?.length
      ? { preferredSourceTerms: [...new Set(preferred)].slice(0, 16) }
      : {}),
    ...(avoid?.length
      ? { avoidLeadTerms: [...new Set(avoid)].slice(0, 16) }
      : {}),
  };
}
/** The selected environment is owner-bound context, not a new public query.
 * Use exact tool/artifact identifiers only for operational units that depend
 * on the selected workload; conceptual units retain their own evidence needs. */
function withSelectedWorkload(
  revision: CurriculumRevision,
  localText: string,
  kind: RouteKind,
  base: SessionSearchFocus,
): SessionSearchFocus {
  const selection = revision.draft.learningEnvironment?.selection;
  if (!selection || kind === "x-discussion") return base;
  const setup = /\b(?:install\w*|load\w*|checkpoint|setup|set up)\b/i.test(
    localText,
  );
  const measurement =
    /\b(?:runtime|baseline|wall.clock|elapsed|throughput|latency|real generation|warmed|measurement)\b/i.test(
      localText,
    );
  const actualTokenizer =
    /\b(?:existing tokenizer|matching tokenizer|model.s tokenizer|tokenizer on|tokenizer loads)\b/i.test(
      localText,
    );
  if (!setup && !measurement && !actualTokenizer) return base;
  const nonIdentifiers = new Set([
    ...generic,
    "pinned",
    "commit",
    "matching",
    "checkpoint",
    "trained",
    "pretrained",
    "artifact",
    "version",
    "runtime",
    "local",
    "cpu",
    "gpu",
    "ready",
  ]);
  const identities = [
    selection.tool,
    selection.artifactId,
    selection.artifactVersion ?? "",
  ]
    .flatMap(
      (v) => v.match(/[\p{L}\p{N}._-]{3,}(?:\/[\p{L}\p{N}._-]{2,})?/gu) ?? [],
    )
    .filter((v) => v.length <= 80 && !nonIdentifiers.has(v.toLowerCase()));
  const unique = (values: readonly string[]) => [
    ...new Map(values.map((v) => [v.toLowerCase(), v])).values(),
  ];
  const selectedWorkloadTerms = unique(identities).slice(0, 16);
  if (!selectedWorkloadTerms.length) return base;
  const operationalIntent = setup
    ? [
        "compile",
        "build",
        "install",
        "download",
        "trained model",
        "checkpoint",
        "matching tokenizer",
        "load",
        "local model",
        "from_pretrained",
        "run",
      ]
    : actualTokenizer && !measurement
      ? [
          "tokenizer",
          "encode",
          "decode",
          "token IDs",
          "token count",
          "vocabulary",
        ]
      : [
          "elapsed",
          "wall-clock",
          "generation loop",
          "generated tokens",
          "prompt tokens",
          "token count",
          "tokens per second",
          "tok/s",
          "tokens/s",
          "throughput",
          "milliseconds",
          "time in ms",
          "benchmark",
          "timing",
          "autoregressive",
          "generation",
        ];
  return {
    ...base,
    selectedWorkloadTerms,
    intentTerms: unique([...operationalIntent, ...base.intentTerms]).slice(
      0,
      16,
    ),
  };
}

export function curriculumResearchRoute(
  revision: CurriculumRevision,
  day: CurriculumStudyDay,
  objective: ObjectivePlan,
  kind: RouteKind,
  unit?: CurriculumLearningUnit,
): SearchRoute {
  const actual = unit
    ? unit.criterion.description
    : objective.facets
        .filter((f) => objective.sessionFacetIds.includes(f.id))
        .flatMap((f) => f.criteria.map((c) => c.requirement))
        .join(" ");
  const scoped = unit
    ? [unit.title, unit.purpose, unit.successCondition].join(" ")
    : objective.facets
        .filter((f) => objective.sessionFacetIds.includes(f.id))
        .flatMap((f) =>
          f.criteria.map((c) =>
            [c.subject, c.object ?? "", ...c.conditions].join(" "),
          ),
        )
        .join(" ");
  const localText =
    (unit?.title ?? day.concepts.join(" ")) +
    " " +
    (unit?.purpose ?? day.promise) +
    " " +
    actual +
    " " +
    scoped;
  const family = selectedFamily(revision, day, objective, unit);
  if (family) {
    if (kind === "x-discussion") {
      const foundational = family.routes.foundations;
      return {
        question: "Practitioner discussion: " + foundational.question,
        publicQuery: "site:x.com " + foundational.query,
        searchFocus: focus(
          family.subjects,
          foundational.intent,
          foundational.preferredSources,
          foundational.avoidLeads,
        ),
      };
    }
    const route = family.routes[kind];
    // Existing expert suggestions can add a precise phrase when it is already
    // anchored to this family. Never exchange a targeted route for a broad lead.
    const advice = relevantExpertQuery(revision, localText, kind);
    const adviceIntent = advice
      ? route.intent.filter((term) => exactPhrase(advice, term))
      : [];
    // Reuse an existing expert-proposed query when it names multiple actual
    // mechanisms for this family; weak vague advice remains local context.
    const preciseExpert =
      kind === "foundations" && advice && adviceIntent.length >= 2
        ? advice
        : undefined;
    const unmasked =
      /\b(?:unmasked|without (?:a )?mask|no mask|non.causal)\b/i.test(
        localText,
      ) && family.subjects.includes("QKV");
    const intent = [
      ...route.intent.filter((term) => !unmasked || term !== "mask"),
      ...adviceIntent.filter((term) => !unmasked || term !== "mask"),
      ...(unmasked ? ["unmasked", "without mask", "is_causal false"] : []),
    ];
    return {
      question: unmasked
        ? "For the explicitly unmasked case: " + route.question
        : route.question,
      publicQuery: unmasked
        ? "unmasked " +
          route.query
            .replace(/\bmask\b/gi, "")
            .replace(/\s+/g, " ")
            .trim()
        : (preciseExpert ?? route.query),
      searchFocus: withSelectedWorkload(
        revision,
        localText,
        kind,
        focus(
          family.subjects,
          intent,
          route.preferredSources,
          route.avoidLeads,
        ),
      ),
    };
  }
  const expert = relevantExpertQuery(revision, localText, kind);
  const concepts = terms(unit?.title ?? day.concepts.join(" ")).slice(0, 8);
  const specific = terms(actual || day.completionCriterion)
    .filter((t) => !concepts.includes(t))
    .slice(0, 6);
  const subject = concepts.length ? concepts : terms(expert ?? "").slice(0, 6);
  const intent = [
    ...new Set([
      ...specific,
      ...terms(expert ?? "").filter((t) => !subject.includes(t)),
    ]),
  ].slice(0, 10);
  const proposed =
    expert ??
    (publicWords(unit?.title ?? day.concepts.join(" "))
      ? publicWords(subject.join(" "))
      : undefined);
  const query = proposed
    ? kind === "x-discussion"
      ? "site:x.com " + proposed
      : proposed
    : undefined;
  const question = (actual || day.completionCriterion || day.promise).slice(
    0,
    280,
  );
  return {
    question,
    ...(query ? { publicQuery: query } : {}),
    ...(subject.length && intent.length
      ? {
          searchFocus: withSelectedWorkload(
            revision,
            localText,
            kind,
            focus(subject, intent),
          ),
        }
      : {}),
  };
}
