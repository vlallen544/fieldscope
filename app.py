import argparse
import base64
import io
import math
import os
from pathlib import Path
from threading import Lock

from flask import Flask, jsonify, render_template, request
from PIL import Image, ImageDraw, ImageFont, ImageOps, UnidentifiedImageError

from common import CLASSES, IMPORTED_WEIGHTS, ROOT, WEIGHTS, select_device

app = Flask(__name__, static_folder=str(ROOT / 'static'), static_url_path='/static')
app.config.update(MAX_CONTENT_LENGTH=13 * 1024 * 1024, MODEL_PATH=None, DEVICE='auto')
MAX_UPLOAD = 12 * 1024 * 1024
MAX_PIXELS = 30_000_000
model_lock = Lock()
loaded_model = None
loaded_key = None
active_key = None


def current_model():
    custom = app.config['MODEL_PATH']
    if custom:
        return custom, 'Custom model'
    if WEIGHTS.is_file():
        return WEIGHTS, 'Best trained model'
    if IMPORTED_WEIGHTS.is_file():
        return IMPORTED_WEIGHTS, 'YOLOv8s'
    return WEIGHTS, 'Model setup needed'


def checkpoint_key(path):
    return (path, path.stat().st_mtime_ns, app.config['DEVICE'])


def get_detector(key):
    global loaded_key, loaded_model
    if key != loaded_key:
        os.environ.setdefault('YOLO_CONFIG_DIR', str(ROOT / '.yolo'))
        from ultralytics import YOLO

        path, _, requested_device = key
        device = select_device(requested_device)
        if device == 'cpu':
            import torch
            torch.set_num_threads(min(4, torch.get_num_threads()))
        model = YOLO(str(path), task='detect')
        names = {index: str(name).lower().removesuffix('s') for index, name in model.names.items()}
        if sorted(names.values()) != sorted(CLASSES.values()):
            raise ValueError('Load a checkpoint with crop and weed classes.')
        size = (model.ckpt or {}).get('train_args', {}).get('imgsz', 640)
        loaded_model = (model, device, size, names)
        loaded_key = key
    return loaded_model


def detect(image, path, threshold, show_crops):
    global active_key
    with model_lock:
        key = checkpoint_key(path)
        model, device, size, names = get_detector(key)
        weed_id = next(index for index, name in names.items() if name == 'weed')
        result = model.predict(image, conf=threshold, classes=None if show_crops else [weed_id],
                               device=device, imgsz=size, max_det=300, verbose=False)[0]
        active_key = key
        return result.boxes.data.cpu().tolist(), names


def inference_error(error):
    if isinstance(error, ValueError):
        return jsonify(error=str(error)), 422
    app.logger.exception('Inference failed')
    message = str(error) if str(error).startswith('CUDA is') else 'The model could not run. Check the app terminal for details.'
    return jsonify(error=message), 500


def annotate(image, boxes, names):
    colors = {'crop': '#bbeb72', 'weed': '#ffad6b'}
    counts = {'crop': 0, 'weed': 0}
    canvas = ImageDraw.Draw(image)
    line = max(2, round(max(image.size) / 350))
    font = ImageFont.load_default(size=max(12, round(max(image.size) / 60)))
    for left, top, right, bottom, score, label in reversed(boxes):
        label = int(label)
        name = names[label]
        color = colors[name]
        counts[name] += 1
        x, y, x2, y2 = map(round, (left, top, right, bottom))
        canvas.rectangle((x, y, x2, y2), outline=color, width=line)
        text = f'{name.capitalize()} {score:.0%}'
        width = math.ceil(canvas.textlength(text, font=font)) + 10
        height = font.size + 8
        badge_x = max(0, min(x, image.width - width))
        badge_y = max(0, min(y - height, image.height - height))
        canvas.rectangle((badge_x, badge_y, badge_x + width, badge_y + height), fill=color)
        canvas.text((badge_x + 5, badge_y + 3), text, fill='#172112', font=font)
    output = io.BytesIO()
    image.save(output, 'JPEG', quality=93)
    return counts, base64.b64encode(output.getvalue()).decode('ascii')


@app.get('/')
@app.get('/idea-2')
def index():
    return render_template('index.html')


@app.get('/api/status')
def status():
    path, label = current_model()
    try:
        running = active_key == checkpoint_key(path)
    except FileNotFoundError:
        return jsonify(ready=False, running=False, model=label)
    return jsonify(ready=True, running=running, model=label)


@app.post('/api/model/start')
def start_model():
    global active_key
    path, label = current_model()
    try:
        with model_lock:
            key = checkpoint_key(path)
            if active_key != key:
                model, device, size, _ = get_detector(key)
                model.predict(Image.new('RGB', (size, size)), device=device, imgsz=size, verbose=False)
                active_key = key
    except FileNotFoundError:
        return jsonify(error='Connect a local model before starting the detector.'), 503
    except (ValueError, RuntimeError, OSError) as error:
        return inference_error(error)
    return jsonify(ready=True, running=True, model=label)


@app.post('/api/detect')
def predict():
    photo = request.files.get('image')
    if not photo:
        return jsonify(error='Choose a JPG, PNG, or WebP image.'), 400
    try:
        threshold = float(request.form.get('confidence', '0.35'))
    except ValueError:
        return jsonify(error='Confidence must be between 10% and 90%.'), 400
    if not 0.1 <= threshold <= 0.9:
        return jsonify(error='Confidence must be between 10% and 90%.'), 400
    data = photo.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        return jsonify(error='Choose an image smaller than 12 MB.'), 413
    try:
        with Image.open(io.BytesIO(data), formats=('JPEG', 'PNG', 'WEBP')) as source:
            if source.width * source.height > MAX_PIXELS:
                return jsonify(error='Choose an image under 30 megapixels.'), 413
            image = ImageOps.exif_transpose(source).convert('RGB')
            image.thumbnail((1800, 1800))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, ValueError):
        return jsonify(error='This file could not be opened as a JPG, PNG, or WebP image.'), 400
    path, label = current_model()
    if not path.is_file():
        return jsonify(error='No local model is available. See README.md for setup.'), 503
    show_crops = request.form.get('show_crops') == 'true'
    try:
        boxes, names = detect(image, path, threshold, show_crops)
        counts, encoded = annotate(image, boxes, names)
    except (ValueError, RuntimeError, OSError) as error:
        return inference_error(error)
    return jsonify(image=f'data:image/jpeg;base64,{encoded}', counts=counts, model=label, running=True)


@app.errorhandler(413)
def file_too_large(_error):
    return jsonify(error='Choose an image smaller than 12 MB.'), 413


def main():
    parser = argparse.ArgumentParser(description='Run FieldScope on this computer.')
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--model', type=Path, help='Use a specific trained FieldScope checkpoint.')
    parser.add_argument('--device', choices=['auto', '0', 'cpu'], default='auto')
    args = parser.parse_args()
    app.config.update(MODEL_PATH=args.model.resolve() if args.model else None, DEVICE=args.device)
    app.run(host='127.0.0.1', port=args.port)


if __name__ == '__main__':
    main()
