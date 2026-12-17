"""Shared NVIDIA NIM client. The API key is read from the NVIDIA_API_KEY env var."""
import os

from openai import OpenAI

_client = None


def get_client() -> OpenAI:
    global _client
    if _client is None:
        key = os.environ.get("NVIDIA_API_KEY")
        if not key:
            raise RuntimeError(
                "NVIDIA_API_KEY is not set. Copy .env.example to .env, add your key "
                "from https://build.nvidia.com and export it before running."
            )
        _client = OpenAI(base_url="https://integrate.api.nvidia.com/v1", api_key=key)
    return _client
