"""Report checklist completion without counting stale or unrecorded acceptance."""

import csv
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs/production-engineering"
COMPLETE = "PRODUCTION IMPLEMENTATION COMPLETE"


def read_ledger(path):
    with path.open(newline="") as stream:
        rows = list(csv.DictReader(stream))
    ids = [int(row["ID"]) for row in rows]
    if len(ids) != len(set(ids)):
        raise ValueError(f"Duplicate IDs in {path.name}")
    return {int(row["ID"]): row for row in rows}


def main():
    ledger = read_ledger(DOCS / "implementation-tracker.csv")
    config = json.loads((DOCS / "batches.json").read_text())
    acceptance = json.loads((DOCS / "acceptance-records.json").read_text())
    records = {item["id"]: item for item in acceptance["items"]}
    if len(records) != len(acceptance["items"]):
        raise ValueError("Duplicate acceptance records")
    if config["target"] != 767 or len(ledger) != config["target"]:
        raise ValueError("The tracker must retain all 767 unique target items")
    if not records.keys() <= ledger.keys():
        raise ValueError("Acceptance record is outside the target checklist")

    errors = []
    verified = set()
    for item_id, row in ledger.items():
        record = records.get(item_id)
        if record and record["topic"] != row["Topic"]:
            errors.append(f"{item_id}: acceptance topic differs from tracker")
            continue
        if record and record["state"] != row["Execution state"]:
            errors.append(f"{item_id}: acceptance and tracker states differ")
        if row["Execution state"] != COMPLETE:
            continue
        if (
            not record
            or not record.get("evidence")
            or not record.get("sourceDigests")
        ):
            errors.append(f"{item_id}: completion lacks evidence or source digests")
            continue
        unchanged = True
        for name, expected in record["sourceDigests"].items():
            source = (ROOT / name).resolve()
            if not source.is_relative_to(ROOT) or not source.is_file():
                errors.append(f"{item_id}: invalid recorded source {name}")
                unchanged = False
            elif hashlib.sha256(source.read_bytes()).hexdigest() != expected:
                errors.append(f"{item_id}: recorded source changed: {name}")
                unchanged = False
        if unchanged and record["state"] == COMPLETE:
            verified.add(item_id)

    batches = []
    assigned = set()
    for batch in config["batches"]:
        ids = set(batch["ids"])
        if (
            len(ids) != len(batch["ids"])
            or ids & assigned
            or not ids <= ledger.keys()
        ):
            raise ValueError("Batch membership contains duplicate or unknown IDs")
        assigned.update(ids)
        batch_path = DOCS / f"batch-{batch['batch']:02}.csv"
        rows = read_ledger(batch_path) if batch_path.exists() else {}
        if rows and rows.keys() != ids:
            raise ValueError("Batch ledger membership differs from batches.json")
        for item_id, row in rows.items():
            states = {row["State"], ledger[item_id]["Execution state"]}
            if len(states) > 1 and states & {COMPLETE, "REVALIDATION PENDING"}:
                errors.append(f"{item_id}: batch and tracker completion states differ")
        batches.append({
            "batch": batch["batch"],
            "total": len(ids),
            "verifiedComplete": len(ids & verified),
        })
    if assigned != ledger.keys():
        raise ValueError("Batches must cover the complete target checklist")

    print(json.dumps({
        "status": "CONSISTENT" if not errors else "INCONSISTENT",
        "target": len(ledger),
        "verifiedImplementationComplete": len(verified),
        "remaining": len(ledger) - len(verified),
        "productReleaseApproved": acceptance["productReleaseApproved"],
        "recordedStates": dict(Counter(
            row["Execution state"].split(" — ")[0] for row in ledger.values()
        )),
        "batches": batches,
        "errors": errors,
        "scope": (
            "Recorded item acceptance with matching local source hashes; "
            "this does not rerun tests or verify hosted deployment."
        ),
    }, indent=2))
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
