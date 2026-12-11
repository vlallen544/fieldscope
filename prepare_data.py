import argparse
import hashlib
import shutil
import tempfile
from collections import Counter
from pathlib import Path, PurePosixPath
from urllib.request import urlopen
from zipfile import ZipFile

import yaml

from common import CLASSES, DATA_DIR

URL = 'https://huggingface.co/datasets/Sa-m/cropsVSweed/resolve/main/Crops_data.zip'
SHA256 = '8508a9b26a7e97cff5b61c55650b99a8a463a613d7c3f299f63324aaccb1ccef'
SPLITS = {'train': 'train', 'valid': 'val', 'test': 'test'}
EXPECTED = {'train': 2469, 'val': 235, 'test': 118}


def prepare(archive_path, output):
    with archive_path.open('rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != SHA256:
            raise ValueError('Dataset checksum mismatch. Download a fresh copy from the link in README.md.')
    counts = Counter()
    source_splits = {}
    with tempfile.TemporaryDirectory(dir=output.parent) as temp, ZipFile(archive_path) as archive:
        staging = Path(temp) / output.name
        for split in SPLITS.values():
            for folder in ('images', 'labels'):
                (staging / folder / split).mkdir(parents=True)
        members = set(archive.namelist())
        for entry in archive.infolist():
            path = PurePosixPath(entry.filename)
            if len(path.parts) != 3 or path.parts[0] not in SPLITS or path.parts[1] != 'images' or path.suffix != '.jpg':
                continue
            original_split = path.parts[0]
            split = SPLITS[original_split]
            original_name = path.name.split('.rf.')[0]
            if source_splits.setdefault(original_name, split) != split:
                raise ValueError(f'Source photo appears in multiple splits: {original_name}')
            label = f'{original_split}/labels/{path.stem}.txt'
            if label not in members:
                raise ValueError(f'Missing label file for {path.name}')
            for source_name, destination in ((entry.filename, staging / 'images' / split / path.name),
                                             (label, staging / 'labels' / split / f'{path.stem}.txt')):
                with archive.open(source_name) as source, destination.open('wb') as target:
                    shutil.copyfileobj(source, target)
            counts[split] += 1
        if counts != EXPECTED:
            raise ValueError(f'Unexpected dataset split counts: {dict(counts)}')
        config = {split: f'images/{split}' for split in ('train', 'val', 'test')}
        config['names'] = CLASSES
        (staging / 'dataset.yaml').write_text(yaml.safe_dump(config, sort_keys=False), encoding='utf-8')
        staging.rename(output)
    print(f'Prepared {output}: {dict(counts)}')


def main():
    parser = argparse.ArgumentParser(description='Download and prepare the WeedCrop YOLO dataset.')
    parser.add_argument('--archive', type=Path, help='Use a previously downloaded Crops_data.zip.')
    parser.add_argument('--output', type=Path, default=DATA_DIR)
    args = parser.parse_args()
    output = args.output.resolve()
    if (output / 'dataset.yaml').is_file():
        print(f'Dataset already prepared: {output}')
        return
    if output.exists():
        parser.error(f'{output} already exists. Choose an empty path with --output.')
    output.parent.mkdir(parents=True, exist_ok=True)
    if args.archive:
        prepare(args.archive, output)
        return
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        archive_path = Path(temp) / 'Crops_data.zip'
        print('Downloading WeedCrop (264 MB)...', flush=True)
        with urlopen(URL, timeout=90) as response, archive_path.open('wb') as target:
            shutil.copyfileobj(response, target)
        prepare(archive_path, output)


if __name__ == '__main__':
    main()
