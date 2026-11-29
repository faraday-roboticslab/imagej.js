#!/usr/bin/env python3
# Conversion d'un modèle Cellpose (versions 1 à 3) en ONNX pour LUMEN.
#   pip install "cellpose<4" onnx
#   python convert_cellpose_onnx.py cyto3            # modèle intégré (téléchargé par Cellpose)
#   python convert_cellpose_onnx.py /chemin/modele   # votre modèle entraîné
#   python convert_cellpose_onnx.py --random         # réseau non entraîné, pour tester la chaîne technique seulement
# ATTENTION, licence : les modèles pré-entraînés de Cellpose (cyto, cyto2, cyto3, nuclei) ont été entraînés sur des données
# en CC-BY-NC ; leurs auteurs les réservent à un usage non commercial. Vérifiez votre cadre d'usage.
import sys, os, torch
from cellpose import models
from cellpose.resnet_torch import CPnet
import cellpose.resnet_torch as _rt
def _style(self, x0):  # moyenne globale équivalente, mais exportable avec des tailles d'image variables
    s = x0.mean(dim=(-2, -1)); return s / torch.sum(s ** 2, axis=1, keepdim=True) ** .5
_rt.make_style.forward = _style
arg = sys.argv[1] if len(sys.argv) > 1 else 'cyto3'
if arg == '--random':
    torch.manual_seed(0); net = CPnet([2, 32, 64, 128, 256], 3, 3, diam_mean=30.); name = 'cellpose_aleatoire'
else:
    m = models.CellposeModel(pretrained_model=arg) if os.path.exists(arg) else models.CellposeModel(model_type=arg)
    net = m.net; name = 'cellpose_' + os.path.basename(arg)
net = net.eval().cpu()
class Flows(torch.nn.Module):
    def __init__(self, n): super().__init__(); self.n = n
    def forward(self, x): return self.n(x)[0]          # [1, 3, H, W] : dY, dX, probabilité
torch.onnx.export(Flows(net), torch.zeros(1, 2, 256, 256), name + '.onnx', input_names=['input'], output_names=['flows'],
                  dynamic_axes={'input': {2: 'h', 3: 'w'}, 'flows': {2: 'h', 3: 'w'}}, opset_version=13, dynamo=False)
print('écrit :', name + '.onnx', round(os.path.getsize(name + '.onnx') / 1e6, 1), 'Mo')
