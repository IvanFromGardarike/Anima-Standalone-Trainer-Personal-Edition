[IMPORTANT]
> ## Anima 2.9B LoRA training is supported

# Anima Standalone Trainer

A lightweight, decoupled training environment for circlestone-labs' Anima model, currently support Lora training only. Windows and Linux support. Built upon [sd-scripts](https://github.com/kohya-ss/sd-scripts) implementation.

![Anima Trainer – Dased’s Edition showing live training progress and the steps calculator](docs/anima-trainer.png)

*Training tab with a demo job. Progress and timing are illustrative.*


## Prerequisites

- **Python 3.10+** (Python 3.12 recommended)
- **Node.js** (Required for the Web UI)
- **NVIDIA driver** compatible with your selected PyTorch CUDA build

## Installation

### 1. Clone the repository
```bash
git clone https://github.com/IvanFromGardarike/Anima-Standalone-Trainer-Personal-Edition.git
cd Anima-Standalone-Trainer-Personal-Edition
```

### 2. Set up the environment

The default profile uses PyTorch 2.7.0 and torchvision 0.22.0 with CUDA 12.8. For CUDA 13.0 use the optional `cu130` profile below. Run one profile per checkout. Setup reuses the local `venv`, so use a separate clone to keep an existing environment intact.

**Windows:**
```powershell
.\setup_env.bat
```

**Linux:**
```bash
bash setup_env.sh
```

*This will create a virtual environment (`venv`), install all Python dependencies (assuming you have met the prereqisites), and set up the Web UI.*

### Optional CUDA 13.0 setup

Use the [official PyTorch 2.10.0 and torchvision 0.25.0 builds](https://pytorch.org/get-started/previous-versions/) for CUDA 13.0 with a compatible NVIDIA driver.

| Platform | Setup command |
| --- | --- |
| Windows (PowerShell) | `.\setup_env.bat cu130` |
| Linux | `bash setup_env.sh cu130` |

After setup, activate the environment and check which runtime PyTorch uses.

```bash
python -c "import torch; print(torch.__version__, torch.version.cuda, torch.cuda.is_available())"
```

For the CUDA 13 profile, expect `2.10.0+cu130 13.0 True`. The driver version shown by `nvidia-smi` may differ.

### Experimental CUDA 13.4 setup

A driver reporting CUDA 13.5 can run earlier CUDA 13.x builds. The [PyTorch wheel index](https://download.pytorch.org/whl/) determines which runtimes are available. For example, on Windows with Python 3.11 you can select CUDA 13.4 with `.\setup_env.bat cu134`. The Linux command is `bash setup_env.sh cu134` where matching wheels exist.

This profile pins PyTorch 2.15.0 and torchvision 0.29.2 with `+cu134`. Expect `torch.version.cuda` to report `13.4`. Package resolution was checked on Windows only. Use a separate checkout for testing.

### Switch runtimes in the Web UI

Open **Global Settings → Application → Training runtime** on localhost. Select CUDA 12.8, 13.0 or experimental 13.4 and click **Save Settings**. Leave Trainer running while it downloads packages and checks CUDA. The first setup needs several GB per profile. Later switches reuse installed packages.

The UI keeps the original `venv` intact and creates isolated `venv-cu128`, `venv-cu130` or `venv-cu134` folders as needed. Models, datasets and jobs stay shared. Stop training, unload persistent generation and pause the queue before changing profiles. If installation or the GPU check fails, the previous settings remain active. Use **Custom Python environment** for a manually managed path.

The command-line setup scripts above still target the original `venv`. Use the UI for side-by-side installation.

## Launching the UI

To start the training server and open the web interface:

**Windows:**
```cmd
.\training-ui\start_training_ui_anima.bat
```

**Linux:**
```bash
./training-ui/start_linux.sh
```
Once launched, open your browser to: `http://localhost:3000`

## First Time Setup

After launching the UI for the first time, you'll need to configure your model paths:

1. Click the ** Global Settings** (gear icon) in the bottom-left corner
2. Set the following paths:
   - **DiT Model Path** — Path to your Anima DiT safetensors file (e.g. `C:\model\anima.safetensors`)
   - **VAE Path** — Path to the VAE model (e.g. `C:\model\qwen_image_vae.safetensors`)  
   - **TE Path** — Path to the CLIP text encoder (e.g. `C:\model\text_encoders\qwen_3_06b_base.safetensors`)
   - **Venv Path** - Path to your local venv, venv can be reused if you redownload the repo
3. Click **Save**

These paths are saved globally and shared across all training jobs.

## Release

**v2.0.0. Linux support, Multi-GPU inference**

**v1.1.0. Improving caching and others I/O performance.**

## Multi-GPU

Tested on torch2.7+cu128 and torch2.10+cu130 with [this fix](https://github.com/pytorch/pytorch/pull/175316) applied on Windows when encountered **libuv** error.

Seems to works best with torch<=2.3 and cuda <= 12.4 without directly applying the fix.

\**NEW\**

Adding support for multi-gpu inference

<img width="1052" height="848" alt="image" src="https://github.com/user-attachments/assets/54192c8f-1501-4a38-b745-3b26499aca5f" />


## Update

To update, simply run this command

```cmd
git pull
```

## Misc

Some features and settings from sd-scripts may not be available or working properly at the momment.

Built and tested on Windows 11, RTX 5080 + RTX 3090, 96GB DDR5, Python 3.12.1, CUDA 13.1, Pytorch 2.10 


