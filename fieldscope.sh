#!/usr/bin/env bash
# Usage: ./fieldscope.sh setup | import-model | prepare | train | run
# Extra options go to the underlying Python script.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

python_path=.venv/bin/python
case ${1:-help} in
  setup)
    backend=${2:-cuda}
    case $backend in
      cuda) index=cu128 ;;
      cpu) index=cpu ;;
      *) echo 'Use ./fieldscope.sh setup cuda or ./fieldscope.sh setup cpu' >&2; exit 2 ;;
    esac
    if [[ ! -x $python_path ]]; then
      "${FIELDSCOPE_PYTHON:-python3.13}" -m venv .venv
    fi
    if ! "$python_path" -m pip --version >/dev/null 2>&1; then
      "$python_path" -m ensurepip
    fi
    "$python_path" -m pip install --index-url "https://download.pytorch.org/whl/$index" \
      "torch==2.8.0+$index" "torchvision==0.23.0+$index"
    "$python_path" -m pip install -r requirements.txt
    ;;
  import-model|prepare|train|run)
    action=$1
    shift
    if [[ ! -x $python_path ]]; then
      echo 'First run ./fieldscope.sh setup' >&2
      exit 2
    fi
    case $action in
      import-model) exec "$python_path" import_model.py "$@" ;;
      prepare) exec "$python_path" prepare_data.py "$@" ;;
      train) exec "$python_path" train.py "$@" ;;
      run) exec "$python_path" app.py "$@" ;;
    esac
    ;;
  help|-h|--help)
    cat <<'HELP'
FieldScope commands
  ./fieldscope.sh setup           Install dependencies for NVIDIA CUDA 12.8
  ./fieldscope.sh setup cpu       Install CPU dependencies on a fresh environment
  ./fieldscope.sh import-model    Import the published crop and weed YOLOv8s checkpoint
  ./fieldscope.sh prepare         Download and prepare WeedCrop
  ./fieldscope.sh train --device 0  Train on the NVIDIA GPU and save models/best.pt
  ./fieldscope.sh run             Open http://127.0.0.1:8000 after starting the server
See README.md for Windows commands, tuning and test metrics.
HELP
    ;;
  *) echo 'Unknown command. Run ./fieldscope.sh help.' >&2; exit 2 ;;
esac
