# FieldScope

FieldScope is a classroom simulation that locates weeds in field photographs. It can run the published YOLOv8s checkpoint from Agu Jerry or a YOLO11n model you train yourself. The local Flask app draws orange weed boxes, optionally draws green crop boxes, and lets you download the annotated JPEG. Your uploads stay on your computer.

## Run locally with the GitHub model

```bash
./fieldscope.sh setup cpu
./fieldscope.sh import-model
./fieldscope.sh run
```

Open [FieldScope on localhost](http://127.0.0.1:8000), select **Start model**, then choose a photo and select **Detect weeds**. The browser starts the model through the local Flask server. The model, photos and downloads stay on your computer. To use an existing download, run `./fieldscope.sh import-model --source /path/to/best_crop_weed.pt`. On Windows, run `import_model.py` and `app.py` with the virtual environment Python shown below. [GitHub checkpoint and model credits](https://github.com/jayy-agu/Crop-Weed-Detection)

The photos included in the app are from WeedCrop. The GitHub model was trained on a different crop-and-weed dataset, so detections can vary on the included photos and on your farm. A locally trained `models/best.pt` takes priority when present.

## FieldScope interface

The main page opens the garden design. A WebGL plant rotates while you scroll and settles between the scanner panels. The navigation starts flush with the top edge and floats as you scroll. Browsers without WebGL show a static seedling. Reduced-motion settings turn off the continuous drift and falling leaves.

## Train on an RTX 5050 laptop

Use Python 3.13 and a current NVIDIA driver that supports CUDA 12.8. Check that `nvidia-smi` lists the RTX 5050. The default training profile uses mixed precision, 640-pixel images, a batch of 8 and two workers. It leaves image caching off to limit RAM use. [PyTorch CUDA 12.8 packages](https://pytorch.org/get-started/previous-versions/)

### Linux

```bash
./fieldscope.sh setup
./fieldscope.sh prepare
./fieldscope.sh train --device 0
./fieldscope.sh run
```

If Python 3.13 is installed under a different command, set `FIELDSCOPE_PYTHON` to its path before running `setup`. You can use `./fieldscope.sh setup cpu` and `./fieldscope.sh train --device cpu` on Linux for CPU training. The app uses the GPU when available and can also run with `./fieldscope.sh run --device cpu`.

### Windows PowerShell

Open PowerShell in the project folder and run these commands. They call the virtual environment's Python directly.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --index-url https://download.pytorch.org/whl/cu128 torch==2.8.0+cu128 torchvision==0.23.0+cu128
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe prepare_data.py
.\.venv\Scripts\python.exe train.py --device 0
.\.venv\Scripts\python.exe app.py
```

After the server starts, open [FieldScope on localhost](http://127.0.0.1:8000). Choose one of the three sample photos or upload your own JPG, PNG or WebP. Select **Detect weeds**, switch between **Original** and **Annotated**, and select **Download** to save the result.

## Dataset

WeedCrop contains 2,469 training images, 235 validation images and 118 test images in the YOLO export. It covers six crop species and eight weed species from field and controlled growing conditions. The training count includes augmented variants. The preparation script verifies the archive checksum, checks image–label pairs, and rejects source filenames that cross split boundaries. The split check follows the source filenames and cannot establish independence between different photos of the same planting. [YOLO archive](https://huggingface.co/datasets/Sa-m/cropsVSweed) · [Original dataset and CC BY 4.0 attribution](https://data.mendeley.com/datasets/nj4vtk4tt6/1)

If you already downloaded `Crops_data.zip`, pass `--archive /path/to/Crops_data.zip` to `prepare_data.py` or `./fieldscope.sh prepare`. The prepared images and labels are saved in `data/weedcrop/`. The app's sample photos come from its test split. The hero uses a cropped, color-adjusted sample from the same dataset.

## Early stopping and results

Training starts from the official YOLO11n weights and runs for at most 100 epochs. After a nonzero validation score is reached, training stops after 15 epochs without an improvement in validation mAP@50–95. This delay gives the model a chance to improve again. The best checkpoint for the run goes to `runs/<run>/weights/best.pt` and is copied to `models/best.pt`, which the web app loads automatically. Each run keeps its own checkpoint, curves and logs. [YOLO11](https://docs.ultralytics.com/models/yolo11/) · [Ultralytics training and early stopping](https://docs.ultralytics.com/modes/train/)

The script evaluates the selected checkpoint on the 118 held-out test images and writes `runs/<run>/test_metrics.json`. Test metrics include mean average precision across both classes, plus average precision, precision and recall for each class. For your classroom presentation, report the weed row as well as the overall mAP@50–95. The training split has 11,771 weed boxes and 762 crop boxes, so check crop results separately if you use that feature. A high result on WeedCrop can still drop on a different farm, crop species, or camera angle. Use labeled photos from your farm to measure that performance.

If GPU memory runs out, lower the batch first with `./fieldscope.sh train --device 0 --batch 4`. For a higher-capacity experiment, `./fieldscope.sh train --device 0 --model yolo11s.pt --batch 4` keeps the same data and evaluation workflow. Compare experiments using validation scores and use the held-out result for the final model you present.

### Source attribution

Kaspars Sudars, Janis Jasko, Ivars Namatevs, Liva Ozola and Niks Badaukis. *Dataset of annotated food crops and weed images for robotic computer vision control*. Data in Brief 31, 2020, 105833. [Paper](https://doi.org/10.1016/j.dib.2020.105833) · [Dataset](https://doi.org/10.17632/nj4vtk4tt6.1)
