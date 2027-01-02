# Actual CPU reference workload for inference-engineering evaluation

This is a real **evaluation workload**, not Baymax's generation model, a hardcoded course, or a measurement of a production serving engine. Baymax's model roles remain DeepSeek Pro/Flash. The initially generated Transformers lab could not load its proposed checkpoint in the cloud; this independently acquired tiny trained model now provides an inspectable CPU workload.

## Provenance and setup

- Runtime: Andrej Karpathy's MIT-licensed [llama2.c](https://github.com/karpathy/llama2.c/tree/350e04fe35433e6d2941dce5a1f53308f87058eb), commit 350e04fe35433e6d2941dce5a1f53308f87058eb. The [training and usage notes](https://github.com/karpathy/llama2.c/blob/350e04fe35433e6d2941dce5a1f53308f87058eb/doc/stories260K.md) identify the small trained TinyStories checkpoint and its matching 512-token tokenizer.
- Public model repository: [karpathy/tinyllamas](https://huggingface.co/karpathy/tinyllamas/tree/0bd21da7698eaf29a0d7de3992de8a46ef624add/stories260K), MIT; model SHA-256 b0a507e7ad0f626624f17112325e66691f9076d622e1d3274d103d00299f2696, tokenizer SHA-256 037cb335abb25d1fa9e8ecae30ed2a3a8ace9302862ebcdc05d51a6bbb10c312.
- Source run.c SHA-256 9c4f2d5c6ae01b71726d1cc37530d71e60bff0ec7cc012565f16a43c1ca658bd.
- CPU environment: x86-64, AMD EPYC 7763, one single-threaded reference C binary compiled with cc -O2 -std=gnu11 run.c -lm -o run. The source and weights are not copied into Baymax or sent to its authoring models.

The original executable ran successfully with the matching tokenizer, deterministic greedy sampling (temperature 0, seed 42), and generated coherent continuations. The original reported tok/s metric counts loop positions excluding the first iteration and includes prompt processing; it is not claimed as output-token throughput.

## Actual controlled observation

A separately instrumented copy of the pinned source retained the same forward pass and sampling. It capped emitted generated tokens at 32, counted actual prompt tokens including BOS and emitted tokens excluding the stop delimiter, timed the generation function using CLOCK_MONOTONIC, and measured first internal generated-token availability. One initial run warmed the same loaded model; three alternating short and long prompts then ran in the same process. The run loop reinitializes position and overwrites relevant cache positions; no separate serving or network layer was involved.

| Run | Actual prompt tokens (including BOS) | Actual emitted tokens | Generation function ms | First internal token ms |
|---|---:|---:|---:|---:|
| warmup | 5 | 32 | 8.969 | 1.482 |
| short 1 | 5 | 32 | 11.958 | 0.984 |
| long 1 | 104 | 32 | 47.903 | 31.694 |
| short 2 | 5 | 32 | 11.373 | 1.612 |
| long 2 | 104 | 32 | 51.631 | 40.615 |
| short 3 | 5 | 32 | 13.059 | 1.438 |
| long 3 | 104 | 32 | 54.887 | 42.045 |

Short medians: loop 11.958 ms, first internal token 1.438 ms. Long medians: loop 51.631 ms, first internal token 40.615 ms. All runs emitted the same 32 tokens. The longer input took longer in these particular observations; this is not a universal speed or latency guarantee. The measurements include internal tokenization and generation-loop work (including stdout writes), exclude model loading/process startup, and are **not** client TTFT, end-to-end latency, independent prefill throughput, or a GPU/production benchmark. Report the observed counts, settings, hardware and timing boundaries rather than interpreting legacy tok/s as output-only performance.

This actual reference gives a learner a runnable, small trained-model workload and a distinction between real execution and illustrative tensor calculations. A model-eligible authored lesson still requires independent instructional and safe lab review; the workload alone does not establish a completed week or learner mastery.
