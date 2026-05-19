# Docker & Deployment — How It All Works

## Table of Contents

1. [What is Docker?](#1-what-is-docker)
2. [Key Docker Concepts](#2-key-docker-concepts)
3. [The Dockerfile Explained](#3-the-dockerfile-explained)
4. [What Happens When You Deploy](#4-what-happens-when-you-deploy)
5. [Hugging Face Spaces — How It Works](#5-hugging-face-spaces--how-it-works)
6. [The Full Picture](#6-the-full-picture)

---

## 1. What is Docker?

### The Problem Docker Solves

You've built your FastAPI backend. It works perfectly on your laptop. But when you try to run it on another machine (like a Hugging Face server), things break:

- "Python 3.11 isn't installed"
- "torch version mismatch"
- "pdfplumber can't find libglib"
- "works on my machine" 🤷

Every computer has a different OS, different libraries installed, different Python versions. Your app depends on a very specific environment to work.

### The Solution: Containers

Docker lets you package your **entire environment** — your code, Python, all libraries, system dependencies — into a single portable box called a **container**.

Think of it like this:

| Concept | Analogy |
|---|---|
| Your code | The furniture in your room |
| Your laptop's OS, Python, libraries | The room itself (walls, plumbing, electricity) |
| A Docker container | A **shipping container** — you put the room AND the furniture inside it. Ship it anywhere, open it, and everything works exactly the same. |

A container is a **lightweight, isolated mini-computer** running inside a real computer. It has its own filesystem, its own installed packages, its own Python — completely independent of the host machine.

### Docker vs Virtual Machines

You might ask: "Isn't this just a virtual machine?"

```
┌──────────────────────────────────┐     ┌──────────────────────────────────┐
│         Virtual Machine          │     │         Docker Container         │
├──────────────────────────────────┤     ├──────────────────────────────────┤
│  Your App                        │     │  Your App                        │
│  Python, Libraries               │     │  Python, Libraries               │
│  Full Guest OS (Ubuntu ~2GB)     │     │  (No separate OS — shares host   │
│  Hypervisor                      │     │   kernel directly)               │
│  Host OS                         │     │  Host OS                         │
└──────────────────────────────────┘     └──────────────────────────────────┘
     Boots in minutes                         Starts in seconds
     Uses ~2-4 GB RAM                         Uses ~100-500 MB RAM
```

Docker containers share the host's OS kernel, so they're **much lighter and faster** than VMs. A container starts in seconds, not minutes.

---

## 2. Key Docker Concepts

### Image vs Container

This is the most important distinction:

| Term | What It Is | Analogy |
|---|---|---|
| **Dockerfile** | A text file with build instructions | A **recipe** for baking a cake |
| **Image** | The built result of a Dockerfile | The **baked cake** — ready to eat, but you can make copies |
| **Container** | A running instance of an image | A **slice of cake on a plate** — you're actually eating it |

- You **build** a Dockerfile → produces an **Image**
- You **run** an Image → creates a **Container**
- You can run multiple containers from the same image (like printing multiple copies of a document)

### Layers & Caching

Docker images are built in **layers**. Each instruction in the Dockerfile creates one layer:

```
Layer 5:  COPY main.py .                    ← your code (tiny, changes often)
Layer 4:  RUN python -c "...load model..."  ← SBERT model download (438 MB)
Layer 3:  RUN pip install -r requirements   ← Python packages (1+ GB)
Layer 2:  RUN apt-get install ...           ← system libraries
Layer 1:  FROM python:3.11-slim            ← base OS + Python
```

**Why layers matter:** Docker caches each layer. If you change `main.py`, Docker doesn't reinstall Python, pip packages, or re-download the model — it only rebuilds from Layer 5 onward. This is why we copy `requirements.txt` **before** copying the code — so pip install gets cached.

### Ports

Your app runs **inside** the container on port 7860. But the outside world can't reach it unless you **expose** that port. Think of it as:

```
Outside world  →  Port 7860 on host  →  Port 7860 inside container  →  Your FastAPI app
```

The `EXPOSE 7860` instruction tells Docker "this container listens on port 7860", and Hugging Face knows to route traffic there.

---

## 3. The Dockerfile Explained

Here's your Dockerfile, broken down instruction by instruction:

### `FROM python:3.11-slim`

```dockerfile
FROM python:3.11-slim
```

**What:** Starts from a pre-built image that already has Python 3.11 installed on a minimal Debian Linux.

**Why slim:** The full `python:3.11` image is ~900 MB (includes compilers, docs, dev tools you don't need). The `slim` variant is ~150 MB — just Python and the bare minimum.

**What happens behind the scenes:** Docker downloads this image from Docker Hub (a public registry of pre-built images). It becomes your "Layer 1" — the foundation everything else is built on.

---

### `RUN apt-get install ...`

```dockerfile
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        build-essential \
        libglib2.0-0 \
        libsm6 \
        libxext6 \
        libxrender-dev && \
    rm -rf /var/lib/apt/lists/*
```

**What:** Installs system-level C libraries using Debian's package manager (apt).

**Why:** `pdfplumber` uses C libraries under the hood to parse PDFs. Without these, it crashes with "shared library not found" errors. These are things that come pre-installed on your laptop but don't exist in the bare `python:3.11-slim` image.

| Package | Why It's Needed |
|---|---|
| `build-essential` | C compiler — needed to compile some Python packages from source |
| `libglib2.0-0` | Core C library used by PDF/image processing libraries |
| `libsm6`, `libxext6`, `libxrender-dev` | X11 rendering libraries (some PDF tools depend on these) |

**`rm -rf /var/lib/apt/lists/*`** — Deletes the apt package cache after installing. Saves ~30 MB in the final image. No point keeping download metadata around.

**`--no-install-recommends`** — Only install what's strictly required, skip "recommended" extras. Keeps image smaller.

---

### `RUN useradd -m -u 1000 user` + `USER user`

```dockerfile
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH
```

**What:** Creates a non-root user and switches to it.

**Why:** Hugging Face Spaces **requires** containers to run as a user with UID 1000 (not root). This is a security practice — if someone exploits your app, they can't do root-level damage.

| Instruction | Meaning |
|---|---|
| `useradd -m -u 1000 user` | Create user named "user" with UID 1000, with a home directory (`-m`) |
| `USER user` | All subsequent commands run as this user, not root |
| `ENV HOME=/home/user` | Set the HOME environment variable |
| `PATH=/home/user/.local/bin:$PATH` | Add user's local bin to PATH so `pip install --user` packages are found |

---

### `WORKDIR $HOME/app`

```dockerfile
WORKDIR $HOME/app
```

**What:** Sets the working directory inside the container to `/home/user/app`.

**Why:** Like `cd` but for Docker. All subsequent `COPY` and `RUN` commands happen relative to this directory. If the directory doesn't exist, Docker creates it.

---

### `COPY requirements.txt` + `pip install`

```dockerfile
COPY --chown=user:user requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt
```

**What:** Copies `requirements.txt` into the container and installs all Python packages.

**Why copy requirements FIRST (before code)?** This is a Docker caching trick:

```
Scenario A: Copy everything at once, then pip install
  → Change main.py → Docker rebuilds EVERYTHING including pip install (slow!)

Scenario B: Copy requirements first, pip install, then copy code
  → Change main.py → Docker uses cached pip install layer, only re-copies code (fast!)
```

Since your Python dependencies rarely change but your code changes often, this saves minutes on every rebuild.

| Flag | Purpose |
|---|---|
| `--chown=user:user` | Set file ownership to our non-root user |
| `--no-cache-dir` | Don't store pip's download cache — saves ~200 MB in the image |

---

### Pre-downloading the SBERT model

```dockerfile
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-mpnet-base-v2')"
```

**What:** Runs a one-liner Python script that loads (and therefore downloads) the SBERT model.

**Why:** When `SentenceTransformer('all-mpnet-base-v2')` runs for the first time, it downloads ~438 MB of model files from Hugging Face. By doing this at **build time**, the model gets baked into the Docker image.

Without this line:
- First API request would take **2-3 minutes** (downloading the model)
- Users would think the app is broken

With this line:
- Model is already inside the image
- App starts instantly, first request is fast

---

### `COPY` application code

```dockerfile
COPY --chown=user:user main.py .
COPY --chown=user:user extraction.py .
COPY --chown=user:user embeddings.py .
COPY --chown=user:user skill_gap.py .
```

**What:** Copies your 4 Python source files into the container.

**Why copy these last?** Because of Docker's layer caching. These files change the most frequently. By placing them as the last `COPY` instructions, all the heavy layers above (system deps, pip packages, SBERT model) stay cached when you update your code.

---

### `EXPOSE` + `CMD`

```dockerfile
EXPOSE 7860
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]
```

| Instruction | What It Does |
|---|---|
| `EXPOSE 7860` | Documents that this container listens on port 7860 (HF Spaces convention) |
| `CMD [...]` | The command that runs when the container starts |

**`--host 0.0.0.0`** — Listen on ALL network interfaces, not just localhost. Inside a container, `localhost` means "only this container". `0.0.0.0` means "accept connections from outside the container" — which is necessary for HF to route traffic to your app.

**`--port 7860`** — Hugging Face Spaces specifically expects apps on port 7860. Using any other port will result in a "no application found" error.

---

## 4. What Happens When You Deploy

Here's the exact sequence of events from `git push` to "your API is live":

### Step 1: `git push` → Code lands on HF

```
Your laptop                          Hugging Face
    │                                     │
    │── git push ──────────────────────►  │
    │   (sends Dockerfile,                │
    │    main.py, extraction.py,          │
    │    embeddings.py, skill_gap.py,     │
    │    requirements.txt)                │
    │                                     │
    │                              HF receives code,
    │                              detects Dockerfile
    │                              in the repo root
```

Hugging Face checks: "Does this repo have a `Dockerfile`?" → Yes → It triggers a Docker build.

### Step 2: Docker Build (on HF's servers)

HF's build server executes your Dockerfile line by line:

```
[Build Log]
Step 1/10 : FROM python:3.11-slim
 ---> Pulling from library/python...                    (~150 MB)

Step 2/10 : RUN apt-get update && apt-get install...
 ---> Installing system libraries...                    (~50 MB)

Step 3/10 : RUN useradd -m -u 1000 user
 ---> Creating non-root user...

Step 4/10 : COPY requirements.txt .
Step 5/10 : RUN pip install -r requirements.txt
 ---> Installing torch...                               (~800 MB)
 ---> Installing sentence-transformers...                (~50 MB)
 ---> Installing pdfplumber, scikit-learn, numpy...

Step 6/10 : RUN python -c "...SentenceTransformer..."
 ---> Downloading all-mpnet-base-v2...                   (~438 MB)

Step 7/10 : COPY main.py extraction.py embeddings.py skill_gap.py .

Step 8/10 : EXPOSE 7860
Step 9/10 : CMD ["uvicorn", "main:app", ...]

Successfully built image: abc123def
```

The output of all this is a **Docker Image** — a single file (~2-3 GB) containing everything your app needs.

### Step 3: Container Starts

HF takes the built image and **runs** it as a container:

```
docker run -p 7860:7860 your-image
```

Inside the container:
1. Uvicorn starts
2. FastAPI app initializes
3. `embeddings.py` line 23 runs: `model = SentenceTransformer("all-mpnet-base-v2")`
   - But the model is already downloaded (from build step) → loads from disk instantly
4. Server prints: `INFO: Application startup complete`
5. Listening on `0.0.0.0:7860`

### Step 4: HF Routes Traffic

```
User's browser                    HF's Reverse Proxy              Your Container
     │                                  │                               │
     │── GET /health ──────────────►    │                               │
     │   (https://AtharvNayak-          │── forward to :7860 ──────►   │
     │    Resume-Analyser.hf.space)     │                               │
     │                                  │                               │── FastAPI handles it
     │                                  │◄── {"status": "ok"} ────────│
     │◄── {"status": "ok"} ───────────│                               │
```

HF acts as a **reverse proxy**: it receives HTTPS requests at your Space URL and forwards them to port 7860 inside your container. It also handles SSL certificates, domain routing, and load balancing — you don't have to configure any of that.

---

## 5. Hugging Face Spaces — How It Works

### What Is a Space?

A Space is essentially **free hosting for ML apps**. Behind the scenes, it's just:

1. A **Git repo** on HF (like GitHub, but for ML)
2. A **build system** that detects your SDK (Docker, Gradio, Streamlit)
3. A **server** that runs your container and gives it a public URL

### Space Lifecycle

```
   ┌────────┐     git push      ┌──────────┐    auto     ┌─────────┐
   │  Code  │ ─────────────────► │ Building │ ──────────► │ Running │
   └────────┘                    └──────────┘             └─────────┘
                                      │                        │
                                 build fails              no traffic
                                      │                    for ~15 min
                                      ▼                        ▼
                                 ┌──────────┐            ┌──────────┐
                                 │  Error   │            │ Sleeping │
                                 └──────────┘            └──────────┘
                                                               │
                                                          new request
                                                               │
                                                               ▼
                                                         ┌─────────┐
                                                         │ Running │ (cold start ~30s)
                                                         └─────────┘
```

### Free Tier Limits

| Resource | Limit |
|---|---|
| CPU | 2 vCPUs |
| RAM | 16 GB |
| Disk | 50 GB |
| Sleep timeout | ~15 min of inactivity → container pauses |
| Cold start | ~30 seconds to wake up from sleep |
| Persistent storage | None (container restarts = fresh filesystem) |

**Sleep behavior:** On the free tier, if nobody hits your API for ~15 minutes, HF pauses the container to save resources. The next request triggers a **cold start** — the container restarts, model loads from disk (~30 seconds), then serves the request. Subsequent requests are fast.

### How HF Detects Your SDK

When you push code, HF looks at the `README.md` metadata:

```yaml
---
title: Resume Analyser
sdk: docker
---
```

It sees `sdk: docker` → looks for a `Dockerfile` in the repo root → builds it. If you used `sdk: gradio` it would look for an `app.py` instead.

---

## 6. The Full Picture

Here's the complete flow from your code to a user hitting the API:

```
 YOUR LAPTOP                          HUGGING FACE                         END USER
 ──────────                          ──────────────                        ────────

 backend/
 ├── main.py
 ├── extraction.py         git push
 ├── embeddings.py      ────────────►  HF Git Repo
 ├── skill_gap.py                      (stores your code)
 ├── requirements.txt                       │
 └── Dockerfile                             │ detects Dockerfile
                                            ▼
                                      Docker Build Server
                                      (executes Dockerfile
                                       line by line)
                                            │
                                            │ produces
                                            ▼
                                      Docker Image (~2-3 GB)
                                      (Python + torch + SBERT
                                       + your code, all baked in)
                                            │
                                            │ runs as
                                            ▼
                                      Container
                                      (uvicorn on :7860)                  Browser / Frontend
                                            │                                    │
                                            │◄── POST /analyze ────────────────│
                                            │    (resume PDF + JD fields)        │
                                            │                                    │
                                            │── extraction.py: parse PDF         │
                                            │── embeddings.py: SBERT scores      │
                                            │── skill_gap.py: match skills       │
                                            │                                    │
                                            │──── JSON response ───────────────►│
                                            │    {overall_score, matched_skills}  │
```

### Key Takeaways

1. **Docker = portable environment.** Your app runs the same everywhere because everything it needs is packaged inside the image.

2. **Dockerfile = recipe.** It describes how to build the environment step by step. Docker caches layers so rebuilds are fast.

3. **Image = snapshot.** The built result. Immutable. Can be run as many containers as needed.

4. **Container = running instance.** Your actual app serving requests. Lightweight, isolated, disposable.

5. **HF Spaces = free hosting.** Gives you a Git repo + build system + server + public URL. You just push code and it handles the rest.

6. **The SBERT model is baked into the image.** Downloaded once at build time, loaded from disk at runtime. No internet needed at request time.
