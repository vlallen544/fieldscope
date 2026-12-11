import argparse
import hashlib
import os
import shutil
import tempfile
from pathlib import Path
from urllib.request import urlopen

from common import CLASSES, IMPORTED_WEIGHTS, ROOT

URL = ('https://raw.githubusercontent.com/jayy-agu/Crop-Weed-Detection/'
       'faccda8e76acdf7801f69b992bb3108e3e7c18fc/best_crop_weed.pt')
SHA256 = 'b74801b18e2de8205718f7d77e41130e84dd6d7a79d6b6a500a2e316791d32ea'


def import_checkpoint(source, destination):
    with source.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != SHA256:
            raise ValueError('The checkpoint does not match the pinned GitHub file.')

    os.environ.setdefault('YOLO_CONFIG_DIR', str(ROOT / '.yolo'))
    import torch
    from torch import nn
    from ultralytics.nn import modules
    from ultralytics.nn.tasks import DetectionModel

    allowed = [nn.SiLU, nn.BatchNorm2d, nn.ModuleList, nn.Sequential, nn.Conv2d, nn.Identity,
               nn.MaxPool2d, nn.Upsample, modules.Bottleneck, modules.C2f, modules.DFL,
               modules.SPPF, modules.Concat, modules.Conv, modules.Detect, DetectionModel]
    with torch.serialization.safe_globals(allowed):
        checkpoint = torch.load(source, map_location='cpu', weights_only=True)
    model = checkpoint['model']
    if not isinstance(model, DetectionModel):
        raise ValueError('The imported checkpoint must be an Ultralytics detection model.')
    names = {int(index): str(name).lower().removesuffix('s') for index, name in model.names.items()}
    if sorted(names.values()) != sorted(CLASSES.values()):
        raise ValueError(f'Unexpected crop and weed classes: {names}')
    model.names = names
    image_size = int(checkpoint.get('train_args', {}).get('imgsz', 640))

    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as temp:
        output = Path(temp) / 'checkpoint.pt'
        torch.save({'model': model.eval(), 'train_args': {'task': 'detect', 'imgsz': image_size}}, output)
        output.replace(destination)
    print(f'Imported YOLOv8s ({names}, input {image_size}px) to {destination}')


def main():
    parser = argparse.ArgumentParser(description='Import the pinned jayy-agu Crop-Weed-Detection checkpoint.')
    parser.add_argument('--source', type=Path, help='Use a previously downloaded best_crop_weed.pt file.')
    args = parser.parse_args()
    if args.source:
        import_checkpoint(args.source, IMPORTED_WEIGHTS)
        return
    with tempfile.TemporaryDirectory() as temp:
        source = Path(temp) / 'best_crop_weed.pt'
        with urlopen(URL, timeout=90) as response, source.open('wb') as stream:
            shutil.copyfileobj(response, stream)
        import_checkpoint(source, IMPORTED_WEIGHTS)


if __name__ == '__main__':
    main()
