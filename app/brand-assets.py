from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import shutil

root = Path(__file__).parent
source = root / 'website/public/knight-mark.png'
image = Image.open(source).convert('RGBA')
shutil.copyfile(source, root / 'ui-wails/frontend/src/assets/images/knight-mark.png')
shutil.copyfile(source, root / 'ui-wails/frontend/public/knight-mark.png')
shutil.copyfile(source, root / 'ui-wails/build/appicon.png')
image.save(root / 'ui-wails/build/windows/icon.ico', format='ICO', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
image.save(root / 'ui-wails/frontend/public/favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)])
image.save(root / 'website/public/favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)])

canvas = Image.new('RGB', (1200, 630), '#0b0d13')
draw = ImageDraw.Draw(canvas)
draw.rounded_rectangle((45, 45, 1155, 585), radius=38, fill='#171a25', outline='#46416f', width=2)
draw.ellipse((690, -220, 1350, 440), fill='#24213f')
canvas.paste(image.resize((320, 320), Image.Resampling.LANCZOS), (790, 155), image.resize((320, 320), Image.Resampling.LANCZOS))
font_path = Path('C:/Windows/Fonts/arialbd.ttf')
title_font = ImageFont.truetype(str(font_path), 72)
small_font = ImageFont.truetype(str(font_path), 29)
draw.text((100, 177), 'TARKOV', font=title_font, fill='#f1f0fa')
draw.text((100, 255), 'SQUAD MAPPER', font=title_font, fill='#9589ff')
draw.text((103, 385), 'Карта рейда. Позиции вашего отряда.', font=small_font, fill='#b9bbcc')
canvas.save(root / 'website/public/og-image.png', optimize=True)
