"""Tests for the agent loader."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from agents.loader import AGENT_CLASSES, load_agent_module, load_agents  # noqa: E402


def test_every_agent_is_registered():
    assert set(AGENT_CLASSES) == {
        "repository_mapper",
        "code_analyzer",
        "docgenie",
        "supervisor",
    }


@pytest.mark.parametrize("name", sorted(AGENT_CLASSES))
def test_agent_modules_load(name):
    module = load_agent_module(name)
    assert hasattr(module, AGENT_CLASSES[name])


def test_load_agents_returns_every_class():
    agents = load_agents()
    for name, class_name in AGENT_CLASSES.items():
        assert agents[name] is not None, f"{name} failed to load"
        assert agents[name].__name__ == class_name


def test_hyphenated_directories_are_importable():
    """The agent folders use hyphens, so a plain import must not be used."""
    module = load_agent_module("code_analyzer")
    assert module.__name__ == "codebase_genius_agents.code_analyzer"