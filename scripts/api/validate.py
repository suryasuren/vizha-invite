"""Validate the generated OpenAPI artifact offline against pinned OAI schemas."""

import copy
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REPORT = ROOT / "performance-results/api/openapi-validation.json"
REPORT.parent.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps({"status": "INCOMPLETE"}))

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource
from referencing.exceptions import NoSuchResource


def refuse_remote(uri):
    raise NoSuchResource(ref=uri)


vendor = ROOT / "scripts/api/vendor"
manifest = json.loads((vendor / "manifest.json").read_text())
resources = []
for name, expected in manifest.items():
    raw = (vendor / name).read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected["sha256"]:
        raise ValueError("Pinned OpenAPI validation schema changed: " + name)
    schema = json.loads(raw)
    if schema["$id"] != expected["source"]:
        raise ValueError("OpenAPI validation schema identity changed: " + name)
    resources.append((schema["$id"], Resource.from_contents(schema)))
formats = FormatChecker()
if not {"uri", "uri-reference", "email"} <= set(formats.checkers):
    raise RuntimeError("Install scripts/api/requirements.txt including format extras")
registry = Registry(retrieve=refuse_remote).with_resources(resources)
validator = Draft202012Validator(
    json.loads((vendor / "schema-base.json").read_text()),
    registry=registry,
    format_checker=formats,
)
artifact = ROOT / "docs/api/openapi.json"
document = json.loads(artifact.read_text())
errors = list(validator.iter_errors(document))
if errors:
    REPORT.write_text(json.dumps({
        "status": "FAIL",
        "errors": [{"path": list(error.absolute_path), "validator": error.validator}
                   for error in errors],
    }, indent=2))
    raise SystemExit("OpenAPI validation failed; inspect the validation report")

# A valid document alone cannot prove the dialect and format validators are active.
invalid_version = copy.deepcopy(document)
invalid_version["openapi"] = "9.0.0"
invalid_schema = copy.deepcopy(document)
invalid_schema["components"]["schemas"]["InvalidProbe"] = {"type": "not-a-type"}
invalid_uri = copy.deepcopy(document)
invalid_uri["externalDocs"] = {"url": "not a valid URI"}
for name, value in [("OpenAPI version", invalid_version),
                    ("JSON Schema dialect", invalid_schema),
                    ("URI format", invalid_uri)]:
    if not list(validator.iter_errors(value)):
        REPORT.write_text(json.dumps({"status": "FAIL", "undetectedProbe": name}))
        raise SystemExit("OpenAPI validator failed its negative probe: " + name)

result = {
    "status": "PASS",
    "artifactSha256": hashlib.sha256(artifact.read_bytes()).hexdigest(),
    "schema": manifest["schema-base.json"]["source"],
    "offline": True,
    "formatValidation": True,
    "negativeProbes": 3,
    "operations": sum(len(operations) for operations in document["paths"].values()),
    "schemas": len(document["components"]["schemas"]),
}
REPORT.write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result))
