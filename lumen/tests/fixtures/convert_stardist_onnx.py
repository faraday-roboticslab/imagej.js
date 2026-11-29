# Conversion des modèles StarDist pré-entraînés officiels (github.com/stardist/stardist-models, v0.1) en ONNX.
# pip install tensorflow tf2onnx stardist ; les poids sont téléchargés depuis les releases GitHub de StarDist.
import os, tensorflow as tf, tf2onnx
from stardist.models import StarDist2D
os.makedirs('../models', exist_ok=True)
for name in ['2D_versatile_fluo', '2D_versatile_he']:
    m = StarDist2D.from_pretrained(name); km = m.keras_model
    spec = (tf.TensorSpec((None, None, None, m.config.n_channel_in), tf.float32, name='input'),)
    tf2onnx.convert.from_keras(km, input_signature=spec, opset=13, output_path=f'../models/stardist_{name}.onnx')
    print(name, m.thresholds)
