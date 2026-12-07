"""Runs each reader test once per fixture folder.

The folder comes from --fixtures-dir, else from EXPORT_FIXTURES_DIR.
"""

import os

import pytest

from fixture_files import fixture_folders


def pytest_addoption(parser):
    parser.addoption(
        "--fixtures-dir",
        default=os.environ.get("EXPORT_FIXTURES_DIR"),
        help="the folder the export specs saved their fixtures in (default: $EXPORT_FIXTURES_DIR)",
    )


@pytest.fixture(scope="session")
def fixtures_dir(request):
    return request.config.getoption("--fixtures-dir")


def pytest_generate_tests(metafunc):
    if "fixture_name" not in metafunc.fixturenames:
        return
    root = metafunc.config.getoption("--fixtures-dir")
    if not root:
        raise pytest.UsageError("Pass --fixtures-dir or set EXPORT_FIXTURES_DIR")
    names = fixture_folders(root)
    if not names:
        raise pytest.UsageError(f"No fixtures (folders with an expected.json) in {root}")
    metafunc.parametrize("fixture_name", names)
