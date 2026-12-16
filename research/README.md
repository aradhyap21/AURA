# Research and v1 pipeline

Everything here pre-dates the web product and is **not used by the live app** (see ADR 0007 and 0009). It is kept for the research record and as a source of ideas.

| Folder | Contents |
|---|---|
| `pipeline_v1/` | The original Streamlit-era modules: PDF extraction, BART summariser, notes, question/MCQ generation, active recall, adaptive engine (4-level Bloom), topic graph, remediation, NIM-based services. Models live in `legacy_models.py` |
| `pipeline_v1/tests/` | Unit and property tests (pytest + hypothesis) |
| `training/` | `train_bart.py`, `train_t5.py`, `infer_bart.py`, `evaluate_models.py` |
| `dataset/` | Scrapers and builders for the training dataset (formerly `AURA_dataset/`) |
| `explainer/` | T5 explanation engine (`AURAExplainer`) |
| `diagrams/` | `gen_diagrams.py` and the report figures it produces |

## Running

```bash
pip install -r research/requirements.txt      # installs torch and transformers: large
python -m pytest research/pipeline_v1/tests   # from the repo root
```

`research/pipeline_v1/conftest.py` puts the flat v1 modules on `sys.path`, so the tests run from the repository root. `test_summarizer.py` and `test_question_generator.py` need `torch`/`transformers`; `test_notes_generator.py` needs NLTK's `punkt_tab` data (`python -m nltk.downloader punkt_tab`).

NIM-based modules (`gemini_enhancer.py`, `notes_service.py`, `question_service.py`, `topic_enhancer.py`) read the key from the `NVIDIA_API_KEY` environment variable through `nim_client.py`.

Training scripts use paths relative to the working directory (for example `./bart-finetuned`); run them from where you want the weights written. Weights are git-ignored.
