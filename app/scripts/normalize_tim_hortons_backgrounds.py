"""Remove border-connected white backdrops so product photos use the app's grey tile."""
import json
from pathlib import Path
import shutil

from PIL import Image, ImageDraw, ImageChops

ROOT = Path(__file__).resolve().parents[2]


OUTLINES = {
    '2539ba899e3df880': [[(92,214),(99,169),(103,152),(126,140),(145,130),(158,134),(170,140),(188,139),(213,150),(224,170),(227,177),(241,173),(256,179),(266,190),(268,202),(263,218),(249,232),(231,241),(225,257),(211,272),(186,280),(145,281),(119,274),(103,259),(95,240)]],
    'c749de2a75bb8266': [[(99,110),(102,92),(115,79),(121,66),(134,59),(146,57),(158,60),(168,67),(185,68),(199,76),(209,79),(213,96),(215,113),(207,195),(199,269),(186,276),(141,278),(120,271),(109,210)],[(74,267),(84,255),(98,246),(112,248),(120,264),(134,265),(140,283),(116,286),(106,279),(85,280)]],
    '94f1b74461024393': [[(94,94),(107,87),(112,81),(133,79),(147,74),(157,74),(161,68),(171,72),(182,79),(185,84),(199,86),(213,91),(215,100),(209,186),(202,251),(199,269),(188,276),(164,280),(136,278),(114,272),(109,258),(104,214)]],
    'a6683f971bf57a00': [[(72,179),(83,167),(90,153),(91,143),(99,134),(100,119),(111,108),(136,103),(176,102),(211,105),(242,105),(252,112),(257,126),(256,140),(264,151),(264,164),(255,176),(247,184),(251,195),(247,209),(233,219),(209,225),(175,229),(139,226),(108,221),(95,214),(90,204),(88,191),(79,182)]],
    'd22b2888124a3f94': [[(10,114),(30,107),(32,94),(44,79),(68,65),(99,54),(139,43),(180,38),(204,40),(219,49),(224,62),(223,70),(242,76),(251,85),(230,93),(230,112),(222,124),(210,135),(195,146),(175,154),(157,162),(133,172),(108,182),(81,188),(54,181),(37,169),(30,156),(35,145),(28,133),(29,124)]],
    'f4c06045f576ff53': [[(59,162),(68,153),(70,143),(83,134),(106,127),(136,124),(172,128),(206,136),(229,151),(239,170),(247,179),(252,191),(247,206),(238,216),(225,226),(205,230),(178,226),(154,221),(130,218),(100,212),(76,202),(66,193),(64,181),(60,175)]],
}


def remove_white_backdrop(image, filename=''):
    key = filename.removeprefix('tim-hortons-').removesuffix('.webp')
    outlines = OUTLINES.get(key)
    if not outlines:
        return image, False
    # Trace the product instead of keying out white, preserving cream and glass.
    image = image.convert('RGBA')
    scale = 4
    mask = Image.new('L', (320 * scale, 320 * scale), 0)
    draw = ImageDraw.Draw(mask)
    for outline in outlines:
        draw.polygon([(x * scale, y * scale) for x, y in outline], fill=255)
    if key == '2539ba899e3df880':
        draw.polygon([(x * scale, y * scale) for x,y in [(234,185),(244,181),(253,186),(258,195),(257,205),(249,218),(236,228)]], fill=0)
    mask = mask.resize(image.size, Image.Resampling.LANCZOS)
    image.putalpha(ImageChops.multiply(image.getchannel('A'), mask))
    return image, True


def main():
    manifest_path = ROOT / 'app/assets/foods/tim-hortons-sources.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    backup = ROOT / '.dev/timhortons-white-background-originals'
    backup.mkdir(parents=True, exist_ok=True)
    changed = []
    for name, record in manifest['products'].items():
        path = ROOT / 'app/assets/foods' / record['image']
        with Image.open(backup / path.name if (backup / path.name).exists() else path) as original:
            normalized, edited = remove_white_backdrop(original, path.name)
            if not edited:
                continue
            if not (backup / path.name).exists():
                shutil.copy2(path, backup / path.name)
            normalized.save(path, 'WEBP', quality=95, method=6)
        record['background'] = 'White backdrop removed with a Python product mask; transparent backdrop uses the app tile colour.'
        changed.append(name)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'edited_count': len(changed), 'items': changed}, indent=2))


if __name__ == '__main__':
    main()
