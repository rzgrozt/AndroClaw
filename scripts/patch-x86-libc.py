#!/usr/bin/env python3
"""Reproduce the two reviewed glibc 2.44 internal-call adaptations. Host build tool only."""
import hashlib
import json
import struct
import sys
from pathlib import Path

ORIGINAL = "f3765df43874cc090b5bdd7776e8dc4abb97486b57b2e2503726de41495df1ca"


def patches():
    # Keep endbr64; tail-call glibc's existing *at entry, including its errno handling.
    mkdir = bytes.fromhex("f30f1efa89f24889febf9cffffff")
    unlink = bytes.fromhex("f30f1efa4889febf9cffffff31d2")
    result = {}
    for offset, target, prefix in [(0x10CBA0, 0x10CBD0, mkdir), (0x10DD70, 0x10DDA0, unlink)]:
        code = prefix + b"\xe9" + struct.pack("<i", target - offset - len(prefix) - 5)
        result[offset] = code.ljust(48, b"\x90")
    return result


def adapt(original):
    if hashlib.sha256(original).hexdigest() != ORIGINAL:
        raise ValueError("Unverified glibc binary; inspect a new release before adapting it")
    candidate = bytearray(original)
    for offset, code in patches().items():
        candidate[offset:offset + len(code)] = code
    return bytes(candidate)


if __name__ == "__main__":
    source, destination = map(Path, sys.argv[1:])
    if source.resolve() == destination.resolve():
        raise ValueError("Write a separate candidate; do not mutate the inspected original")
    candidate = adapt(source.read_bytes())
    destination.write_bytes(candidate)
    print(json.dumps({"original": ORIGINAL, "adapted": hashlib.sha256(candidate).hexdigest()}))
