from __future__ import annotations

from ...config import Settings
from .base import AIProvider
from .heuristic import HeuristicProvider


def get_provider(settings: Settings) -> AIProvider:
    choice = settings.ai_provider.lower()
    if choice == "nim" or (choice == "auto" and settings.nvidia_api_key):
        if settings.nvidia_api_key:
            from .nim import NimProvider

            return NimProvider(settings.nvidia_api_key, settings.nim_model, settings.nim_base_url)
    return HeuristicProvider()
