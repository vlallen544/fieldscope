from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / 'data' / 'weedcrop'
WEIGHTS = ROOT / 'models' / 'best.pt'
IMPORTED_WEIGHTS = ROOT / 'models' / 'crop-weed-yolov8s.pt'
PRETRAINED = ROOT / 'models' / 'yolo11n.pt'
CLASSES = {0: 'crop', 1: 'weed'}


def select_device(requested):
    if requested == 'cpu':
        return 'cpu'

    import torch

    if torch.cuda.is_available():
        index = 0 if requested == 'auto' else int(requested)
        try:
            torch.ones(1, device=f'cuda:{index}').add_(1).item()
        except (RuntimeError, AssertionError) as error:
            raise RuntimeError('CUDA is visible but unusable. Check the NVIDIA driver and install the CUDA 12.8 PyTorch build.') from error
        return index
    if requested != 'auto':
        raise RuntimeError('CUDA is unavailable. Check nvidia-smi and run the CUDA setup command in README.md.')
    return 'cpu'
