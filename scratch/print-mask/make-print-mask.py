# Makes the ink mask for text printed into the paper, from the paper tile itself, so the specks in
# the ink sit on the paper's own fibres. Run from the repo root: python3 scratch/print-mask/make-print-mask.py
# Remake it whenever the paper tile changes.
from PIL import Image, ImageFilter
import numpy as np

SRC = 'src/assets/textures/paper-recycled.webp'
OUT = 'src/assets/textures/paper-recycled-print.webp'

im = Image.open(SRC).convert('L')
L = np.array(im, dtype=np.float32) / 255
blurred = lambda r: np.array(im.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255

# How much lighter each pixel is than its surroundings, so only the fibres and specks count, not
# the tile's slow light and dark patches.
specks = np.clip((L - blurred(5) - 0.01) / 0.05, 0, 1) ** 1.3
# The slow patches, used to make the ink a little uneven.
broad = blurred(40)
broad = (broad - broad.min()) / (broad.max() - broad.min())

# White keeps the full ink. Light specks drop it by up to 45%, darker patches by up to 12%.
ink = np.clip(1 - 0.45 * specks - 0.12 * (1 - broad), 0, 1)
Image.fromarray((ink * 255).round().astype(np.uint8)).save(OUT, quality=50, method=6)
