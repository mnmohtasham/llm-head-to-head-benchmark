# Model Duel

Model Duel benchmarks local AI models on two or more machines that run
[Unsloth Studio](https://unsloth.ai/docs/new/studio), [LM Studio](https://lmstudio.ai),
[Ollama](https://ollama.com) or any OpenAI-compatible server, such as llama.cpp's llama-server,
vLLM or SGLang. A browser app talks to the server on every machine through its API, runs the same
workload on each, and compares the results.

Model Duel is free and open source under the [MIT license](LICENSE). Run it on any computer on
your network, with Docker or Node.js, and open it in a browser.

**Status: phase 22 of [ROADMAP.md](ROADMAP.md).** The app registers machines, probes what each one
supports, loads models, and races a text prompt on several machines at once, side by side, over
several rounds, with medians, spread and an honest tie when the difference is within noise. It
has prompt presets up to 32K tokens, cold or warm prefill, full sampling control, and a pre-flight
check that stops races that would not be fair. Every machine's GPU, power, CPU, RAM and
temperature show live, and every run gets its energy. A finished race reads as a scoreboard with
charts and its full setup, exports as JSON, CSV or Markdown, and can be judged in a blind vote.
Speech-to-text races the same way, with real-time factor and word error rate, and so does image
generation, with a live step timeline and the images side by side. Throughput mode measures how
many tokens a machine delivers with several requests at once. Every race is kept as a JSON result file in a documented format, ready
to share. Models from OpenAI, Anthropic and Google Gemini can join text races as references, picked
from each provider's own model list. The **Results** tab puts every machine's run from every race in
one table to filter, sort and download, compares any runs side by side, follows a machine's numbers
over time, and sends a run to a public results service when you ask. The **Suites** tab queues a
matrix of races, prompts by thinking settings by Max tokens, and runs it unattended.
[PLAN.md](PLAN.md) is the full specification.

## Requirements

- Docker, or Node.js 22.23.2 or newer with npm 10. Node 22.23.2 is the first Node 22 release with
  the fixes of its September 2026 security release.
- Unsloth Studio, desktop app or `unsloth studio`, on every machine you want to benchmark.
- For the browser tests: Google Chrome, or run `npx playwright install chromium` once.

## Quick start

With Docker, on Linux, macOS or Windows (details in [Run it with Docker](#run-it-with-docker)):

```bash
git clone https://github.com/mnmohtasham/llm-head-to-head-benchmark.git llm-h2h
cd llm-h2h
docker compose up -d --build
```

With Node.js:

```bash
npm ci
npm run build && npm start    # the production build, the one to use for measurements
```

Both serve the app at http://localhost:3000. Then [connect your machines](#connect-your-machines).
After `npm run build`, restart a running `npm start`: it keeps the routes it started with, and the
page warns when they no longer match. `npm run smoke` checks that a running app is healthy.

## Run it with Docker

Nothing to install but Docker: Docker Desktop on Windows or macOS, or Docker Engine with the
Compose plugin on Linux.

```bash
git clone https://github.com/mnmohtasham/llm-head-to-head-benchmark.git llm-h2h
cd llm-h2h
docker compose up -d --build
```

Open http://localhost:3000. The container is called `llm-h2h`: `docker compose logs -f` shows its
log, `docker compose down` stops it. To update, `git pull`, then `docker compose up -d --build`
again.

- **Settings.** Every one is in the `environment` section of
  [docker-compose.yml](docker-compose.yml), with what it does. Change it, then run
  `docker compose up -d`.
- **Your data** (machines, API keys, races, results, the signing key) is in the Docker volume
  `llm-h2h-data`. It survives `docker compose down` and rebuilds; `docker compose down -v`
  deletes it. To copy it out: `docker compose cp llm-h2h:/app/data ./llm-h2h-backup`.
- **Machines on other computers**: add them by IP address, as always. Names ending in `.local`
  usually do not resolve inside a container, so use the IP address.
- **Unsloth or LM Studio on the same computer as Docker**: use `host.docker.internal` instead of
  `127.0.0.1`, for example `host.docker.internal:8888`. Inside the container, `127.0.0.1` is the
  container itself. The server must listen on the network, not only on this computer: turn on
  Unsloth's LAN access, or LM Studio's **Serve on Local Network**. On Linux with a firewall such as
  ufw, its port must also be open to Docker's network, as it already is for other computers.
- **A password**: put `DUEL_PASSWORD='your password'` in a file named `.env` next to
  `docker-compose.yml`, then run `docker compose up -d`. The single quotes keep `$` and spaces as
  typed. Git and the image build leave `.env` out, so the password never reaches the repository,
  as it could if typed into `docker-compose.yml`.
- **Opening the page from another device**: set a password first, then in the `ports` line
  change `127.0.0.1:3000:3000` to `3000:3000`. To open it by a name such as `my-pc.local`, add the
  name to `DUEL_ALLOW_HOSTS`. See [Security](#security).
- **Using the `data` folder of a native install instead of the volume**: replace
  `llm-h2h-data:/app/data` with `./data:/app/data`. On Linux, the container runs as user id
  1000, so the folder must belong to that user.

### Docker and measurements

The container measures the same way as `npm start`: the same Node version and code, with every time
taken inside the controller. Docker only adds its own network hop between the container and your
network. Measured on Linux: 30 rounds on each of two stand-in machines gave the same first-token times
and decode speeds within 0.1 %, and a round trip to another computer on the network took 25 µs
longer, where normal variation is 1.2 to 3 ms. On an RTX 3060 running Qwen3.8 27B, the time between
Unsloth's first token and Model Duel's was 20 to 29 ms both ways. On macOS and Windows, Docker Desktop runs containers
in a small virtual machine, which adds a little more to each round trip; that is not measured yet. To
check your own setup, race the same machines once with `npm start` and once in Docker. The
[phase 20 record](docs/phases/phase-20.md) has the numbers.

## Connect your machines

1. On each machine, open Unsloth and go to **Settings → API → Remote & LAN**. Press **Start**
   and turn on **Start automatically**. From a terminal, `unsloth studio -H 0.0.0.0 -p 8888`
   does the same.
2. On the same screen, create an API key and copy it. Unsloth shows it only once.
3. In Model Duel, press **Add machine**. Enter a name, the machine's IP address and the key.
   The app adds `http://` and port 8888 when you leave them out.
4. The app probes the machine straight away. Press **Probe** again at any time.

The app can run on any computer that reaches the machines, including one of them. For the
Unsloth on the same computer, use `127.0.0.1` as the address, or `host.docker.internal` when the
app runs in Docker.

### What the probe checks

| Chip      | Green means                                           | When it is not green                                       |
| --------- | ----------------------------------------------------- | ---------------------------------------------------------- |
| Reachable | Unsloth answered its health check                     | Nothing listening, no answer, unknown host, not Unsloth    |
| Key       | A key-protected route accepted the key                | Key missing, key rejected, first-run setup not finished    |
| Text      | The inference status answers, with the loaded model  | Status route missing or failing                            |
| STT       | At least one speech-to-text engine is available       | No engine; a missing whisper.cpp is noted separately       |
| Image     | The image generation status answers                   | Route missing in this Unsloth version                      |
| Telemetry | GPU readings are available                            | CPU-only machine, or route missing                         |

A grey chip was not checked because an earlier step failed. A hollow chip marks a feature this
machine or Unsloth version does not have. **Export probe** saves the raw answers and the report
as JSON, without the key.

## Load models

The **Models** tab shows one pane per machine: the loaded model with its context length,
speculative decoding, KV cache, vision projector, GPU layers, slots, batch sizes and thinking
support, the last load time, and the models on disk.

- **Load on all machines** loads one model and quant everywhere. A machine that lacks that quant
  is named in the dialog and skipped.
- **Load model** on a pane, or **Load** next to a model in its list, loads on that machine only.
- Only models and quants fully downloaded on a machine are offered. Model Duel never starts a
  download.
- Speculative decoding is **Off** by default, so every machine decodes the same way. The other
  settings are sent explicitly too, so Unsloth's own defaults cannot differ between machines.
- The **Load model** dialog groups Unsloth's load settings by what they change:
  - **Context length** and **Reasoning budget**.
  - **KV cache**: the cache type of a GGUF model (`f16`, `q8_0`, `q4_0` and the rest), or the
    width of an MLX model's cache (8 to 2 bits, or TurboQuant). A smaller cache leaves room for
    more context.
  - **Speculative decoding**: the method (Off, Auto, MTP, DSpark, DFlash, n-gram, MTP + n-gram),
    **Draft tokens per step** (1 to 16; blank keeps Unsloth's 2 on a GPU, 3 on a CPU or Mac), and
    the KV cache type of a separate draft model.
  - **Vision**: for a model that ships a vision projector (mmproj), whether to load it. Off loads
    the model as text-only and frees the projector's memory. A model without a projector says so.
  - **Advanced**: parallel slots; GPU placement (Unsloth fits the model and context, llama.cpp
    fits the layers, or a pinned number of GPU layers with mixture-of-experts layers kept on the
    CPU); batch and micro-batch size; load mode (mmap, mlock and the rest); context checkpoints;
    prompt cache RAM; and extra llama-server arguments. Blank fields keep llama.cpp's default.
  Settings a model's format does not use are not sent: llama-server's flags apply to GGUF models,
  the cache width to MLX models.
- **The dialog remembers your settings.** It opens with the settings of your last load of the
  model it shows (and that model, if you loaded one before), even after a page reload; a model
  never loaded from here takes the last load's settings. **Reset to defaults** brings back
  Unsloth's defaults. The memory is kept in this browser.
- A running load shows its progress and can be cancelled. **Unload** frees the memory after asking.
- The load time is measured on the controller, from the request to Unsloth's answer. The last one
  per machine is kept in `data/loads/`.

## Race machines on a text prompt

The **Text** tab sends the same prompt to every machine you pick, at the same moment, and shows
them side by side. Pick one machine for a single run.

1. Tick the machines. Each chip shows the model and quant loaded there. **Start** stays off while
   a picked machine has no model, is loading one, or does not answer, and the form says which.
2. Before you start, the form warns when the machines run different models, quants or backends,
   or when speculative decoding is on. These make a race compare more than the hardware. You can
   still start.
3. Write the prompt and set **Max tokens**, the most a model may write in one answer, thinking
   included. Each prompt starts from its own value, higher with thinking on: Short 256 and 2,048,
   Puzzle 1,024 and 4,096, Code 2,048 and 4,096, the three Island prompts 16,000 and 24,000 (load
   the model with a context of 32,768 or more), 8K 512, 32K 2,048, Fixed length 512, Custom 2,048.
   A value you type stays with that prompt and thinking setting; **Use it** under the field takes
   the default back. Thinking models also offer **Thinking** on or off, and
   **Reasoning effort** when every picked model has the same levels. Effort starts at low where
   offered. Sampling starts at temperature 0.6, top-p 0.95, top-k 20, min-p 0; change it under
   **Sampling**.
4. Press **Start**. Every machine gets an identical request in the same instant, apart from its
   model name. **Cancel** stops all of them and tells Unsloth to stop generating.

Every setting on the Text tab, from the machines and prompt to sampling and the round plan, stays
for the next race: after a race, after visiting another tab, and after a page reload, in this
browser. **Reset to defaults** under the plan brings back the first visit's settings and keeps the
machines picked. Opening a past race fills the form with its settings.

### Prompts, prefill and sampling

- **Prompt** offers presets. **Short** is a one-line question. **8K** and **32K** are the opening
  of Mill's *On Liberty*, about 7,600 and 30,400 tokens, followed by a request for a five-point
  summary. **Puzzle** and **Code** are a reasoning puzzle and a small coding task. **Island ·
  medium** and **Island · large** ask for the same big coding task, a procedurally generated
  Three.js floating island in one HTML file, once as a detailed brief of roughly 1,400 tokens and
  once as a full specification of roughly 4,800 tokens, so racing both shows how prompt
  processing scales from a medium to a long prompt with the task held the same. Their answers run
  to many thousands of tokens, so raise **Max tokens** and the context length to suit. **Island ·
  day and night** is the coding test: the medium brief plus a day mode and a night mode, each
  described in detail, roughly 1,800 tokens; see [Check the code](#check-the-code). **Fixed
  length** asks for an essay of at least 3,000 words, so every machine writes exactly **Max
  tokens** and output length drops out of the comparison, as long as Max tokens is shorter than
  the essay: keep it at about 2,000 or less. A machine that finishes first is flagged. With thinking
  off it compares hardware most cleanly. **HumanEval** and **HumanEval · quick** are graded coding
  tests, one problem a round; see [Code correctness](#code-correctness-humaneval). **Custom** is
  your own prompt.
- **Prefill** is **Cold** by default: a fresh line starts each round's prompt and a fixed seed is
  sent, so no machine can reuse a cached prompt. llama.cpp turns its cache off for seeded
  requests, and the nonce defeats MLX's cache. **Warm** sends the same prompt every round and no
  seed, so rounds after the first can reuse the cache; a round is flagged when a machine reused
  more than 64 cached prompt tokens.
- **Output length moves a lot between rounds** of a thinking model: cold prefill changes the prompt
  every round, so the seed cannot repeat an answer, and the same question can take 150 tokens in one
  round and 2,000 in the next. First answer word, thinking time and total time follow the length.
  To compare machines, go by decode speed, time to first token and prompt processing, use **Fixed
  length**, or run more rounds.
- **Sampling** holds temperature, top-p, top-k, min-p, repetition penalty and seed. Every field
  goes to every machine, so server defaults can never differ.

### Standard tests

A number means something only next to another number measured the same way. Tools that measure
language models differ in what they call a token per second and in the prompt behind it, so Model
Duel fixes both: a **standard test** is one of the standard prompts under its standard conditions
(version 2). The point is that two standard runs differ only in the model and the machine, so a
standard run from today compares with one from last month.

| Prompt | Max tokens, thinking off | Max tokens, thinking on | What it shows |
| --- | --- | --- | --- |
| Short | 256 | 2,048 | the wait for a short answer |
| Puzzle | 1,024 | 4,096 | reasoning |
| Code | 2,048 | 4,096 | a small function with tests |
| 8K | 512 | 512 | reading a long prompt; needs a context of 8,192 |
| 32K | 2,048 | 2,048 | reading a very long prompt; needs a context of 32,768 |
| Island · medium, large, day and night | 16,000 | 24,000 | a whole page of code; needs a context of 32,768 |
| Fixed length | 512 | 512 | the machine alone: every machine writes the same number of tokens |
| HumanEval, HumanEval · quick | 2,048 | 8,192 | code that works: pass@1 on hidden tests, one problem a round |

The other conditions are the same for every prompt: the default sampling (temperature 0.6, top-p
0.95, top-k 20, min-p 0, seed 42), **Cold** prefill, a **Warm-up**, and at least **3 rounds**.
Thinking, the reasoning effort, the mode and the order of the machines are settings of a test, so
"Short, thinking on" and "Short, thinking off" are two standard tests, not one test and a deviation.

Version 2 adds how each machine loaded its model, since a load setting can move a number more than
the hardware does. One load setting is part of the test instead, as thinking is: the **KV cache**
type. A quantized cache (q8_0, q4_0) is how a large model fits a small GPU, so a run at q4_0 can
be a standard test, but it compares only with standard runs at q4_0, never with one at the default
f16. The race note, the Results tab's **Standard test** column ("Yes, at KV cache q4_0"), History
(**Same KV cache**, ticked by default) and the suite score all keep to one KV cache. The other load
settings must be at the standard:

| Load setting | Standard | Why |
| --- | --- | --- |
| Speculative decoding (MTP, a draft model, n-gram) | off | it speeds decoding by how many drafts the text lets the model keep, so it measures the text as well |
| Layers on the GPU | all of them, none on the CPU, no expert layers kept on the CPU | part on the CPU measures the CPU and its memory |
| Prompt batch and micro-batch sizes | the server's default | they set how fast a long prompt is read |
| Extra llama-server arguments | none | they can change anything |

Only what a server reports counts. Unsloth Studio reports all of these. Ollama says how much of the
model is in GPU memory, and LM Studio, vLLM and SGLang say none of them, so a run on those servers
can be standard without Model Duel knowing its load. Their pre-flight notes say so.

Under the scoreboard of a finished text race a line says **Standard test**, or names what differs,
the request first and then each machine whose load differs: "Not a standard test: Max tokens 300,
where the standard is 256; lenovo loaded with speculative decoding on (auto, mtp), KV cache q4_0."
The **Results** tab has a **Standard test** column and filter, off until you pick it under
**Columns**, judged per machine. Compare a machine with another, or with itself last month, on
standard runs of the same prompt and thinking setting: **History** keeps to standard runs when it
starts from one (see [History of a machine](#history-of-a-machine)). Races from before this version
are judged the same way, from what they were asked for and the status each machine reported just
before them, so a race that was standard under version 1 may not be under version 2. Each result
file says, per machine, which version judged it and what differed (see
[Result files](#result-files)).

Every standard prompt's text is frozen: a test fails if one changes, because every earlier run of
it would stop comparing with every later one. A new text gets a new preset id instead.

How Model Duel's numbers map to the names other tools use:

| Model Duel | Elsewhere | Measured as |
| --- | --- | --- |
| Time to first token | TTFT | request sent to the first token of any kind |
| First answer word | time to first answer token | request sent to the first token that is not thinking |
| Decode speed | 1 ÷ inter-token latency (ITL), also time per output token (TPOT) as GenAI-Perf counts it | (tokens − 1) ÷ (last token − first token), so the wait for the first token is left out |
| End-to-end speed | output speed (Artificial Analysis), per-user tokens per second | output tokens, thinking included, ÷ the whole request |
| Prompt processing | prompt eval, `pp` in llama-bench | the server's own prompt tokens per second |
| Throughput (throughput mode) | system tokens per second | every request's output tokens ÷ first request sent to last one done |

Each cell of the comparison shows its rounds' range, standard deviation and, as **±%**, the
standard deviation as a share of the average. A metric whose rounds vary by more than 5 percent is
marked **noisy**: run more rounds, or look for something else using the machine.

### Check the code

When the answers of a finished round hold code, **Code check** appears under the panes, one column
per machine:

- **Score**, out of 100, from the parts below. A Pass counts in full, a Check for half, a Fail for
  nothing.
- **Delivery**: did a whole file arrive that can run as it is. One HTML document (or code in a code
  block), complete and not cut off at Max tokens, every bracket, string and comment closed, a
  script the browser can read (one syntax error, such as a name declared twice, stops the whole
  script and leaves the page empty: the check names the line, and Delivery then counts as zero), no
  placeholder such as a TODO or "rest of the code", and nothing loaded from the network that the
  task does not allow.
- **Craft**: comments, the length of the longest function, how deep braces nest, the longest line,
  repeated lines, `var`, and leftovers such as console.log.
- **Brief**, for the island presets: which parts of the task the code mentions, 21 for the coding
  test. A mention is not proof that the part works.

The check reads the code and never runs it, so it cannot say whether the program works. For an
answer that is an HTML page, **Run the pages** does: each page runs beside the others with its
errors, warnings and frames per second under it, and **Day** and **Night** press every page's own
button at once, so you compare the same moment on every page. **Open alone** (errors show in a box at the bottom of that tab) shows one page in a
tab, and **Save .html** downloads it as the model wrote it.

A page runs in a sandbox of its own. It cannot read Model Duel, holds no cookie, and can reach
neither this server nor any other; it may only load scripts from the public module CDNs (jsDelivr,
unpkg, esm.sh, cdnjs, jspm, Skypack), which a Three.js page needs, so the island pages need the
internet. Anything else a page tries to load is blocked and listed as an error. The pages share
one graphics card while they run together, so frames per second compares pages on your screen and
is not a measurement of the machine that wrote them.

The score is worked out from the stored answer whenever you open a race; it is not in the result
file, the exports or a run sent to a results service.

### Code correctness: HumanEval

The **HumanEval** and **HumanEval · quick** prompts test whether a model's code works, the way
other tools and model cards report it: HumanEval's Python problems (OpenAI, MIT licence), each
answer run against the problem's own hidden tests, and the share solved as **pass@1**. A number
from here sits next to the ones EvalPlus, BenchLoop, lm-evaluation-harness and model cards publish,
with two differences worth knowing: Model Duel asks with the app's sampling (temperature 0.6,
seed 42) where some report greedy decoding, and with thinking on when you ask for it.

- **HumanEval** asks all 164 problems; **HumanEval · quick** a fixed 41, every fourth one, for a
  first look in a fraction of the time. The quick set's pass@1 estimates the full one's, within
  its interval.
- A race asks **one problem a round**, the same problem of every machine at the same time, so
  **Rounds** is set by the test (164 or 41) and the speed numbers are measured as in any race.
  Graded tests run in latency mode.
- Each model gets EvalPlus's instruction for chat models: write a self-contained Python script in
  a code block for the problem's signature and docstring.
- When a round ends, before the next one starts, each answer is graded: the last Python code block
  that defines the function (the problem's own imports added, the signature added when only a body
  came), then the problem's tests and `check()`. **Passed**, **Failed a test**, **Did not run** (the
  code raised before the tests, a syntax error for example), **Timed out** (10 seconds) or **No
  code**. Thinking is never graded.
- The code runs in a **sandbox**: Python compiled to WebAssembly (Pyodide), in a process of its
  own that may read nothing but Pyodide's files, write nothing, start nothing, see none of the
  app's settings or keys, and is killed when it runs too long (see [Security](#security)).

When the race ends, **HumanEval: hidden tests** shows each machine's problems passed, pass@1 with
its 95% interval (Wilson), and how the rest went wrong. Between two machines, a winner needs more
than a higher rate: an exact McNemar test on the problems one solved and the other did not must
say the gap is unlikely to be chance (p < 0.05), so the comparison row says **Tie** for two models
that solve nearly the same problems. The **Rounds** table marks each problem ✓ or ✗ per machine,
and a round's **Measurements** say which problem it was and why it failed.

**Tests passed** is a column in the **Results** tab, a chart in **History**, a headline of a suite
that holds HumanEval (the standard suite **Code correctness** runs HumanEval · quick with thinking
off and on), and in each result file, run by run (`grade`). Races of these prompts are not sent to
LLM Bench yet.

For the island prompts the **Code check** score is kept too: worked out on the server when each
round ends and stored with the run, it is the **Code check score** column in Results and a chart in
History, so a model's code quality can be followed over time like its speed.

### Throughput mode

**Mode** on the Text tab switches from **Latency**, one request per machine, to **Throughput**:
each machine gets **Requests at once** copies of the prompt in the same moment, as a server would
from several users.

- A model serves as many requests at once as it was loaded with slots. Pre-flight stops a race
  that asks for more, since the rest would only wait in Unsloth's queue, and offers **Reload with N
  slots**, which loads the same model again with the same settings and more slots.
- Each pane shows the **aggregate** speed, every request's tokens over the time from the first sent
  to the last done, and how many requests are done. The text is the first request's; the others run
  alongside it.
- The comparison adds each request's own speed, the median and 95th-percentile time to first
  token, and how long a request waited for a slot, read from Unsloth's monitor. Under
  **Measurements** a table lists every request.
- Run the same prompt at 1, 2 and 4 requests at once to see the curve: the total rises while each
  request slows.

### Live hardware and energy

While a machine card or a race pane is on screen, Model Duel reads that machine's hardware twice a
second through Unsloth's own routes and shows it as chips: GPU load, GPU power, GPU temperature,
VRAM on GPUs with their own memory, CPU load and RAM. A reading the machine does not report shows
**n/a**; Apple's first power reading is always empty. A machine that stops answering is retried
after 1, 2, 4 and up to 30 seconds.

A race records 5 seconds of readings before its first run and after its last, and gives every
run its energy by adding up power over time, its mean power while decoding, tokens per joule and
peak GPU load, power, temperature and memory. The numbers are approximate: board power on NVIDIA,
the GPU rail on Apple, read twice a second. Energy and tokens per joule join the comparison.

**Telemetry** on the Machines screen and in the race form turns all of it off. Polling costs
Unsloth about a tenth of a CPU core on an RTX 3060, because each reading runs `nvidia-smi`, so
turn it off for the cleanest timings.

### Pre-flight

Before a race starts, pre-flight reads each machine's status and has each machine count the
prompt with its own tokenizer.

- **Errors** stop the race: a machine that does not answer, has no model, is loading one, or is
  short of memory for it; a prompt and Max tokens that do not fit a machine's context; thinking
  asked of a model that cannot think.
- **Warnings** mean the race compares more than the hardware: different models, quants,
  backends, context lengths, speculative decoding (including draft tokens per step), KV cache
  types, GPU memory modes or prompt batch sizes. Tick **Race anyway** to start regardless.
- If Unsloth still cuts a prompt to fit, the race stops and says so.

### Rounds

One race is noisy, so a race runs several rounds and sums them up by their median or average.

- **Rounds** sets how many, 1 to 100. The default is 3. Every round is kept with the race, so a
  long race makes a larger file: a few hundred kilobytes per round for two machines writing a few
  thousand tokens each.
- **Sum up rounds by** is **Median**, the middle round, which one unusually slow or fast round
  does not move, or **Average**, the mean of every round, outliers included. Median is the default.
  A finished race can switch between them from its **Comparison** table; the exports and the result
  file follow.
- **Warm-up** sends one short request to each machine first and does not count it. It wakes up a
  machine that sat idle.
- **Pause between rounds** lets the machines settle, 2 seconds by default.
- **Order** is **Together**, all machines at once, or **Take turns**, one at a time in ABBA order
  so that no machine always goes first. Machines on the same computer compete for it, so the
  form suggests taking turns when two of them share one.
- Before each round, Model Duel measures the round trip to each machine with three TCP
  handshakes. HTTP is no good for this: Unsloth's answers on a reused connection stall for about
  40 ms.

The **Comparison** table shows the medians or averages, with the range and standard deviation
under each. A machine wins a row only when its median (or average) is more than 10 percent better,
or, once both machines have 5 rounds or more, its range does not overlap the runner-up's (with
fewer rounds, two equal machines' ranges miss each other by chance too often); otherwise the row says **Tie**. Failed rounds and the warm-up never
count. The **Rounds** table has a row per round with each machine's first word, speed and round
trip, and flags a round when this computer was too busy, when many chunks arrived together, when
a machine failed, or, with **Telemetry** on, when a machine's GPU was already more than 25 percent
busy in the pause before its request (the median of the pause's readings, after its first half
second), which means another program was using it. Pick a row to see that round in the panes.

Each machine has a pane, two to four across, wrapping beyond that:

- **First word** is the wait until the first word of the answer. The first token of any kind,
  thinking included, is shown under it.
- **Speed** is the decode speed in tokens per second, from the first token to the last.
- **Total** ticks while the run goes and holds the full time at the end.
- The thinking block stays open while the model thinks and folds away at the first word of the
  answer. Both boxes follow the newest text unless you scroll up.
- A machine that fails or drops out shows **Failed** with the reason and whatever it measured.
  The others carry on.
- When there is no answer, the answer box says why. Usually the model spent all of **Max tokens**
  thinking; raise it, lower the effort, or turn thinking off.

When the race ends:

- **Comparison** has a row per metric and a column per machine, with a **Result** column that
  names the winner and by how much, or says **Tie**. Total time and token counts have no winner,
  because they depend on how much each model chose to write. A note gives how far apart the
  requests left.
- **Measurements for each machine** puts what Model Duel measured next to what Unsloth reported.
  Model Duel's times start when the request leaves this computer, so they include the network.
  The notes say how much the network added, how far the decode speeds differ, and whether this
  computer was too busy to time well. They also warn when the model changed, the prompt was cut,
  the run hit **Max tokens**, the thinking ended up in the answer, speculative decoding was on, or
  part of the prompt came from Unsloth's prompt cache.
- **Setup** lists what each machine ran: model, quant, backend, context, speculative decoding,
  KV cache, prompt batch, vision projector, thinking, versions and GPU. Differences that change the
  comparison are marked.

### Which numbers count

Model Duel keeps two kinds of numbers for each run, and every table says which is which.

- **Reported by the machine's server.** Numbers the server measured itself and sent back:
  llama.cpp's decode and prompt processing speeds (from Unsloth, llama-server, or Ollama, whose
  timings mean the same), Unsloth's time to first token and transcription time from its monitor,
  and LM Studio's own stats. The network and this computer are not in them. Their rows end in
  "server" or "Unsloth". vLLM and SGLang report none.
- **Measured by Model Duel.** Times taken on this computer, from the moment the request leaves to
  the moment each part of the answer arrives. They include the network and Model Duel's own
  handling, usually a few milliseconds.

The headlines use the servers' numbers. The scoreboard, suites and LLM Bench's dashboard compare
time to first token, decode speed and transcription speed as the machines' servers reported them.
When a machine in the comparison has a measurement but no server number, every machine is compared
on Model Duel's measurement instead, so no headline sets one machine's server number against
another's measurement; a machine that failed every round has neither and does not count. Cloud
models, vLLM and SGLang report none. The **All** view in Results, which lists runs from different
races, shows each row's server number where it has one and names the metric in the cell, such as
"decode speed, server". Unsloth reports its transcription time only for its OpenAI-shaped route,
which Model Duel uses only when Unsloth's own route is missing, so transcription usually falls back
to Model Duel's processing time: from the moment the upload left this computer to the answer. On a
wired network that leaves the upload out and adds one trip across the network; on slow Wi-Fi, part
of a large upload still buffered on the way can count as processing. The measured numbers stay in
the tables next to the servers', and a record sent to LLM Bench carries both, each under its own
key.

Energy comes from the GPU power readings during the run. A reading that failed leaves a gap, which
is filled at the mean power of the rest of the run; a run with readings for less than half of it
gets no energy at all.

Some numbers have no server counterpart and are always measured: the first answer word, total
time, throughput mode's aggregate speed (over a whole batch, where the network adds well under a
millisecond per request to seconds of work), and image timing, which Model Duel reads from
Unsloth's progress about ten times a second.

Nothing else is in the timed part of a round. Model loading, the telemetry baseline, the warm-up,
the round-trip check before each round and the pause between rounds all happen before the request
leaves, and none of them counts. While a race runs, Model Duel watches its own event loop and flags
a round when this computer was too busy to time it well.

What still changes the numbers is what the machines were asked to do: the prompt, thinking and its
effort, Max tokens and prefill. Thinking in particular moves the first answer word and the total
time by seconds. A comparison is fair only when these match, so every table shows them, and LLM
Bench takes runs with a standard prompt only (see
[Send a run to a results service](#send-a-run-to-a-results-service)).

### The report

- The **Scoreboard** puts the race into sentences, such as "Linux decodes 1.85× faster". It
  covers only what does not depend on how much each model wrote: time to first token, decode
  speed, prompt processing and tokens per joule, with the servers' own numbers where every machine
  reports them ([Which numbers count](#which-numbers-count)). The winner gate applies, so a close
  result reads as a tie.
- **Charts** show the round in the panes: tokens against time for each machine, with the
  thinking lighter and filled, and GPU power against token rate when telemetry was on.
- **Setup** lists everything the result depends on, with differences marked, and under it the
  exact request each machine received.
- **Export** gives the race as **JSON** (the whole session, with the timing of every token and
  telemetry sample), **CSV** (the comparison and round tables) or **Markdown** (a summary that
  reads on its own). None of them contains an API key.
- **Blind vote** shows each round's two answers side by side in a random order, with nothing on
  the page that names a machine, and asks which is better. After every round has a vote,
  **Reveal** says which was which and adds your votes to a tally per model pair across all your
  races. It needs a race between two machines.

### Result files

Every finished race is also written to `data/results/` as a **result file**: one JSON file with
the settings, the machines' hardware, software and model settings, every round and run with its
measurements, the raw token events, telemetry, the statistics and the scoreboard. It is Model
Duel's public format for sharing results, described in
[docs/result-format.md](docs/result-format.md) with a JSON Schema beside it. **Result file** in a
race's report downloads it.

- It never holds API keys or tokens, machine addresses or notes, and local paths and network
  addresses in messages are replaced. Prompts and answers stay, since they are the result: remove a
  private custom prompt before sharing.
- Each file carries a SHA-256 checksum of its content. `npm run verify-result -- <file>` checks a
  file against the format and the checksum.
- For a text race, each machine's entry says whether its run was a standard test, under which
  version of the standard conditions, what kept it from being one, and the KV cache it ran
  (`machines[].standard`).
- **Raw JSON** downloads the session as the app stores it, for debugging.

Every race is saved in `data/sessions/`, one file each, with the raw timing of every token. The
**Results log** lists them newest first. **Open** shows a race again and loads its settings, so
**Start** runs it again. **Delete** removes it. The address changes to the race, so reloading the
page mid-race picks it up where it was. A race that was running when Model Duel stopped is marked
interrupted.

- Measure with `npm start`. The dev server shows a banner, because hot reload makes timings
  noisier.
- A run stops when Unsloth sends nothing for 2 minutes, or after 30 minutes in total.
- One race runs at a time.

## LM Studio machines

A machine can run [LM Studio](https://lmstudio.ai) 0.4 or newer instead of Unsloth Studio. It races
on the Text tab, in latency and throughput mode, next to Unsloth machines and cloud models.

1. In LM Studio, open **Developer**, start the server, and turn on **Serve on Local Network** in the
   server settings (headless: `lms server start --bind 0.0.0.0`). LM Studio listens on port 1234.
2. In Model Duel, press **Add machine**, pick **LM Studio**, and enter the machine's address. Port
   1234 is added when you leave it out. Add an API token only if **Require Authentication** is on.
3. The probe checks it is LM Studio, lists its models, and says which is loaded. LM Studio reports no
   hardware, so when Unsloth runs on the same computer and was probed, the card takes its GPU,
   memory and system from there, and says so.
4. On **Models**, the LM Studio pane lists what is downloaded and loaded. **Load** takes a context
   length, how many requests it serves at once, and flash attention, and unloads the loaded model
   first unless you untick that. **Unload** frees the memory. You can also load in LM Studio itself.

Races use LM Studio's own chat API, so the report shows **Reported by LM Studio** next to Model
Duel's own numbers: LM Studio's time to first token, its decode speed and its token counts.

- **One model at a time.** Pre-flight stops a race when LM Studio has more than one chat model
  loaded, since they would share the GPU, or none.
- **No loading mid-race.** LM Studio loads a model on its own when asked for one that is not loaded.
  Model Duel asks only for the loaded one, and a run where LM Studio starts loading anyway fails
  instead of timing the load.
- **Thinking** maps onto LM Studio's reasoning setting: off, on, or an effort the model offers (such
  as low, medium or xhigh).
- **What LM Studio does not report:** KV cache type, GPU layers, speculative decoding and GPU
  memory mode show as "not reported" and are not compared. It cannot count tokens before a race, so
  pre-flight cannot check the prompt fits; it says so. It sends no stop reason, so a run whose
  output reached Max tokens is taken to have stopped there. It takes no seed; cold prefill still
  starts each round's prompt with a fresh line.
- **Unsloth against LM Studio** on the same computer and the same GGUF compares the two servers.
  Pre-flight warns that the race compares servers as well as hardware, and suggests taking turns.
- Transcription, images and telemetry need Unsloth, so LM Studio machines are left out of
  those tabs.
- Model loads and unloads on a machine wait for a race on it to end, on every server.

## Ollama machines

A machine can run [Ollama](https://ollama.com). It races on the Text tab, in latency and throughput
mode, next to the other servers and cloud models.

1. Start Ollama listening on the network: set `OLLAMA_HOST=0.0.0.0` before `ollama serve` (on macOS
   and Windows, in the app's settings or the environment). Ollama listens on port 11434.
2. In Model Duel, press **Add machine**, pick **Ollama**, and enter the machine's address. Port
   11434 is added when you leave it out. Ollama itself takes no key; add one only if a reverse proxy
   in front of it asks for one.
3. The probe checks it is Ollama, reads its version, and lists what is downloaded and loaded. It
   warns when more than one model is loaded, or when the loaded one does not fit in GPU memory and
   partly runs on the CPU.
4. On **Models**, the Ollama pane shows the loaded model: quant, parameters, context, how much of it
   is in GPU memory, and until when it stays loaded. **Load** on a downloaded model unloads the
   others first, so they do not share the GPU. Pull new models with `ollama pull` on the machine.

Races use Ollama's own chat API, whose last message carries Ollama's timings: the report shows its
decode speed and prompt processing speed as the server's own numbers, next to Model Duel's.

- **One model at a time.** Pre-flight stops a race when Ollama has more than one model loaded, or
  none.
- **No loading mid-race.** Ollama loads any model a request names, and unloads idle ones after five
  minutes. Races ask only for the loaded model and keep it loaded for 30 minutes after each request,
  and a run whose timings show Ollama loaded the model for it fails instead of counting the load.
  The context is never sent with a request, since another context makes Ollama load the model again.
- **Thinking** is Ollama's `think`: on or off for models that think, and a level (low, medium, high)
  for gpt-oss, which always thinks.
- **What Ollama does not report:** its time to first token, KV cache type, GPU layers, speculative
  decoding and GPU memory mode. It cannot count tokens before a race, so pre-flight cannot check
  that the prompt fits; it says so. For more requests at once in throughput mode, start Ollama with
  `OLLAMA_NUM_PARALLEL`.

## OpenAI-compatible servers

Any server with an OpenAI-style `/v1/chat/completions` can race on the Text tab: llama.cpp's
`llama-server`, vLLM, SGLang and others. It races the model it was started with.

1. Start the server listening on the network, for example `llama-server -m model.gguf --host
   0.0.0.0 --port 8080` or `vllm serve Qwen/Qwen3-8B --host 0.0.0.0`.
2. In Model Duel, press **Add machine**, pick **OpenAI-compatible server**, and enter its address.
   Port 8080, llama-server's, is added when you leave it out; vLLM uses 8000. Add the API key only
   if the server was started with one (`--api-key`).
3. The probe lists the served model and tells which software serves it: llama.cpp from its
   `/props` (with its build, context per slot and slots), vLLM and SGLang from their model list.
   With more than one model served, races use the first.

- **Whose numbers.** llama-server ends its stream with llama.cpp's own timings, the same Unsloth
  sends, so its decode and prompt processing speeds are the server's own. vLLM and SGLang send token
  counts only: their runs are timed by Model Duel, network included, and the probe says so.
- **Thinking** goes through the chat template, as `chat_template_kwargs: {"enable_thinking": …}`,
  which Qwen3 and similar templates read. A model whose template ignores it thinks as it always
  does.
- **Sampling** sends the standard fields and the repetition penalty under both names, llama-server's
  and vLLM's; each ignores the other's.
- Models are not loaded or unloaded from Model Duel: start the server with another model to race
  that one, then press **Refresh** on its Models pane. For more requests at once in throughput mode,
  start llama-server with `--parallel`.

Transcription, images and telemetry need Unsloth, so Ollama and OpenAI-compatible machines are left
out of those tabs, like LM Studio.

## Cloud models as references

ChatGPT, Claude and Gemini models can race on the **Text** tab next to your machines, to show how
a local model compares with a hosted one. They are references, not machines: their times include
the internet and the provider's own queue, and each request is billed to your key.

1. Create an API key with the provider: OpenAI at platform.openai.com under **API keys**,
   Anthropic in the Claude Console under **API keys**, Google in AI Studio under **Get API key**.
2. On **Machines**, press **Add cloud model**, pick the provider and paste the key.
3. Press **Fetch models**. Model Duel asks the provider for the models this key can use and keeps
   the text models: embedding, image, audio, realtime and moderation models are left out.
4. Choose a model. The dialog shows its context window, how many tokens it writes at most, whether
   it thinks and which effort levels it takes. The name follows the model until you type one.
   **Edit** picks another model later; the provider stays.

On the Text tab, cloud models show with their provider and model and are not picked by default.

- **Measured the same way.** Each provider's stream (OpenAI's Responses API, Anthropic's Messages
  API, Gemini's `streamGenerateContent`) is turned into the same events as Unsloth's, so first token,
  first answer word, thinking time, decode speed and token counts mean the same thing. The run's
  **Measurements** show what the provider billed next to what streamed, and its request id.
- **Thinking.** **Thinking** and **Reasoning effort** map onto each provider's own controls. A model
  that always thinks is asked for as little as it allows when Thinking is off, and pre-flight says
  so. With only cloud models picked, the effort list offers their levels; next to local models,
  each cloud model gets the nearest level it takes.
- **Summaries.** Providers stream a summary of the thinking, not all of it, but bill every thinking
  token. The decode speed then counts all of them from the first streamed token, so read it as
  approximate; the Measurements say so. Thinking a provider does not show at all is left out of the
  decode speed.
- **Sampling.** Only the fields a model's API takes are sent. Newer Claude and Gemini 3 models take
  none, and OpenAI's reasoning models take temperature and top-p only with effort `none`. The exact
  request is in the report under **Request sent to …**.
- **Pre-flight** stops a race when no model is chosen or Max tokens is above what the model writes,
  and notes the rest. Throughput mode works too; it sends that many requests to the provider at once.
- Telemetry, energy, the Models tab and the other workloads skip cloud models.
- **Result files** mark each machine as `local` or `cloud`, with the provider and model.
- **API address.** Leave it empty for the provider's API. Change it only for a gateway that speaks
  the same API. A saved key goes only to the address it was saved with: after changing the
  address, enter the key again.

## Race machines on speech-to-text

The **Transcribe** tab sends the same audio to every machine's Unsloth speech-to-text and compares
how fast and how accurately each one writes it down.

1. Pick the machines. Each chip says which speech model is in memory, if any.
2. Pick the audio:
   - **LibriSpeech clip**, 70 seconds of one speaker, bundled with its checked transcript. Listen
     to it and read what is said from the form.
   - **Long audio** repeats the clip into one file of 1 to 30 minutes, to see how speed holds up.
   - **Upload a file**, WAV, MP3, FLAC, M4A, OGG or WebM up to 256 MB. Paste what was said to get
     a word error rate, or leave it empty. The file is kept in `data/audio/`.
3. Pick the engine, model, device and language. **GGUF** runs Whisper on whisper.cpp, the fastest
   on most machines; a machine without it falls back to **Transformers**, and pre-flight says so.
   **Qwen3-ASR** runs on llama.cpp. The model must already be downloaded for that engine on every
   machine: pre-flight stops a race that would start a download.
4. **Start**. A machine without the model in memory loads it first, and that time is shown apart,
   not counted in the race. Unsloth unloads a speech model after five idle minutes, so every
   round checks.

Each pane shows:

- **Real-time factor**: seconds of audio per second of processing. 40× writes a minute of speech
  in 1.5 seconds.
- **Word error rate**: wrong, missed and extra words over the words said, after lower-casing,
  removing punctuation and spelling out numbers. The transcript marks each one: a highlighted word
  is wrong (hover to see what was said), a red one is extra, a struck-through one was missed.
  **Show the text as returned** shows the machine's own text.
- **Upload** and **processing** apart. Processing runs from the last byte of the file sent to the
  first byte of the answer. Unsloth's own processing time, from its monitor, is in the
  measurements.

Rounds, statistics, telemetry, the scoreboard, charts and exports work as for text. The scoreboard
compares real-time factor (from Unsloth's own processing time when every machine reports it, which
is rare; see [Which numbers count](#which-numbers-count)), word error rate and energy per audio
minute. The Transcribe tab's
results log lists only transcription races.

The clip is utterances 6930-75918-0000 to 0005 of LibriSpeech test-clean: V. Panayotov, G. Chen,
D. Povey and S. Khudanpur, "LibriSpeech: an ASR corpus based on public domain audio books",
ICASSP 2015, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The six
utterances were decoded from the corpus's FLAC to 16 kHz mono WAV and joined end to end, with no
other change. The file is `server/assets/librispeech-6930-75918.wav`.

## Race machines on image generation

The **Image** tab sends the same prompt, size, steps and seed to every machine's Unsloth image
generation.

1. Pick the machines. Each chip says which image model is in memory, or which chat model is.
2. Pick the model and, for a GGUF model, the quant. The list holds the image models on the picked
   machines' disks; "(on 1 of 2)" marks one some machines lack. Pre-flight stops a file that is not
   fully downloaded, because loading it would start a download.
3. Pick a prompt, the size, steps, guidance and seed. Unsloth's defaults are 9 steps and guidance
   0, which suit distilled models such as FLUX.2 klein.
4. **Speed mode** stays **Off** unless you want Unsloth's optimisations: Off is the baseline that
   gives the same pixels every time. The others compile the model during the first images, so keep
   the warm-up on.
5. **Start**. The image model loads where it is not in memory, and that time is kept apart.

**Unsloth gives the GPU to one kind of model at a time:** loading the image model unloads the
chat model on that machine. Pre-flight says which. With **Load each machine's chat model again
after the race** on, Model Duel loads it back with the settings it had once the race is over, even
after a cancel, and the setup table says whether that worked.

Each pane shows the step it is on while it runs, then:

- **Speed** in denoising steps per second, and **time per image** from request to answer.
- The **time to first step** (reading the prompt), and the **decode and save** after the last
  step.
- The image itself, kept in `data/images/` so the race still shows it later.

Unsloth reports no timing for images, so Model Duel reads its progress about ten times a second,
and step times are good to about 100 ms. The chart shows each machine's steps against time. The
setup lists what each machine resolved to: engine, device, precision, speed mode and the
optimisations that engaged, quantisation and offload. Apple Silicon and CUDA resolve differently,
and the same seed gives different pixels on them, so pre-flight warns and the images are a sanity
check rather than a comparison.

## Run a benchmark suite

The **Suites** tab queues a text race for every combination of prompts, thinking settings and Max
tokens values you pick, runs them one after another while you do something else, and sums them up
in one table at the end.

1. Tick the machines. Every race of the suite runs on all of them.
2. Pick one or more **Prompts**. A suite takes the standard prompts only (Short, 8K, 32K, Puzzle,
   Code, Island · medium, Island · large, Island · day and night, Fixed length), so every race
   compares with the others and with LLM Bench. A **standard suite** fills the form in one click:
   **Quick** (Short and Fixed length, thinking off), **Speed** (Fixed length and 8K, thinking off:
   the machine, not the model), **Coding** (Code and Island · day and night, thinking off and on)
   and **Full** (every standard prompt, thinking off). Change anything afterwards.
3. Pick one or more **Thinking** settings: **Off**, **On** at the model's own effort, or **On** at
   an effort level, such as **On, low**, where every picked model offers the same levels.
4. Leave **Max tokens** on **Standard**, and every race takes the value that suits its prompt
   and thinking setting (see [Standard tests](#standard-tests)), or pick **Your own** and give one
   or more values, separated by commas: `512, 2048`; every prompt is then raced at each.
5. Set what every race shares: **Mode** (latency, or throughput with **Requests at once**),
   **Prefill**, **Rounds**, **Sum up rounds by**, **Warm-up**, **Pause between rounds** and
   **Order**. Sampling is the default: temperature 0.6, top-p 0.95, top-k 20, min-p 0.
6. The form counts the races as you go, such as "8 races: 2 prompts × 2 thinking settings × 2 Max
   tokens values", and the requests they send. A suite runs at most 50 races.
7. Press **Start**. The page follows the suite: which race is running, a link to watch it on the
   **Text** tab, and the table filling in as races end.

Each race goes through pre-flight first, exactly as from the Text tab.

When a suite ends, a **Suite score** sums each machine up on its own: per headline number, the
geometric mean of the machine's numbers over the suite's races, in the number's own unit, such as
"Decode speed 41.7 tok/s". It needs no other machine, so one machine alone has a score, and adding
or dropping a machine does not move anyone else's. That is what makes it the number to follow over
time. A score **compares over time** (Yes) only when the suite is one of the standard suites run
as such (its prompts and thinking settings, standard Max tokens, latency mode, cold prefill, a
warm-up, at least 3 rounds, medians), every race finished for that machine, and every race was a
standard test, with one KV cache throughout; otherwise the column says why not. Compare it with the
same standard suite's score under the same standard version, at the same KV cache (shown under the
machine's name), from the same kind of numbers (server or Model Duel, shown under each value). **Past suites** marks a standard suite with its name, and **Download score CSV** saves
the score.

When a suite ends with two or more machines, a **Suite index** sums it up too: one percentage per
machine and headline number. In each race a machine's number is set against the best machine's in
that race, and the index is the geometric mean of those ratios, so 100% means best in every race
and 50% means half as good on the whole. The geometric mean ranks machines the same whichever one
is taken as the reference, and keeps a long prompt's large numbers from outweighing a short one's.
A race counts for a number only when every machine has it. **Download index CSV** saves it.

- A race pre-flight refuses, such as a prompt and Max tokens that do not fit a machine's context,
  is **skipped**, with pre-flight's reasons under the table, and the suite goes on.
- A race pre-flight warns about, such as machines with different quants, is skipped too, unless
  you tick **Accept pre-flight warnings** before starting: then it runs, as with **Race anyway**.
- A race in which every machine fails is kept as **failed** with the reason, and the suite goes on.
  A machine that fails while the others finish shows as failed in its own row.

**Cancel suite** stops the race in progress, as its own **Cancel** would, and every race after it.
Cancelling a single race on the Text tab stops only that race; the suite goes on with the next.

One suite runs at a time, and while it runs nothing else races: a race started from the Text,
Transcribe or Image tab is refused with a note that a suite is running, and a suite cannot start
while a race runs. Leave the Models tab alone meanwhile: while a model loads on one of the
machines, pre-flight skips every race that would start. A suite that was running when Model Duel
stopped is marked **interrupted** when it starts again. It never resumes by itself; start it again
from the form.

The table has a row for each race and machine: the prompt, thinking and Max tokens, the machine,
how its race went, its rounds, and the race's headline numbers, the same as its scoreboard. Time to
first token and decode speed are the machines' servers' own numbers, marked "server", when every
machine in that race reported them; otherwise every machine shows Model Duel's measurement, marked
"Model Duel" (see [Which numbers count](#which-numbers-count)). Prompt processing is the server's own,
and energy needs **Telemetry**. Each number is the race's median or average, as **Sum up rounds by**
says. A throughput suite shows aggregate speed, time to first token under load and tokens per joule
instead. **Open** shows the race on the Text tab, and **Download CSV** saves the table with raw
numbers, units and whose number each one is.

Every race of a suite is an ordinary race: it is in the results log, in **Results** and in
`data/results/`, and can be sent to LLM Bench. The suite itself is a small file in `data/suites/`.
**Past suites** lists them newest first; **Open** shows one again and **Delete** removes the suite's
file only. Its races stay.

## Compare every run in the Results tab

**Results** lists every machine's run in every finished race, one row each, so runs from different
races can be compared: which GPU runs a model fastest, what a quant or a context length costs.

- **What a row holds.** The machine, its GPU, GPU memory, GPU platform (CUDA, ROCm, MLX), RAM, system
  and Unsloth and llama.cpp versions, as probed before the race; the model, quant, engine, context,
  context per slot, KV cache type, GPU layers, slots, speculative decoding and GPU memory mode it
  ran with; the prompt, its length in tokens, prefill, thinking and Max tokens; and the medians of
  its counted rounds, the same numbers as the race's report. **Rounds summed up by** shows every
  row's medians or averages, whatever each race was set to.
- **Workload** picks the kind of race, since each has its own measurements: Text, Throughput,
  Transcribe or Image. **All** shows every kind with one headline number each, the server's where
  the run has it.
- **Filter** by typing in **Search**, which matches the cells shown and the full prompt, or with the
  lists: machine, GPU, model, quant, engine, context, KV cache, slots, prompt and thinking, and more
  under **More filters**. Each list shows how many rows each value has with the other filters set.
  Failed and cancelled runs are left out unless you tick **Include failed and cancelled runs**.
- **Sort** by any column header; press it again to reverse. The best value of each measurement
  among the rows shown is starred.
- **Columns** picks what the table shows, for each workload separately. The choice is kept in this
  browser; **Reset columns** goes back to the default.
- **Download CSV** saves the rows and columns shown, with raw numbers, and units and "median" or
  "average" in the headers and the file name.
- **Compare** and **History** (below) open from the box at the start of a row and the link after
  its machine.
- The date opens the race.
- **Send**, at the start of a row, sends that run to a results service (below).

Unsloth reports the KV cache's type (for example `q8_0`, or the bits on MLX), not how much memory it
takes, so the table shows the type; "default" means none was set at load. GPU layers shows "auto"
when Unsloth fitted the layers to the GPU itself, as it does unless told otherwise. Integrated GPUs,
such as AMD's 780M, report the memory they may share as their GPU memory.

### Compare runs

Tick the box at the start of 2 to 6 rows of one workload, Text, Throughput, Transcribe or Image,
and press **Compare** in the bar that appears above the table. The bar says how many runs are
ticked and, while **Compare** is off, why: too few, more than 6, or runs of different workloads,
which measure different things. **Clear** unticks them all. The boxes work from the keyboard, and
each one names its machine and date.

The comparison opens above the filters, one column per run, in the order they were ticked. The
first run is the **baseline**; **Make baseline** on another column puts that run first.

- **Setup** has a row for each thing a run depends on: machine, GPU, GPU memory, GPU platform,
  RAM, system, server, Unsloth Studio and llama.cpp versions, model, quant, engine, context, KV
  cache, GPU layers, slots, speculative decoding, GPU memory mode, prompt, thinking, Max tokens,
  prefill, requests at once or the workload's settings, and rounds. A value that differs from the
  first run's is marked with ≠, and its row says **differs**. Rows no run has a value for are left
  out.
- **Medians of each run's counted rounds** has a row for every measurement of the workload, the
  servers' numbers and Model Duel's each in their own row, as in the table. The best value is
  starred, and under each value is how the run compares with the first: "1.84× faster", "2.10×
  slower", "1.50× less energy", or "same" within half a percent. Measurements without a better
  direction, such as total time or output tokens, have no ratio and no star. **Rounds summed up
  by** switches the comparison between medians and averages too.
- When the runs did not answer the same request, a note says so and names what differs: the
  prompt, thinking, Max tokens or prefill, the number of requests at once in throughput mode, or
  the settings of a transcription or image race. These change the numbers as much as the
  hardware, so read such a comparison with care.

The address of a comparison opens it again: `#/results?compare=<run>,<run>…`, where each run is
written as its race and machine ids, `<session id>/<machine id>`. **Copy link** copies the whole
address. Browsers allow the clipboard only on https and on this computer's own address, so
elsewhere the link appears, selected, to copy by hand. A link to a run whose race was deleted
opens the others and says how many are left out. **Close** closes the comparison and keeps what
is ticked.

### History of a machine

**History**, after the machine's name in a row or under a run in a comparison, shows every
finished run of that machine with the same model, quant and engine, oldest to newest. Ticked by
default, **Same prompt** and **Same thinking** keep only the runs asked the same thing as the run
you started from, and **Same KV cache** only the runs whose model ran the same KV cache type (the
default and f16 are the same); untick them to take in the others, for example to see what moving
from f16 to q4_0 did. Throughput adds **Same requests at once**,
and transcription and image races have **Same settings** instead. When the run you started from
was a [standard test](#standard-tests), **Standard tests only**, ticked by default, keeps out runs
that were asked or loaded differently, so a run with speculative decoding on cannot pass for the
machine getting faster.

- A chart for each headline number shows one point per run in race order: decode speed and time
  to first token for text, aggregate speed and the median request's time to first token for
  throughput, the real-time factor for transcription, and denoising speed for images. A filled
  dot is the number as the machine's server reported it; a hollow dot is Model Duel's own
  measurement, for a run whose server gave none. Hovering a point shows its value, date and
  source, and clicking it opens its race.
- Above each chart, the latest run is set against the best: "Latest 59.3 tok/s on 2026-10-21 is
  51% slower than the best, 121.6 tok/s on 2026-10-14." Like the headlines, this uses the servers'
  numbers only when every run has one, and Model Duel's measurements otherwise, and says which.
- A dashed, numbered line on the charts comes before each run that changed something, and
  **What changed** lists it under the charts: Unsloth Studio or llama.cpp versions, the system,
  GPU or platform, the GPU memory mode, KV cache, context, GPU layers, slots or speculative
  decoding, and what the run was asked when the history takes in any prompt. Each line reads like
  "llama.cpp b9601 → b9650 on 2026-10-02", followed by how the numbers moved from the run before:
  "Decode speed 121.6 tok/s → 61.1 tok/s, 50% slower". A version that one of the two runs does not
  know, because the machine was not probed, is not counted as a change. Ollama, vLLM and SGLang
  versions count too. LM Studio does not report its version, so for LM Studio machines only the
  settings show.
- **Every run** lists the runs newest first with their numbers, where each came from, and the
  number of the change they came with. The date opens the race.

The address `#/results?history=<session id>/<machine id>` opens a history again; **Copy link**
copies it. A comparison and a history can be open at once.

### Send a run to a results service

Runs go to **LLM Bench** (https://llm-bench.selfhostapps.com), the public results site for Model
Duel, which shows them without names. Model Duel sends a run there only when you ask, one row at a
time, and to no other service.

1. Sign in at https://llm-bench.selfhostapps.com/account with Google and make a token.
2. On **Results**, press **Results service** and paste the token.
3. Press **Send** at the start of a row. The dialog shows the record exactly as it will be sent.
4. Press **Send to llm-bench.selfhostapps.com**. The row's button then reads **Sent ✓**; sending
   again replaces the record there.

LLM Bench takes runs with a **standard prompt** only, so every result there answered the same
request: a text preset (Short, Puzzle, Code, Fixed length, 8K or 32K), an image preset with no
negative prompt, or the bundled LibriSpeech clip, alone or as **Long audio**. A race with your own
prompt, image prompt or audio shows what would go, but its **Send** button reads **Not a standard
prompt**. The record names the preset and carries its text, so anyone can read what was asked;
the 8K and 32K texts and the audio are too long to carry and go by name.

A record holds the hardware, the model and how it was loaded, the race's settings (prompt,
thinking and effort, Max tokens, prefill, sampling) and every measurement with its per-round
values, both the servers' and Model Duel's. It never holds API keys or tokens, your name, machine
names, addresses or notes, your own prompts, answers or thinking, or file names or paths. Every record is signed
with a key made on this computer, so LLM Bench can tell it was not changed on the way and let only
you replace your records; the private key never leaves `data/share.json`.
[docs/share-api.md](docs/share-api.md) describes what LLM Bench receives and how it checks it.

## Security

Model Duel is built to run on a home or office network you trust. [SECURITY.md](SECURITY.md) has
the full picture and how to report a vulnerability.

- **Who can open it.** `npm start` binds to 127.0.0.1, so only this computer can open the page;
  `--host` opens it wider and prints a warning. In Docker, the `ports` line of
  `docker-compose.yml` decides the same, and it starts as this computer only.
- **Password.** Set `DUEL_PASSWORD` (8 characters or more), or `DUEL_PASSWORD_FILE` for a Docker
  secret, and the app asks for it before anything else. In Docker, keep it in `.env`, not in
  `docker-compose.yml`. Set one before opening the app to your
  network. Sessions last 30 days in an HttpOnly, SameSite=Strict cookie; a restart keeps them,
  signing out ends that session even where a copy of its cookie is used, and a new password ends
  them all. Ten wrong passwords from one address (or one IPv6 /64) make it wait 15 minutes, and
  after a hundred wrong passwords from all addresses every check slows down. The password travels
  over plain HTTP on your network, like everything else, so for access from outside use a VPN or an
  HTTPS reverse proxy. Behind a proxy, set `DUEL_TRUST_PROXY` to its address (or `1`), so the
  limits count each client's own address and the cookie is marked Secure.
- **API keys** live in `data/machines.json`, readable by your user only (mode 600). They never
  reach the browser, the logs, a result file or an export; the app shows only `sk-unsloth-…1234`.
  A key goes only to the address it was saved with: changing a machine's address, or asking a
  provider's models from another address, needs the key typed again. A cloud key goes only to its
  own provider, over HTTPS unless the address says otherwise.
- **Web pages cannot use it.** It answers only requests addressed to localhost, an IP address or
  this computer's name, which stops DNS rebinding; `--allow-host` or `DUEL_ALLOW_HOSTS` adds a
  name. Requests that change anything are refused when a browser says another site made them.
  Every answer carries a strict Content-Security-Policy, and no other site can frame the page.
- **Graded code.** A HumanEval answer's Python runs in Pyodide (WebAssembly) in a child process
  started with Node's permission model: it reads only Pyodide's own files, writes no file, starts
  no process or worker, has code generation from strings turned off and an empty environment, and
  is killed after 10 seconds. The bridges from Python to JavaScript are removed. Node 22's
  permission model cannot block the network, so code that found another way into JavaScript could
  still connect out; grade answers from servers you trust.
- **Untrusted answers.** What machines, providers and the results service send is read with size
  limits and never shown as HTML in the app's own page. A page a model wrote runs only when you
  press **Run the pages**, in a sandboxed frame with an origin of its own: it cannot read the app
  or its cookie, cannot reach this server, and may load scripts only from the public module CDNs
  (see [Check the code](#check-the-code)). A stream larger than any real answer is stopped, and a race keeps
  at most about 64 MB of raw token events, so no machine can make a race too large to save. A key a
  server echoes back is masked before the page sees it. CSV exports cannot carry spreadsheet
  formulas, and Markdown exports carry no HTML or links from machines, bare addresses included.
- **Sending a record** needs your click and a confirmation showing the record. The server builds
  it, so the page cannot slip anything else in. It goes to LLM Bench only, over https, with no name
  and none of your own prompts; redirects are not followed, and only a short message, an id and a link on LLM Bench's
  own host are read back. The signing key and your LLM Bench token stay in `data/share.json` (mode
  600).
- **Docker.** The image holds no data and no keys, and no npm or other package manager. The
  container runs as an unprivileged user, with no Linux capabilities, a read-only file system
  apart from its data volume, a process limit and rotated logs. On Linux, use Docker Engine 28 or
  newer: older versions let other devices on the same network segment reach a container's own
  address even when the port is published on 127.0.0.1, so without a password they could open the
  app.
- **Disk.** Uploaded audio is kept within 2 GB and 50 files, the oldest going first.
- **Your network.** Unsloth's LAN access is plain HTTP, so anyone on the same network can read the
  traffic, including the key. Use it on a network you trust.

## Commands

| Command                                                 | What it does                                                         |
| ------------------------------------------------------- | -------------------------------------------------------------------- |
| `npm run build`                                         | Builds the page and the controller                                   |
| `npm start`                                             | Serves the build. Options: `--port`, `--host`, `--data-dir`, `--allow-host`, or the environment variables `npm start -- --help` lists |
| `docker compose up -d --build`                          | Builds the image and runs the app in Docker on http://localhost:3000 |
| `npm run smoke -- --url <address>`                      | Checks a running app: health, page, headers, host and cross-site refusals, password, API. Set `SMOKE_PASSWORD` when it has one |
| `npm run smoke:browser`                                 | Opens every tab of a running app in Chrome (`SMOKE_URL`, `SMOKE_PASSWORD`) and fails on script errors or blocked content |
| `npm run smoke:docker`                                  | Builds the image, runs it on a spare port without and with a password, smoke-tests it and removes it; `-- --browser` adds the browser checks |
| `npm run dev`                                           | Vite on port 3000 with hot reload, API on 3001                       |
| `npm run typecheck`, `npm run lint`, `npm run format`   | TypeScript, ESLint and Prettier                                      |
| `npm test`                                              | Unit and integration tests                                           |
| `npm run test:e2e`                                      | Builds, then runs the browser tests against the app and its test servers on ports 3100, 3101, 18891, 18892, 18911 to 18913 and 18915 |
| `npm run record:probe -- --url <address> --name <name>` | Probes a machine and saves a fixture; key from `UNSLOTH_API_KEY`     |
| `npm run record -- --machine <name> --effort low`       | Streams one prompt from a saved machine into `fixtures/streams/`, without the key |
| `npm run verify-result -- <file>`                       | Checks result files against the format and their checksum            |
| `npm run result-schema`                                 | Rewrites the JSON Schemas in `docs/` from the formats' definitions   |

## Development and tests

`npm run dev` serves the page with hot reload on port 3000 and the API on 3001. Measure with
`npm start` only: the dev server shows a banner, because hot reload makes timings noisy.

The automated tests need no GPU and no cloud key. `test-servers/` holds stand-ins for Unsloth
Studio, LM Studio, Ollama, llama-server and vLLM, the three cloud providers and a results service,
which answer as the real ones do, with shapes taken from their source, their documentation and
recordings of real machines in `fixtures/`. Only the tests start them: they are not part of the
build, the Docker image or the app. `npm test` runs the unit and integration tests, and
`npm run test:e2e` the browser tests, which race the stand-ins through the production build, and
sign in to a second copy of the app that has a password. They use ports 3100 and 3101; when
something else does, move them with `E2E_APP_PORT` and `E2E_AUTH_APP_PORT`.

The smoke tests check a real install instead, with no stand-ins: `npm run smoke` and
`npm run smoke:browser` only read, so they are safe against your own machines, and
`npm run smoke:docker` checks the Docker setup from a clean build. Continuous integration runs the
checks, the tests and the Docker smoke test on every push, CodeQL on every change to `main`, and
Dependabot keeps npm packages, the Node image and the workflow actions up to date.

## Troubleshooting

- **"Nothing is listening at …"**: Unsloth is not running, LAN access is off, or the port is
  wrong.
- **"… did not answer in time"**: wrong IP address, different network, or a firewall.
- **"The connection to … was cut off."**: something accepted the connection and dropped it. On a
  Mac this is usually the macOS firewall: allow incoming connections for Unsloth under System
  Settings → Network → Firewall → Options.
- **"The API key was rejected."**: the key was deleted or mistyped. Create a new one and paste
  it with **Edit**.
- **"Model Duel refuses changes asked for by another web site."**: the browser said the request
  came from a page on another host. Either a page you visited really tried to use Model Duel, or
  something between your browser and Model Duel changed the Host header: a reverse proxy must pass
  it through unchanged (nginx: `proxy_set_header Host $host;`). Opening Model Duel directly at its
  own address always works.
- **A model is missing from the Models tab**: it is partly downloaded, or it is an image or video
  model. Finish the download in Unsloth, then press **Refresh** on the pane.
- **"Load of … failed."**: the message after it is Unsloth's own. A load that loses its connection
  may still finish on the machine; press **Refresh** to see.
- **A red banner says the page and the server come from different builds**, or a pane says the
  server is probably older than the page: the app was rebuilt while it kept running. Stop it and
  start it again with `npm start`, then reload the page.
- **"No model is loaded on …"**: load one on the **Models** tab first.
- **"… sent nothing for 120 s, so the run was stopped."**: Unsloth stopped sending in the middle
  of a run. Check the machine; it may have gone to sleep or run out of memory.
- **"The stream from … broke after N chunks"**: the connection dropped during the run, for
  example because of Wi-Fi or an Unsloth restart.
- **"Unsloth reported: …"**: the message after it is Unsloth's own, for example that the context
  is full. Shorten the prompt, lower **Max tokens**, or load the model with a longer context.
- **The network adds tens of milliseconds to the first token**: Wi-Fi delay varies a lot, and
  power saving on the machine's Wi-Fi is a common cause. For benchmarks, turn power saving off (on
  Linux, `sudo iw dev <wifi> set power_save off`) or use Ethernet. Decode speed is not affected.
- **Chunks arrive in groups, with uneven gaps between them**: speculative decoding is on, and the
  tokens it keeps arrive together. The notes under the table say how many drafts Unsloth kept.
  Load the model with speculative decoding off to compare machines like for like.
- **`npm run dev` says "Port 3000 is already in use"**: `npm start` or the Docker container is
  still running. Stop it first.
- **"Enter the API key again: a saved key goes only to the address it was saved with."**: you
  changed a machine's address. Type its key again, or remove the key if the new address needs
  none.
- **The page asks for a password**: the app was started with `DUEL_PASSWORD`. **"Too many wrong
  passwords"** means ten wrong tries from your address; wait 15 minutes. To change the password,
  change `DUEL_PASSWORD` and restart, which signs everyone out.
- **"The password must be at least 8 characters long."** when starting: choose a longer
  `DUEL_PASSWORD`, or leave it empty for no password.
- **"… sent an answer larger than any real one."**: the address answers with far more than
  Unsloth or LM Studio ever send. Check that it is the right server.
- **Docker says the port is already allocated or in use**: something else, often `npm start`, has
  port 3000. Stop it, or change the middle number of the `ports` line in `docker-compose.yml`.
- **In Docker, "Nothing is listening at 127.0.0.1:…" or "… did not answer in time" for a server on
  the same computer**: use `host.docker.internal` as the address, turn on the server's network
  access, and on Linux open its port in the firewall to Docker's network.
- **"whisper.cpp is not installed on this machine."**: Whisper will run on the slower
  Transformers engine. Unsloth's `scripts/build_whisper_cpp.sh` builds the faster engine.
- **"… is not downloaded for gguf on …"**: download that speech model in Unsloth Studio on that
  machine, or pick one it has. Model Duel never starts a download during a race.
- **"… is not fully downloaded on …"** on the Image tab: download that quant in Unsloth Studio,
  or pick one the machine has.
- **The chat model is gone after an image race**: loading an image model unloads it. Turn on
  **Load each machine's chat model again after the race**, or load it on the **Models** tab.
- **"… cannot run GGUF speech models"**: that machine will use Transformers, so the race compares
  engines as well as hardware. Build whisper.cpp there, or pick **Transformers** for every machine.
- **Browser tests find no browser**: run `npx playwright install chromium`, or set
  `E2E_BROWSER=chromium` to force Playwright's own Chromium.

## Project layout

| Folder        | Contents                                                          |
| ------------- | ----------------------------------------------------------------- |
| `shared/`     | Types, validation, the probe classifier, the stream parser and metrics |
| `server/`     | The controller: Fastify API, Unsloth client, probe, machine store |
| `client/`     | The React app                                                     |
| `test-servers/` | Stand-in Unsloth, LM Studio, cloud and results-service servers for the tests only |
| `e2e/`        | Playwright browser tests and the launcher that starts their test servers |
| `smoke/`      | Smoke tests for a running install and for the Docker setup        |
| `scripts/`    | Build, and the probe and stream recorders                         |
| `fixtures/`   | Recorded probes, model lists and streams used by the tests        |
| `docs/phases` | One record per finished phase                                     |
| `data/`       | Your machines, probes, last loads and saved races. Not in git     |

## License

[MIT](LICENSE). Copyright (c) 2026 Mani Mohtasham.
