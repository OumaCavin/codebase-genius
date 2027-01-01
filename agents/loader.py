"""Loader for the Codebase Genius agent suite.

The agent implementations live in directories whose names contain hyphens
(``repository-mapper``, ``docgenie-agent`` and so on). Hyphens are not legal
in Python identifiers, so ``import agents.code_analyzer`` can never resolve
them. This module imports each agent directly from its source file and
exposes the agent classes under stable, import-safe names.

Usage::

    from agents.loader import load_agents

    agents = load_agents()
    if agents["supervisor"] is not None:
        supervisor = agents["supervisor"]()
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from types import ModuleType
from typing import Dict, Optional

AGENTS_ROOT = Path(__file__).resolve().parent

#: Logical agent name -> directory that holds its ``main.py`` implementation.
AGENT_SOURCES: Dict[str, str] = {
    "repository_mapper": "repository-mapper",
    "code_analyzer": "code-analyzer",
    "docgenie": "docgenie-agent",
    "supervisor": "supervisor-agent",
}

#: Logical agent name -> class exposed by that agent module.
AGENT_CLASSES: Dict[str, str] = {
    "repository_mapper": "RepositoryMapperAgent",
    "code_analyzer": "CodeAnalyzerAgent",
    "docgenie": "DocGenieAgent",
    "supervisor": "SupervisorAgent",
}

_LOADED_MODULES: Dict[str, ModuleType] = {}


def load_agent_module(name: str) -> ModuleType:
    """Import and return the agent module registered under ``name``.

    Raises:
        KeyError: when ``name`` is not a known agent.
        ImportError: when the module file cannot be loaded.
    """
    if name in _LOADED_MODULES:
        return _LOADED_MODULES[name]

    directory = AGENT_SOURCES.get(name)
    if directory is None:
        raise KeyError(f"Unknown agent: {name}")

    source = AGENTS_ROOT / directory / "main.py"
    module_name = f"codebase_genius_agents.{name}"

    spec = importlib.util.spec_from_file_location(module_name, source)
    if spec is None or spec.loader is None:
        raise ImportError(f"Cannot build an import spec for {source}")

    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    try:
        spec.loader.exec_module(module)
    except Exception:
        sys.modules.pop(module_name, None)
        raise

    _LOADED_MODULES[name] = module
    return module


def load_agents() -> Dict[str, Optional[type]]:
    """Load every agent class.

    Returns:
        A mapping of logical agent name to its class. The value is ``None``
        when that agent could not be imported, so a single failing agent
        never prevents the others from being used.
    """
    loaded: Dict[str, Optional[type]] = {}

    for name, class_name in AGENT_CLASSES.items():
        try:
            module = load_agent_module(name)
        except Exception:
            loaded[name] = None
            continue
        loaded[name] = getattr(module, class_name, None)

    return loaded