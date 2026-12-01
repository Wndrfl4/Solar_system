"""Пересобирает js/inline.js (текстуры и модель внутри JS — нужно, чтобы index.html открывался двойным кликом). Запуск: python build_inline.py"""
import base64, glob, os, json
d = {os.path.basename(f): 'data:image/jpeg;base64,' + base64.b64encode(open(f, 'rb').read()).decode() for f in glob.glob('assets/textures/*.jpg')}
g = 'data:model/gltf-binary;base64,' + base64.b64encode(open('assets/models/solar-system.glb', 'rb').read()).decode()
open('js/inline.js', 'w').write('window.__INLINE={TEX:' + json.dumps(d) + ',GLB:"' + g + '"};\n')
