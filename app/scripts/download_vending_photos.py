"""Download the curated vending product photos and prepare local menu thumbnails.

Run from the repository root. Sources are recorded in vending-sources.json.
Photos are representative artwork; they never determine nutrition or portions.
"""
import io
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / 'app/assets/foods'
MANIFEST = DEST / 'vending-sources.json'


def thumbnail(content):
    image = Image.open(io.BytesIO(content)).convert('RGBA')
    # Remove only near-white pixels connected to the outside of the photograph.
    # Preserve enclosed white labels and lettering on the package.
    pixels = np.array(image)
    white = (pixels[:, :, :3].min(axis=2) >= 248).astype('uint8')
    _, labels = cv2.connectedComponents(white, connectivity=4)
    edges = np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1])))
    background = np.isin(labels, edges[edges != 0])
    pixels[background, 3] = 0
    image = Image.fromarray(pixels)
    bounds = image.getbbox()
    if not bounds:
        raise ValueError('Photo contains no visible product')
    image = image.crop(bounds)
    image.thumbnail((288, 288), Image.Resampling.LANCZOS)
    square = Image.new('RGBA', (320, 320))
    square.alpha_composite(image, ((320 - image.width) // 2, (320 - image.height) // 2))
    return square


def download(pair):
    key, photo = pair
    response = requests.get(photo['imageUrl'], timeout=40)
    response.raise_for_status()
    thumbnail(response.content).save(DEST / photo['filename'], 'WEBP', quality=90, method=6)
    return key


if __name__ == '__main__':
    photos = json.loads(MANIFEST.read_text(encoding='utf-8'))['products']
    with ThreadPoolExecutor(max_workers=6) as pool:
        for key in pool.map(download, photos.items()):
            print(f'Saved {key}', flush=True)
