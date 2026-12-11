import argparse
import json
import os
import shutil
from datetime import datetime
from pathlib import Path
from tempfile import NamedTemporaryFile

import yaml

from common import CLASSES, DATA_DIR, PRETRAINED, ROOT, WEIGHTS, select_device


def publish(source, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=destination.parent, delete=False) as temporary:
        temporary_path = Path(temporary.name)
    try:
        shutil.copyfile(source, temporary_path)
        os.replace(temporary_path, destination)
    finally:
        temporary_path.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description='Train YOLO to detect crops and weeds, then evaluate its best checkpoint.')
    parser.add_argument('--data', type=Path, default=DATA_DIR / 'dataset.yaml')
    parser.add_argument('--model', default=str(PRETRAINED) if PRETRAINED.is_file() else 'yolo11n.pt',
                        help='YOLO starting weights or path to an existing checkpoint.')
    parser.add_argument('--epochs', type=int, default=100)
    parser.add_argument('--patience', type=int, default=15)
    parser.add_argument('--imgsz', type=int, default=640)
    parser.add_argument('--batch', type=int, default=None)
    parser.add_argument('--device', choices=['auto', '0', 'cpu'], default='auto')
    parser.add_argument('--workers', type=int, default=2)
    parser.add_argument('--fraction', type=float, default=1.0, help='Use a smaller portion of training photos for a quick run.')
    parser.add_argument('--output', type=Path, default=WEIGHTS)
    parser.add_argument('--name', default='weedcrop')
    args = parser.parse_args()
    if args.epochs < 1 or args.patience < 1 or args.workers < 0 or not 0 < args.fraction <= 1:
        parser.error('Use positive epochs and patience, nonnegative workers and a fraction from 0 (exclusive) to 1.')
    if (args.batch is not None and args.batch < 1) or args.imgsz < 128 or args.imgsz % 32:
        parser.error('Use a positive batch and image size of at least 128 divisible by 32.')
    if not args.data.is_file():
        parser.error(f'Dataset config missing: {args.data}. Run prepare_data.py first.')
    data = yaml.safe_load(args.data.read_text(encoding='utf-8'))
    names = data.get('names')
    if isinstance(names, list):
        names = dict(enumerate(names))
    if names != CLASSES or not all(data.get(split) for split in ('train', 'val', 'test')):
        parser.error('Dataset must define train, val and test, with class 0 crop and class 1 weed.')

    os.environ.setdefault('YOLO_CONFIG_DIR', str(ROOT / '.yolo'))
    from ultralytics import YOLO, settings

    settings.update({'sync': False, 'tensorboard': False, 'wandb': False, 'mlflow': False})
    device = select_device(args.device)
    batch = args.batch or (4 if device == 'cpu' else 8)
    if device == 'cpu':
        import torch
        torch.set_num_threads(min(4, torch.get_num_threads()))
    print(f'Training on {device} at {args.imgsz}px with batch {batch}', flush=True)
    name = f'{args.name}-{datetime.now():%Y%m%d-%H%M%S-%f}'
    model = YOLO(args.model, task='detect')
    model.train(data=str(args.data.resolve()), epochs=args.epochs, patience=args.patience,
                imgsz=args.imgsz, batch=batch, device=device, workers=args.workers, fraction=args.fraction,
                project=str(ROOT / 'runs'), name=name, seed=42, cache=False, amp=device != 'cpu',
                degrees=10, flipud=0.5, close_mosaic=10)
    run_dir = Path(model.trainer.save_dir)
    checkpoint = run_dir / 'weights' / 'best.pt'
    if not checkpoint.is_file():
        raise RuntimeError(f'Expected best checkpoint at {checkpoint}')
    publish(checkpoint, args.output.resolve())
    print(f'Published validation-selected checkpoint to {args.output.resolve()}', flush=True)

    best = YOLO(str(checkpoint), task='detect')
    metrics = best.val(data=str(args.data.resolve()), split='test', imgsz=args.imgsz, batch=batch,
                       device=device, workers=args.workers, project=str(run_dir), name='test', plots=True)
    report = {
        'split': 'test', 'image_size': args.imgsz, 'training_fraction': args.fraction,
        'mAP50': float(metrics.box.map50), 'mAP50_95': float(metrics.box.map),
        'classes': {CLASSES[int(class_id)]: {'AP50': float(metrics.box.ap50[index]),
                                            'AP50_95': float(metrics.box.ap[index]),
                                            'precision': float(metrics.box.p[index]),
                                            'recall': float(metrics.box.r[index])}
                    for index, class_id in enumerate(metrics.box.ap_class_index)},
    }
    report_path = run_dir / 'test_metrics.json'
    report_path.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(f'Test report: {report_path}')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
