"""Explicit online setup for the isolated WorkSet experiment. Never reads photos."""
import argparse
import hashlib
import urllib.request
from pathlib import Path

MODELS = {
    "PP-OCRv5_mobile_det": ("0d63e78e2b680928f6b1747d76a08db6e645efb7", "afa1820cb16c1fd0dad589d0f8b389139061c1ef6d68019685fd07be997dda5b"),
    "en_PP-OCRv5_mobile_rec": ("267c36e24c331595590fe7bd72bde2436fd286f2", "3ec8a97ed6cefe8568d3e2ee90bb193299b566a7661aa4fd52d224b96b59f66b"),
}
FILES = ("config.json", "inference.json", "inference.yml", "inference.pdiparams")
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def verify_weights(root):
    for name, (_, expected) in MODELS.items():
        directory = root / name
        for file in FILES:
            if not (directory / file).is_file():
                raise RuntimeError(f"Missing local asset: {name}/{file}")
        if digest(directory / "inference.pdiparams") != expected:
            raise RuntimeError(f"Model weight checksum mismatch: {name}")
    return {name: {file: digest(root/name/file) for file in FILES} for name in MODELS}
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", type=Path, required=True)
    args = parser.parse_args()
    for name, (revision, expected) in MODELS.items():
        directory = args.models / name
        directory.mkdir(parents=True, exist_ok=True)
        for file in FILES:
            path = directory / file
            if path.is_file():
                if file == "inference.pdiparams" and digest(path) != expected:
                    raise RuntimeError(f"Existing weight checksum mismatch: {path}")
                continue
            url = f"https://huggingface.co/PaddlePaddle/{name}/resolve/{revision}/{file}"
            with urllib.request.urlopen(url, timeout=120) as response:
                data = response.read(20*1024*1024+1)
            if len(data) > 20*1024*1024:
                raise RuntimeError("Unexpected model asset size")
            if file == "inference.pdiparams" and hashlib.sha256(data).hexdigest() != expected:
                raise RuntimeError(f"Downloaded weight checksum mismatch: {name}")
            temp = path.with_suffix(path.suffix+".part")
            temp.write_bytes(data)
            temp.replace(path)
    print(verify_weights(args.models))
if __name__ == "__main__":
    main()
